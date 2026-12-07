import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  COMPOUND_BOUNDS,
  REMOTE_TOWER_POS,
  getDirtRoadCenterX,
  getTerrainHeight,
} from './TerrainAndYard';

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Constrói geometria leve e esguia de tronco com leve alargamento na raiz + 3 galhos bifurcados
 * (proporção real de árvore de campo, sem parecer cone largo), com UVs limpos para `bark.png`.
 */
function createForkedTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Perfil orgânico esguio: leve flare de raiz na base (y=0..0.14) -> fuste fino até a copa (y=0.96)
  const profile = [
    new THREE.Vector2(0.088, 0.0),
    new THREE.Vector2(0.066, 0.12),
    new THREE.Vector2(0.056, 0.45),
    new THREE.Vector2(0.046, 0.78),
    new THREE.Vector2(0.036, 0.96),
  ];
  const main = new THREE.LatheGeometry(profile, 8);
  parts.push(main);

  // 3 galhos principais esguios se abrindo para sustentar os ramos de folhas PNG
  const branchSpecs = [
    { ang: 0.35, tilt: 0.56, len: 0.46, yStart: 0.74 },
    { ang: 2.45, tilt: 0.6, len: 0.44, yStart: 0.78 },
    { ang: 4.5, tilt: 0.52, len: 0.48, yStart: 0.76 },
  ];

  for (const b of branchSpecs) {
    const limb = new THREE.CylinderGeometry(0.018, 0.036, b.len, 6, 1, false);
    limb.translate(0, b.len * 0.5, 0);
    limb.rotateZ(b.tilt);
    limb.rotateY(b.ang);
    limb.translate(0, b.yStart, 0);
    parts.push(limb);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!merged) throw new Error('Falha ao mesclar geometria do tronco');
  return merged;
}

/**
 * Constrói uma copa frondosa composta por 14 cards PNG angulados em 3D (apenas 28 triângulos!),
 * com normais esféricas suaves inclinadas para cima para iluminação volumétrica realista sem faces pretas.
 */
function createMultiCardLeafCanopyGeometry(): THREE.BufferGeometry {
  const rng = createRng(6217);
  const cards: THREE.BufferGeometry[] = [];
  const crownCenter = new THREE.Vector3(0, 1.38, 0);

  // Anel inferior, anel médio, topo e preenchimento interno -> silhueta de árvore real em 360°
  const cardPlacements: Array<{ pos: [number, number, number]; size: number }> = [
    // Miolo superior + topo
    { pos: [0.0, 1.72, 0.0], size: 1.05 },
    { pos: [0.22, 1.66, -0.18], size: 0.98 },
    { pos: [-0.24, 1.62, 0.16], size: 0.96 },
    // Anel médio (6 ramos frondosos)
    { pos: [0.52, 1.4, 0.12], size: 1.04 },
    { pos: [0.24, 1.42, 0.5], size: 1.02 },
    { pos: [-0.36, 1.38, 0.44], size: 1.06 },
    { pos: [-0.54, 1.36, -0.12], size: 1.02 },
    { pos: [-0.22, 1.42, -0.48], size: 1.0 },
    { pos: [0.36, 1.38, -0.42], size: 1.04 },
    // Saia inferior ao redor dos galhos (5 ramos)
    { pos: [0.46, 1.08, -0.26], size: 0.95 },
    { pos: [0.32, 1.04, 0.42], size: 0.94 },
    { pos: [-0.34, 1.06, 0.36], size: 0.96 },
    { pos: [-0.46, 1.08, -0.22], size: 0.94 },
    { pos: [0.04, 1.05, -0.46], size: 0.92 },
  ];

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (const cfg of cardPlacements) {
    const plane = new THREE.PlaneGeometry(cfg.size, cfg.size);
    const center = new THREE.Vector3(...cfg.pos);

    // Orientação orgânica apontando para fora do centro da copa + rotação/pitch variada
    const outDir = center.clone().sub(crownCenter);
    if (outDir.lengthSq() < 0.001) outDir.set(0, 1, 0);
    outDir.normalize();

    const dummy = new THREE.Object3D();
    dummy.position.copy(center);
    dummy.lookAt(center.clone().add(outDir));
    dummy.rotateX((rng() - 0.5) * 0.72);
    dummy.rotateY((rng() - 0.5) * 0.75);
    dummy.rotateZ(rng() * Math.PI * 2);
    dummy.updateMatrix();
    plane.applyMatrix4(dummy.matrix);

    // Normais esféricas suaves com viés forte para cima (+Y):
    // dá volume 3D real à copa (topo iluminado, base sombreada suave) sem nunca ficar preto!
    const posAttr = plane.attributes.position;
    const normAttr = plane.attributes.normal;
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i);
      n.copy(v).sub(crownCenter).normalize();
      n.y += 0.78;
      n.normalize();
      normAttr.setXYZ(i, n.x, n.y, n.z);
    }

    cards.push(plane);
  }

  const merged = mergeGeometries(cards, false);
  cards.forEach((c) => c.dispose());
  if (!merged) throw new Error('Falha ao mesclar cards PNG da copa');
  return merged;
}

/**
 * Arbusto frondoso composto por 6 cards PNG angulados (12 triângulos) coerente com as árvores.
 */
function createMultiCardShrubGeometry(): THREE.BufferGeometry {
  const rng = createRng(8841);
  const cards: THREE.BufferGeometry[] = [];
  const centerOrigin = new THREE.Vector3(0, 0.35, 0);

  const placements: Array<[number, number, number, number]> = [
    [0.0, 0.54, 0.0, 0.92],
    [0.34, 0.42, 0.16, 0.85],
    [-0.32, 0.42, 0.22, 0.86],
    [-0.24, 0.4, -0.3, 0.84],
    [0.26, 0.4, -0.28, 0.82],
    [0.02, 0.38, 0.34, 0.8],
  ];

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (const [x, y, z, size] of placements) {
    const plane = new THREE.PlaneGeometry(size, size);
    const p = new THREE.Vector3(x, y, z);
    const out = p.clone().sub(centerOrigin);
    if (out.lengthSq() < 0.001) out.set(0, 1, 0);
    out.normalize();

    const dummy = new THREE.Object3D();
    dummy.position.copy(p);
    dummy.lookAt(p.clone().add(out));
    dummy.rotateX((rng() - 0.5) * 0.75);
    dummy.rotateY((rng() - 0.5) * 0.8);
    dummy.rotateZ(rng() * Math.PI * 2);
    dummy.updateMatrix();
    plane.applyMatrix4(dummy.matrix);

    const posAttr = plane.attributes.position;
    const normAttr = plane.attributes.normal;
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i);
      n.copy(v).sub(centerOrigin).normalize();
      n.y += 1.05;
      n.normalize();
      normAttr.setXYZ(i, n.x, n.y, n.z);
    }

    cards.push(plane);
  }

  const merged = mergeGeometries(cards, false);
  cards.forEach((c) => c.dispose());
  if (!merged) throw new Error('Falha ao mesclar cards PNG do arbusto');
  return merged;
}

/**
 * Textura radial suave de sombra de contacto no chão sob cada árvore e grupo de arbustos.
 */
function createRadialShadowAlphaTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.8)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.42)');
  grad.addColorStop(0.78, 'rgba(255, 255, 255, 0.12)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Injeta vento suave na GPU e DESATIVA o flip de normal em faces traseiras DoubleSide
 * (`faceDirection = 1.0`), eliminando 100% qualquer face escura/preta nos cards PNG de folhas!
 */
function applyFoliageCardShader(
  material: THREE.MeshStandardMaterial,
  windUniforms: { uTime: { value: number } },
  strength: number
): void {
  material.customProgramCacheKey = () => `sbs-leafcards-wind-${strength.toFixed(4)}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;

    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wInst = vec4(0.0, 0.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          wInst = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #endif
        float lift = clamp(position.y * 0.55, 0.0, 1.0);
        float sway = sin(uTime * 1.3 + wInst.x * 0.18 + wInst.z * 0.16 + position.x * 1.5) * ${strength.toFixed(4)};
        transformed.x += sway * lift;
        transformed.z += cos(uTime * 0.95 + wInst.z * 0.18 + position.z * 1.5) * ${(strength * 0.65).toFixed(4)} * lift;
        `
      );

    // Mantém a normal esférica suave voltada para cima em AMBOS os lados do card PNG (zero preto contra a luz!)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
      normal = normalize( vNormal );
      nonPerturbedNormal = normal;
      `
    );
  };
}

export interface VegetationSystem {
  group: THREE.Group;
  update(elapsedSeconds: number): void;
  dispose(): void;
}

/**
 * Vegetação realista e leve baseada em múltiplos cards PNG de folhas (`leaf-cluster.png`)
 * + troncos bifurcados com textura de casca (`bark.png`) + sombras de contacto no terreno.
 */
export function buildVegetation(): VegetationSystem {
  const root = new THREE.Group();
  root.name = 'EnvironmentVegetationLeafyPNG';

  const windUniforms = { uTime: { value: 0 } };
  const rng = createRng(2026);
  const loader = new THREE.TextureLoader();
  const disposables: Array<{ dispose(): void }> = [];

  const leafTex = loader.load('./textures/leaf-cluster.png');
  leafTex.colorSpace = THREE.SRGBColorSpace;
  leafTex.generateMipmaps = true;
  leafTex.minFilter = THREE.LinearMipmapLinearFilter;

  const barkTex = loader.load('./textures/bark.png');
  barkTex.colorSpace = THREE.SRGBColorSpace;
  barkTex.wrapS = THREE.RepeatWrapping;
  barkTex.wrapT = THREE.RepeatWrapping;
  barkTex.repeat.set(1.5, 2.2);

  const shadowAlpha = createRadialShadowAlphaTexture();
  disposables.push(leafTex, barkTex, shadowAlpha);

  const isInsideCompound = (x: number, z: number, margin: number): boolean =>
    x > COMPOUND_BOUNDS.xMin - margin &&
    x < COMPOUND_BOUNDS.xMax + margin &&
    z > COMPOUND_BOUNDS.zMin - margin &&
    z < COMPOUND_BOUNDS.zMax + margin;

  const isOnRoad = (x: number, z: number, halfWidth: number): boolean =>
    z > COMPOUND_BOUNDS.zMax + 0.5 && Math.abs(x - getDirtRoadCenterX(z)) < halfWidth;

  const dummy = new THREE.Object3D();

  // ===========================================================================
  // 1. ÁRVORES COM TRONCO BIFURCADO + COPA MULTI-CARD PNG DE FOLHAS (2 InstancedMesh)
  // ===========================================================================
  const treeCount = 58;
  const trunkGeo = createForkedTrunkGeometry();
  const trunkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });

  const canopyGeo = createMultiCardLeafCanopyGeometry();
  const canopyMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.38,
  });
  applyFoliageCardShader(canopyMat, windUniforms, 0.045);

  const shadowDiscGeo = new THREE.CircleGeometry(1.0, 14);
  shadowDiscGeo.rotateX(-Math.PI / 2);
  const shadowDiscMat = new THREE.MeshBasicMaterial({
    color: 0x202719,
    alphaMap: shadowAlpha,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  disposables.push(trunkGeo, trunkMat, canopyGeo, canopyMat, shadowDiscGeo, shadowDiscMat);

  // Variações suaves de tonalidade multiplicadas sobre o verde natural do leaf-cluster.png
  const treeTintPalette = [
    new THREE.Color(0xf4f8e8), // Verde-campo natural
    new THREE.Color(0xfff4d6), // Oliva levemente ensolarado
    new THREE.Color(0xdce8d2), // Verde-mata mais frio
  ];

  const groveCenters = [
    { x: -42, z: -26, r: 22 },
    { x: 28, z: -34, r: 22 },
    { x: -46, z: 18, r: 22 },
    { x: 58, z: 10, r: 20 },
    { x: -12, z: -58, r: 28 },
    { x: 64, z: -46, r: 30 },
  ];

  interface PlacedTree {
    x: number;
    y: number;
    z: number;
    scale: number;
  }
  const trees: PlacedTree[] = [];

  const trunksMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopiesMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  trunksMesh.receiveShadow = true;

  for (let i = 0; i < treeCount; i++) {
    let x = 0;
    let z = 0;
    let tries = 0;
    do {
      if (i < 42) {
        const g = groveCenters[i % groveCenters.length];
        const a = rng() * Math.PI * 2;
        const r = Math.sqrt(rng()) * g.r;
        x = g.x + Math.cos(a) * r;
        z = g.z + Math.sin(a) * r;
      } else {
        const a = rng() * Math.PI * 2;
        const r = 32 + rng() * 94;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
      }
      tries++;
    } while (
      tries < 28 &&
      (isInsideCompound(x, z, 9.0) ||
        isOnRoad(x, z, 6.2) ||
        // Corredor de visada 100% livre para a câmera do Menu Inicial e Visão Panorâmica
        (x > 0 && x < 54 && z > 2 && z < 60) ||
        Math.hypot(x - REMOTE_TOWER_POS.x, z - REMOTE_TOWER_POS.z) < 18)
    );

    const y = getTerrainHeight(x, z);
    const scaleH = 3.4 + rng() * 2.5;
    const scaleW = scaleH * (0.86 + rng() * 0.28);
    const rotY = rng() * Math.PI * 2;

    dummy.position.set(x, y - 0.14, z);
    dummy.rotation.set((rng() - 0.5) * 0.06, rotY, (rng() - 0.5) * 0.06);
    dummy.scale.set(scaleW, scaleH, scaleW);
    dummy.updateMatrix();

    trunksMesh.setMatrixAt(i, dummy.matrix);
    canopiesMesh.setMatrixAt(i, dummy.matrix);

    const tint = treeTintPalette[i % treeTintPalette.length]
      .clone()
      .offsetHSL((rng() - 0.5) * 0.015, 0, (rng() - 0.5) * 0.04);
    canopiesMesh.setColorAt(i, tint);

    trees.push({ x, y, z, scale: scaleW });
  }

  root.add(trunksMesh);
  root.add(canopiesMesh);

  // ===========================================================================
  // 2. ARBUSTOS FRONDOSOS MULTI-CARD PNG (base das árvores + cerca + manchas)
  // ===========================================================================
  const shrubGeo = createMultiCardShrubGeometry();
  const shrubMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.34,
  });
  applyFoliageCardShader(shrubMat, windUniforms, 0.032);
  disposables.push(shrubGeo, shrubMat);

  const shrubTintPalette = [
    new THREE.Color(0xf6f4d8), // Oliva-campo suave
    new THREE.Color(0xfff0c4), // Relva/arbusto mais seco
    new THREE.Color(0xe2ecd2), // Verde-oliva médio
  ];

  interface PlacedShrub {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    rot: number;
    col: THREE.Color;
    hasShadow: boolean;
  }
  const shrubs: PlacedShrub[] = [];

  const addShrubGroup = (
    cx: number,
    cz: number,
    count: number,
    spread: number,
    baseScale: number,
    withShadow: boolean
  ) => {
    for (let k = 0; k < count; k++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * spread;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      if (isInsideCompound(x, z, 0.55) || isOnRoad(x, z, 2.8)) continue;

      const y = getTerrainHeight(x, z);
      const s = baseScale * (0.72 + rng() * 0.55);
      const col = shrubTintPalette[Math.floor(rng() * shrubTintPalette.length)]
        .clone()
        .offsetHSL((rng() - 0.5) * 0.015, 0, (rng() - 0.5) * 0.04);
      shrubs.push({
        x,
        y,
        z,
        sx: s * (1.05 + rng() * 0.3),
        sy: s * (0.72 + rng() * 0.28),
        sz: s * (1.05 + rng() * 0.3),
        rot: rng() * Math.PI * 2,
        col,
        hasShadow: withShadow && k === 0,
      });
    }
  };

  // Junto aos cantos e bordas externas da cerca/mureta
  const fenceShrubSpots: Array<[number, number, number]> = [
    [COMPOUND_BOUNDS.xMin - 1.35, COMPOUND_BOUNDS.zMin - 1.35, 3],
    [COMPOUND_BOUNDS.xMax + 1.35, COMPOUND_BOUNDS.zMin - 1.35, 3],
    [COMPOUND_BOUNDS.xMin - 1.4, COMPOUND_BOUNDS.zMax + 1.35, 3],
    [COMPOUND_BOUNDS.xMax + 1.4, COMPOUND_BOUNDS.zMax + 1.35, 3],
    [-9.5, COMPOUND_BOUNDS.zMin - 1.15, 2],
    [2.8, COMPOUND_BOUNDS.zMin - 1.15, 3],
    [COMPOUND_BOUNDS.xMin - 1.25, -2.5, 2],
    [COMPOUND_BOUNDS.xMin - 1.25, 3.8, 3],
    [COMPOUND_BOUNDS.xMax + 1.25, 2.5, 3],
    [5.2, COMPOUND_BOUNDS.zMax + 1.25, 2],
  ];
  for (const [fx, fz, cnt] of fenceShrubSpots) {
    addShrubGroup(fx, fz, cnt, 1.3, 1.15, true);
  }

  // Na base das árvores
  for (let i = 0; i < trees.length; i += 2) {
    const t = trees[i];
    const ang = rng() * Math.PI * 2;
    const dist = 1.25 + rng() * 1.35;
    addShrubGroup(t.x + Math.cos(ang) * dist, t.z + Math.sin(ang) * dist, 2 + (i % 2), 1.45, 1.35, false);
  }

  // Pequenos agrupamentos orgânicos no campo médio
  for (let m = 0; m < 12; m++) {
    let cx = 0;
    let cz = 0;
    let tries = 0;
    do {
      const ang = rng() * Math.PI * 2;
      const rad = 18 + rng() * 44;
      cx = Math.cos(ang) * rad - 2.0;
      cz = Math.sin(ang) * rad;
      tries++;
    } while (tries < 20 && (isInsideCompound(cx, cz, 2.5) || isOnRoad(cx, cz, 4.5)));
    addShrubGroup(cx, cz, 3, 1.6, 1.25, true);
  }

  const shrubsMesh = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubs.length);
  shrubs.forEach((s, idx) => {
    dummy.position.set(s.x, s.y - 0.06, s.z);
    dummy.rotation.set(0, s.rot, 0);
    dummy.scale.set(s.sx, s.sy, s.sz);
    dummy.updateMatrix();
    shrubsMesh.setMatrixAt(idx, dummy.matrix);
    shrubsMesh.setColorAt(idx, s.col);
  });
  root.add(shrubsMesh);

  // ===========================================================================
  // 3. DISCOS DE SOMBRA DE CONTACTO SOB CADA ÁRVORE E GRUPO DE ARBUSTOS
  // ===========================================================================
  const shadowTargets: Array<{ x: number; z: number; r: number }> = [];
  for (const t of trees) {
    shadowTargets.push({ x: t.x, z: t.z, r: t.scale * 0.72 });
  }
  for (const s of shrubs) {
    if (s.hasShadow) {
      shadowTargets.push({ x: s.x, z: s.z, r: Math.max(s.sx, s.sz) * 0.95 });
    }
  }

  const shadowDiscsMesh = new THREE.InstancedMesh(
    shadowDiscGeo,
    shadowDiscMat,
    shadowTargets.length
  );
  shadowDiscsMesh.renderOrder = 1;
  shadowTargets.forEach((st, idx) => {
    const sx = st.x - st.r * 0.16;
    const sz = st.z + st.r * 0.1;
    const sy = getTerrainHeight(sx, sz) + 0.06;
    dummy.position.set(sx, sy, sz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(st.r, 1, st.r);
    dummy.updateMatrix();
    shadowDiscsMesh.setMatrixAt(idx, dummy.matrix);
  });
  root.add(shadowDiscsMesh);

  return {
    group: root,
    update(elapsedSeconds: number) {
      windUniforms.uTime.value = elapsedSeconds;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
