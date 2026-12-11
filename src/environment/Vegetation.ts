import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ACTIVE_ENVIRONMENT,
  EnvironmentPreset,
  hasComandoRegional,
  hasRuralHighway,
} from '../presets/siteConfig';
import { isInsideComandoRegional, SISPEN_PRISON_BOUNDS } from './ComandoRegional';
import { getHighwayCenterZ, getHighwayExclusionInfo } from './RuralHighway';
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
 * Textura radial ultra-suave de sombra de contato no chão sob árvores e arbustos.
 * Degradê amplo atingindo alpha = 0 antes da borda para zero contorno circular visível.
 */
function createRadialShadowAlphaTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const ny = ((y + 0.5) / size - 0.5) * 2.0;
    for (let x = 0; x < size; x++) {
      const nx = ((x + 0.5) / size - 0.5) * 2.0;
      const dist = Math.hypot(nx, ny);
      const t = Math.max(0, 1.0 - dist / 0.94);
      // Queda suave tipo gaussiana: centro difuso e borda 100% invisível
      const alpha = Math.pow(t, 2.75);
      const idx = (y * size + x) * 4;
      const v = Math.round(alpha * 255);
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Moita larga e cheia de grama com 12 lâminas inclinadas organicamente (~0.92m de diâmetro, 12 tris).
 * - Cobre uma área 20x maior que tufos finos isolados, formando um tapete contínuo sem aspecto "calvo".
 * - Gradiente vertical harmonizado com o pasto do terreno: base verde-escuro (#34471d) -> pontas verde-campo (#75913c).
 * - Normais apontando estritamente para cima (0, 1, 0) para receber a mesma luz do terreno sem manchas pretas.
 */
function createLushGrassClumpGeometry(): THREE.BufferGeometry {
  const rng = createRng(4099);
  const bladeCount = 12;
  const positions = new Float32Array(bladeCount * 3 * 3);
  const normals = new Float32Array(bladeCount * 3 * 3);
  const colors = new Float32Array(bladeCount * 3 * 3);

  const baseColor = new THREE.Color(0x34471d); // Base profunda integrada à relva do terreno
  const tipGreen = new THREE.Color(0x76923d);  // Pontas verde-pasto naturais
  const tipWarm = new THREE.Color(0x8a9c46);   // Leve toque ensolarado nas lâminas mais altas

  let pIdx = 0;
  let cIdx = 0;

  for (let i = 0; i < bladeCount; i++) {
    // 4 lâminas no miolo + 8 espalhadas no anel externo -> preenchimento contínuo de ~0.92m
    const isInner = i < 4;
    const angle = isInner
      ? (i / 4) * Math.PI * 2 + (rng() - 0.5) * 0.55
      : ((i - 4) / 8) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const offsetR = isInner ? 0.04 + rng() * 0.14 : 0.2 + rng() * 0.25;
    const width = 0.11 + rng() * 0.055;
    const height = isInner ? 0.44 + rng() * 0.2 : 0.34 + rng() * 0.24;
    const lean = 0.14 + rng() * 0.18;
    const bladeOrient = angle + (rng() - 0.5) * 0.9;

    const cosO = Math.cos(bladeOrient);
    const sinO = Math.sin(bladeOrient);
    const tx = -sinO * (width * 0.5);
    const tz = cosO * (width * 0.5);

    const cx = Math.cos(angle) * offsetR;
    const cz = Math.sin(angle) * offsetR;
    const tipX = cx + cosO * lean;
    const tipZ = cz + sinO * lean;

    // Base enterrada levemente (-0.04m) para zero flutuação em declives
    positions[pIdx] = cx - tx;
    positions[pIdx + 1] = -0.04;
    positions[pIdx + 2] = cz - tz;

    positions[pIdx + 3] = cx + tx;
    positions[pIdx + 4] = -0.04;
    positions[pIdx + 5] = cz + tz;

    positions[pIdx + 6] = tipX;
    positions[pIdx + 7] = height;
    positions[pIdx + 8] = tipZ;

    for (let k = 0; k < 3; k++) {
      normals[pIdx + k * 3] = 0;
      normals[pIdx + k * 3 + 1] = 1;
      normals[pIdx + k * 3 + 2] = 0;
    }

    const tipCol = i % 3 === 0 ? tipWarm : tipGreen;
    colors[cIdx] = baseColor.r;
    colors[cIdx + 1] = baseColor.g;
    colors[cIdx + 2] = baseColor.b;

    colors[cIdx + 3] = baseColor.r;
    colors[cIdx + 4] = baseColor.g;
    colors[cIdx + 5] = baseColor.b;

    colors[cIdx + 6] = tipCol.r;
    colors[cIdx + 7] = tipCol.g;
    colors[cIdx + 8] = tipCol.b;

    pIdx += 9;
    cIdx += 9;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Shader GPU leve para balanço de vento na grama instanciada (zero atualização de matrizes na CPU)
 * mantendo normais voltadas para cima em ambos os lados (DoubleSide sem faces escuras).
 */
function applyDenseGrassShader(
  material: THREE.MeshStandardMaterial,
  windUniforms: { uTime: { value: number } },
  strength: number,
  cacheTag: string
): void {
  material.customProgramCacheKey = () => `sbs-dense-grass-wind-${cacheTag}-${strength.toFixed(4)}`;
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
        float tip = clamp(position.y * 2.1, 0.0, 1.0);
        float bend = tip * tip;
        float gust = sin(uTime * 1.65 + wInst.x * 0.22 + wInst.z * 0.19) * 0.72
                   + sin(uTime * 2.85 + wInst.x * 0.55 - wInst.z * 0.42) * 0.28;
        transformed.x += gust * ${strength.toFixed(4)} * bend;
        transformed.z += cos(uTime * 1.25 + wInst.z * 0.24 - wInst.x * 0.14) * ${(strength * 0.55).toFixed(4)} * bend;
        `
      );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
      normal = normalize( vNormal );
      nonPerturbedNormal = normal;
      `
    );
  };
}

/**
 * Ruído contínuo determinístico (0..1) para manchas naturais densas e ralas de capim no campo.
 */
function grassDensityNoise(x: number, z: number): number {
  const n1 = 0.5 + 0.5 * Math.sin(x * 0.085 + 0.7) * Math.cos(z * 0.078 - 0.5);
  const n2 = 0.5 + 0.5 * Math.sin((x * 0.17 - z * 0.14) + 1.9);
  const n3 = 0.5 + 0.5 * Math.cos((x * 0.31 + z * 0.27) - 0.8);
  return n1 * 0.52 + n2 * 0.3 + n3 * 0.18;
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
export interface ExclusionZone {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
}

export interface ExtraTreeSpot {
  x: number;
  y: number;
  z: number;
  scale: number;
  /** Cor opcional aplicada via setColorAt na copa da árvore original (ex.: Ipê amarelo #e6b422 / roxo #b84a8c) */
  tintHex?: number;
}

export interface ExtraGrassZone {
  centerX: number;
  centerZ: number;
  radius: number;
  exclusions: readonly ExclusionZone[];
  count: number;
}

export interface UnifiedVegetationOptions {
  /** Offset mundial do vértice BT (default [0,0,0]) */
  btOffset?: readonly [number, number, number];
  /** Árvores de MT e AT consolidadas no mesmo InstancedMesh da BT (zero draw calls extras) */
  extraTrees?: readonly ExtraTreeSpot[];
  /** Zonas de grama de MT e AT consolidadas no mesmo InstancedMesh da BT (zero draw calls extras) */
  extraGrassZones?: readonly ExtraGrassZone[];
  ruralExclusions?: readonly ExclusionZone[];
}

export function isPointInExclusionZones(
  x: number,
  z: number,
  zones: readonly ExclusionZone[],
  margin = 0
): boolean {
  for (let i = 0; i < zones.length; i++) {
    const zBox = zones[i];
    if (
      x > zBox.xMin - margin &&
      x < zBox.xMax + margin &&
      z > zBox.zMin - margin &&
      z < zBox.zMax + margin
    ) {
      return true;
    }
  }
  return false;
}

export function buildVegetation(
  envPreset: EnvironmentPreset = ACTIVE_ENVIRONMENT,
  unified?: UnifiedVegetationOptions
): VegetationSystem {
  const [btOx, btOy, btOz] = unified?.btOffset ?? [0, 0, 0];
  const extraTrees = unified?.extraTrees ?? [];
  const extraGrassZones = unified?.extraGrassZones ?? [];
  const ruralExclusions = unified?.ruralExclusions ?? [];
  const isHighway = hasRuralHighway(envPreset);
  const isCR = hasComandoRegional(envPreset);
  const root = new THREE.Group();
  root.name = 'EnvironmentVegetationUnifiedBT';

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

  const isInsideCompound = (x: number, z: number, margin: number): boolean => {
    if (isPointInExclusionZones(x + btOx, z + btOz, ruralExclusions, margin)) return true;
    const inSBS =
      x > COMPOUND_BOUNDS.xMin - margin &&
      x < COMPOUND_BOUNDS.xMax + margin &&
      z > COMPOUND_BOUNDS.zMin - margin &&
      z < COMPOUND_BOUNDS.zMax + margin;
    if (inSBS) return true;
    if (isCR) {
      if (isInsideComandoRegional(x, z, margin)) return true;
      const inPrison =
        x > SISPEN_PRISON_BOUNDS.xMin - margin &&
        x < SISPEN_PRISON_BOUNDS.xMax + margin &&
        z > SISPEN_PRISON_BOUNDS.zMin - margin &&
        z < SISPEN_PRISON_BOUNDS.zMax + margin;
      if (inPrison) return true;
    }
    return false;
  };

  const isOnRoad = (x: number, z: number, halfWidth: number): boolean => {
    if (isHighway) {
      const hw = getHighwayExclusionInfo(x, z, envPreset);
      return hw.distToHighway < halfWidth + 5.8 || hw.distToAccess < halfWidth + 1.4;
    }
    return z > COMPOUND_BOUNDS.zMax + 0.5 && Math.abs(x - getDirtRoadCenterX(z)) < halfWidth;
  };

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

  const shadowDiscGeo = new THREE.CircleGeometry(1.0, 16);
  shadowDiscGeo.rotateX(-Math.PI / 2);
  const shadowDiscMat = new THREE.MeshBasicMaterial({
    color: 0x26351d, // Verde-oliva escuro/frio harmonizado com a sombra direcional no campo
    alphaMap: shadowAlpha,
    transparent: true,
    opacity: 0.28,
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
    { x: 54, z: -38, r: 18 },
    { x: -46, z: 18, r: 22 },
    { x: 58, z: 10, r: 20 },
    { x: -12, z: -58, r: 24 },
    { x: 64, z: -46, r: 26 },
  ];

  interface PlacedTree {
    x: number;
    y: number;
    z: number;
    scale: number;
  }
  const trees: PlacedTree[] = [];

  const totalTrees = treeCount + extraTrees.length;
  const trunksMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, totalTrees);
  const canopiesMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, totalTrees);
  trunksMesh.receiveShadow = true;
  trunksMesh.frustumCulled = false;
  canopiesMesh.frustumCulled = false;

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
      tries < 36 &&
      (isInsideCompound(x, z, 9.0) ||
        isOnRoad(x, z, isHighway ? 7.6 : 6.2) ||
        // Corredor de visada 100% livre para a câmera do Menu Inicial e Visão Panorâmica
        (x > -34 && x < 54 && z > 2 && z < 74) ||
        Math.hypot(x - REMOTE_TOWER_POS.x, z - REMOTE_TOWER_POS.z) < 18)
    );
    if (isInsideCompound(x, z, 6.0)) {
      const safeAngle = rng() * Math.PI * 2;
      const safeRadius = 62 + rng() * 34;
      x = Math.cos(safeAngle) * safeRadius;
      z = -Math.abs(Math.sin(safeAngle) * safeRadius) - 18;
    }

    const y = getTerrainHeight(x, z);
    const scaleH = 3.4 + rng() * 2.5;
    const scaleW = scaleH * (0.86 + rng() * 0.28);
    const rotY = rng() * Math.PI * 2;

    dummy.position.set(x + btOx, y + btOy - 0.14, z + btOz);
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

  // Árvores urbanas de MT e AT consolidadas no MESMO InstancedMesh da BT (incluindo Ipês via setColorAt)
  const extraShadowTargets: Array<{ x: number; y: number; z: number; r: number }> = [];
  for (let k = 0; k < extraTrees.length; k++) {
    const et = extraTrees[k];
    const idx = treeCount + k;
    const scaleH = 2.85 * et.scale * (0.9 + rng() * 0.22);
    const scaleW = scaleH * (0.88 + rng() * 0.22);
    const rotY = rng() * Math.PI * 2;

    dummy.position.set(et.x, et.y - 0.1, et.z);
    dummy.rotation.set((rng() - 0.5) * 0.04, rotY, (rng() - 0.5) * 0.04);
    dummy.scale.set(scaleW, scaleH, scaleW);
    dummy.updateMatrix();

    trunksMesh.setMatrixAt(idx, dummy.matrix);
    canopiesMesh.setMatrixAt(idx, dummy.matrix);

    const tint =
      et.tintHex !== undefined
        ? new THREE.Color(et.tintHex)
        : treeTintPalette[idx % treeTintPalette.length]
            .clone()
            .offsetHSL((rng() - 0.5) * 0.015, 0, (rng() - 0.5) * 0.04);
    canopiesMesh.setColorAt(idx, tint);

    extraShadowTargets.push({ x: et.x, y: et.y, z: et.z, r: scaleW * 0.84 });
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
  shrubsMesh.frustumCulled = false;
  shrubs.forEach((s, idx) => {
    dummy.position.set(s.x + btOx, s.y + btOy - 0.06, s.z + btOz);
    dummy.rotation.set(0, s.rot, 0);
    dummy.scale.set(s.sx, s.sy, s.sz);
    dummy.updateMatrix();
    shrubsMesh.setMatrixAt(idx, dummy.matrix);
    shrubsMesh.setColorAt(idx, s.col);
  });
  root.add(shrubsMesh);

  // ===========================================================================
  // 3. DISCOS DE SOMBRA DE CONTACTO ULTRA-SUAVES SOB TODAS AS ÁRVORES (BT + MT + AT)
  // ===========================================================================
  const shadowTargets: Array<{ x: number; y: number; z: number; r: number }> = [];
  for (const t of trees) {
    const sx = t.x - t.scale * 0.86 * 0.16;
    const sz = t.z + t.scale * 0.86 * 0.1;
    shadowTargets.push({
      x: sx + btOx,
      y: getTerrainHeight(sx, sz) + btOy + 0.05,
      z: sz + btOz,
      r: t.scale * 0.86,
    });
  }
  for (const s of shrubs) {
    if (s.hasShadow) {
      const r = Math.max(s.sx, s.sz) * 1.05;
      const sx = s.x - r * 0.16;
      const sz = s.z + r * 0.1;
      shadowTargets.push({
        x: sx + btOx,
        y: getTerrainHeight(sx, sz) + btOy + 0.05,
        z: sz + btOz,
        r,
      });
    }
  }
  for (const et of extraShadowTargets) {
    shadowTargets.push({
      x: et.x - et.r * 0.16,
      y: et.y + 0.055,
      z: et.z + et.r * 0.1,
      r: et.r,
    });
  }

  const shadowDiscsMesh = new THREE.InstancedMesh(
    shadowDiscGeo,
    shadowDiscMat,
    shadowTargets.length
  );
  shadowDiscsMesh.renderOrder = 1;
  shadowDiscsMesh.frustumCulled = false;
  shadowTargets.forEach((st, idx) => {
    dummy.position.set(st.x, st.y, st.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(st.r, 1, st.r);
    dummy.updateMatrix();
    shadowDiscsMesh.setMatrixAt(idx, dummy.matrix);
  });
  shadowDiscsMesh.computeBoundingSphere();
  root.add(shadowDiscsMesh);

  // ===========================================================================
  // 4. TAPETE DENSO DE GRAMA INSTANCIADA (~15.500 MOITAS CHEIAS, 1 DRAW CALL)
  // ===========================================================================
  const isInDirtWheelRuts = (x: number, z: number): boolean => {
    if (isHighway) {
      // Impede spawn sobre asfalto, acostamento compacto e curva de acesso ao portão
      return getHighwayExclusionInfo(x, z, envPreset).onRoadOrAccess;
    }
    if (z <= COMPOUND_BOUNDS.zMax - 0.1) return false;
    const dx = Math.abs(x - getDirtRoadCenterX(z));
    // Acesso imediato ao portão permanece livre de grama alta
    if (z < COMPOUND_BOUNDS.zMax + 2.0 && dx < 1.95) return true;
    // Duas marcas de rodado ficam livres; apenas a estreita faixa central (dx < 0.28) pode ter mato baixo
    return dx >= 0.28 && dx <= 1.56;
  };

  const grassGeo = createLushGrassClumpGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });
  applyDenseGrassShader(grassMat, windUniforms, 0.09, 'field-lush');
  disposables.push(grassGeo, grassMat);

  // Paleta coesa de pasto natural (zero "espinhos amarelos" isolados!)
  const colLush = new THREE.Color(0xdbe8c6);   // Pasto verde cheio
  const colSunlit = new THREE.Color(0xeaf2ce); // Pasto ensolarado
  const colOlive = new THREE.Color(0xcfdab8);  // Oliva mais denso / sombreado
  const colDryTip = new THREE.Color(0xe6ddb2); // Toque suave de capim seco
  const colTmp = new THREE.Color();

  interface PlacedTuft {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    rotY: number;
    tiltX: number;
    tiltZ: number;
    col: THREE.Color;
  }

  const grassTufts: PlacedTuft[] = [];
  const pushTuft = (
    x: number,
    z: number,
    scaleXZ: number,
    scaleY: number,
    dryBias = 0,
    shadeBias = 0
  ) => {
    if (isInsideCompound(x, z, 0.22)) return;
    const y = getTerrainHeight(x, z);
    const macro = grassDensityNoise(x * 0.65, z * 0.65);

    colTmp.copy(colLush).lerp(colSunlit, macro * 0.72);
    if (shadeBias > 0) {
      colTmp.lerp(colOlive, Math.min(0.85, shadeBias));
    } else if (rng() < 0.14 + dryBias) {
      colTmp.lerp(colDryTip, 0.55);
    }
    const col = colTmp
      .clone()
      .offsetHSL((rng() - 0.5) * 0.016, (rng() - 0.5) * 0.04, (rng() - 0.5) * 0.05);

    grassTufts.push({
      x: x + btOx,
      y: y + btOy,
      z: z + btOz,
      sx: scaleXZ * (0.88 + rng() * 0.34),
      sy: scaleY,
      sz: scaleXZ * (0.88 + rng() * 0.34),
      rotY: rng() * Math.PI * 2,
      tiltX: (rng() - 0.5) * 0.14,
      tiltZ: (rng() - 0.5) * 0.14,
      col,
    });
  };

  // 4A. Perímetro externo da mureta/cerca da estação (cobertura espessa e mais alta)
  const b = COMPOUND_BOUNDS;
  const perimeterTargets = 1250;
  for (let i = 0; i < perimeterTargets; i++) {
    const side = Math.floor(rng() * 4);
    const band = 0.28 + Math.pow(rng(), 1.4) * 3.8;
    let x = 0;
    let z = 0;
    if (side === 0) {
      x = b.xMin - 2.8 + rng() * (b.xMax - b.xMin + 5.6);
      z = b.zMax + band;
    } else if (side === 1) {
      x = b.xMin - 2.8 + rng() * (b.xMax - b.xMin + 5.6);
      z = b.zMin - band;
    } else if (side === 2) {
      x = b.xMin - band;
      z = b.zMin - 2.8 + rng() * (b.zMax - b.zMin + 5.6);
    } else {
      x = b.xMax + band;
      z = b.zMin - 2.8 + rng() * (b.zMax - b.zMin + 5.6);
    }
    if (isInsideCompound(x, z, 0.28) || isInDirtWheelRuts(x, z)) continue;
    const proximityBoost = 1.0 - THREE.MathUtils.clamp(band / 4.0, 0, 1);
    const sy = 0.95 + proximityBoost * 0.65 + rng() * 0.4;
    const sxz = 0.95 + proximityBoost * 0.35 + rng() * 0.25;
    pushTuft(x, z, sxz, sy, 0.06, 0.12);
  }

  // 4B. Bordas da estrada: no modo 'rodovia-rural' reforça acostamento/cerca/alça; em 'campo-aberto' preserva a trilha original
  if (isHighway) {
    // Reforço de tufos cheios encostados nas bordas externas do acostamento e da cerca rústica de madeira
    const highwayBorderCount = 1350;
    for (let i = 0; i < highwayBorderCount; i++) {
      const x = -110 + rng() * 220;
      const sideSign = rng() < 0.5 ? -1 : 1;
      const distFromAxis = 6.2 + Math.pow(rng(), 1.25) * 4.4;
      const z = getHighwayCenterZ(x) + sideSign * distFromAxis;
      if (isInsideCompound(x, z, 0.3) || isInDirtWheelRuts(x, z)) continue;
      const nearShoulder = 1.0 - THREE.MathUtils.clamp((distFromAxis - 6.2) / 4.4, 0, 1);
      const sy = 0.88 + nearShoulder * 0.62 + rng() * 0.42;
      pushTuft(x, z, 0.95 + rng() * 0.38, sy, 0.14, 0.0);
    }
  } else {
    const roadEdgeCount = 1050;
    for (let i = 0; i < roadEdgeCount; i++) {
      const z = b.zMax + 0.9 + Math.pow(rng(), 0.88) * 74.0;
      const roadX = getDirtRoadCenterX(z);
      if (i < 160 && z > b.zMax + 2.4) {
        const x = roadX + (rng() - 0.5) * 0.38;
        const sy = 0.38 + rng() * 0.32;
        pushTuft(x, z, 0.45 + rng() * 0.22, sy, 0.14, 0.0);
      } else {
        const sideSign = rng() < 0.5 ? -1 : 1;
        const edgeOffset = 1.62 + Math.pow(rng(), 1.35) * 3.6 + Math.sin(z * 0.55) * 0.18;
        const x = roadX + sideSign * edgeOffset;
        if (isInsideCompound(x, z, 0.3) || isInDirtWheelRuts(x, z)) continue;
        const nearEdge = 1.0 - THREE.MathUtils.clamp((edgeOffset - 1.62) / 3.6, 0, 1);
        const sy = 0.9 + nearEdge * 0.55 + rng() * 0.38;
        pushTuft(x, z, 0.95 + rng() * 0.35, sy, 0.1, 0.0);
      }
    }
  }

  // 4C. Base das árvores (capim mais denso e sombreado)
  for (const t of trees) {
    const distFromCenter = Math.hypot(t.x, t.z);
    const perTree = distFromCenter < 74 ? 18 : 8;
    for (let k = 0; k < perTree; k++) {
      const ang = rng() * Math.PI * 2;
      const rad = 0.45 + Math.pow(rng(), 0.9) * (t.scale * 0.65);
      const x = t.x + Math.cos(ang) * rad;
      const z = t.z + Math.sin(ang) * rad;
      if (isInsideCompound(x, z, 0.32) || isInDirtWheelRuts(x, z)) continue;
      const sy = 0.95 + rng() * 0.68;
      pushTuft(x, z, 1.0 + rng() * 0.4, sy, 0.0, 0.38);
    }
  }

  // 4D. Tapete contínuo de campo próximo com borda orgânica ondulada (sem corte reto ou circular)
  const innerRadius = 50.0;
  const innerStep = 0.94;
  const centerX = isCR ? 8.0 : -1.6;
  const getOrganicRadiusBias = (x: number, z: number): number => {
    const ang = Math.atan2(z, x - centerX);
    return Math.sin(ang * 3.0 + 0.4) * 9.5 + Math.cos(ang * 5.0 - 0.9) * 6.0;
  };

  for (let gx = -innerRadius - 16; gx <= innerRadius + 16; gx += innerStep) {
    for (let gz = -innerRadius - 16; gz <= innerRadius + 16; gz += innerStep) {
      const x = centerX + gx + (rng() - 0.5) * innerStep * 0.92;
      const z = gz + (rng() - 0.5) * innerStep * 0.92;
      const dist = Math.hypot(x - centerX, z);
      const localInnerLimit = innerRadius + getOrganicRadiusBias(x, z);
      if (dist > localInnerLimit) continue;
      if (isInsideCompound(x, z, 0.35) || isInDirtWheelRuts(x, z)) continue;

      // Decaimento suave de densidade nos últimos 12m para fundir sem degrau com o anel externo
      const softEdge = 1.0 - THREE.MathUtils.smoothstep(dist, localInnerLimit - 12.0, localInnerLimit);
      if (rng() > 0.35 + softEdge * 0.65) continue;

      const wave = grassDensityNoise(x, z);
      const edgeBoost = isHighway && getHighwayExclusionInfo(x, z, envPreset).onRoadEdgeBand ? 0.3 : 0.0;
      const sy = (0.68 + wave * 0.72 + edgeBoost + rng() * 0.32) * (0.78 + softEdge * 0.22);
      const sxz = 0.95 + wave * 0.42 + edgeBoost * 0.4 + rng() * 0.28;
      const dryBias = wave < 0.35 ? 0.16 : 0.03;
      pushTuft(x, z, sxz, sy, dryBias, 0.0);
    }
  }

  // 4E. Transição orgânica longa para o horizonte (decaimento suave de densidade e altura sem linha de corte)
  const outerRadius = 114.0;
  const outerStep = 2.35;
  for (let gx = -outerRadius - 14; gx <= outerRadius + 14; gx += outerStep) {
    for (let gz = -outerRadius - 14; gz <= outerRadius + 14; gz += outerStep) {
      const x = centerX + gx + (rng() - 0.5) * outerStep * 0.94;
      const z = gz + (rng() - 0.5) * outerStep * 0.94;
      const dist = Math.hypot(x - centerX, z);
      const bias = getOrganicRadiusBias(x, z);
      const localInner = innerRadius + bias - 10.0;
      const localOuter = outerRadius + bias * 1.15;
      if (dist <= localInner || dist > localOuter) continue;
      if (isInsideCompound(x, z, 0.4) || isInDirtWheelRuts(x, z)) continue;

      const fadeOut = 1.0 - THREE.MathUtils.smoothstep(dist, localInner + 8.0, localOuter);
      const densityProb = Math.pow(fadeOut, 1.35);
      if (rng() > densityProb) continue;

      const wave = grassDensityNoise(x, z);
      const heightTaper = 0.28 + fadeOut * 0.92;
      const sy = (0.72 + wave * 0.65 + rng() * 0.3) * heightTaper;
      const sxz = (1.35 + wave * 0.55 + rng() * 0.4) * (0.68 + fadeOut * 0.42);
      pushTuft(x, z, sxz, sy, 0.1, 0.0);
    }
  }

  // 4F. Grama original da BT espalhada nas áreas verdes livres de MT e AT (respeitando 100% ExclusionZone[])
  for (const zone of extraGrassZones) {
    let added = 0;
    let attempts = 0;
    const maxAttempts = zone.count * 5;
    while (added < zone.count && attempts < maxAttempts) {
      attempts++;
      const ang = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * zone.radius;
      const wx = zone.centerX + Math.cos(ang) * rad;
      const wz = zone.centerZ + Math.sin(ang) * rad;
      if (isPointInExclusionZones(wx, wz, zone.exclusions, 0.35)) continue;

      const wave = grassDensityNoise(wx, wz);
      colTmp.copy(colLush).lerp(colSunlit, wave * 0.65);
      const col = colTmp
        .clone()
        .offsetHSL((rng() - 0.5) * 0.016, (rng() - 0.5) * 0.04, (rng() - 0.5) * 0.05);
      grassTufts.push({
        x: wx,
        y: 0.02,
        z: wz,
        sx: 0.9 + rng() * 0.45,
        sy: 0.65 + wave * 0.55 + rng() * 0.25,
        sz: 0.9 + rng() * 0.45,
        rotY: rng() * Math.PI * 2,
        tiltX: (rng() - 0.5) * 0.12,
        tiltZ: (rng() - 0.5) * 0.12,
        col,
      });
      added++;
    }
  }

  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassTufts.length);
  grassMesh.castShadow = false;
  grassMesh.receiveShadow = true;
  grassMesh.frustumCulled = false;
  grassTufts.forEach((g, idx) => {
    dummy.position.set(g.x, g.y, g.z);
    dummy.rotation.set(g.tiltX, g.rotY, g.tiltZ);
    dummy.scale.set(g.sx, g.sy, g.sz);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(idx, dummy.matrix);
    grassMesh.setColorAt(idx, g.col);
  });
  grassMesh.computeBoundingSphere();
  root.add(grassMesh);

  // ===========================================================================
  // 5. MICROELEMENTOS LEVES: CAPIM ALTO SECO + PEDRAS PEQUENAS (2 InstancedMesh)
  // ===========================================================================
  const dryClumpMat = new THREE.MeshStandardMaterial({
    color: 0xd9c682,
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.97,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });
  applyDenseGrassShader(dryClumpMat, windUniforms, 0.12, 'dry-tall');
  disposables.push(dryClumpMat);

  interface PlacedDryClump {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    rotY: number;
    col: THREE.Color;
  }
  const dryClumps: PlacedDryClump[] = [];

  for (let i = 0; i < 185; i++) {
    let x = 0;
    let z = 0;
    if (i < 95) {
      if (isHighway) {
        // Bordas do acostamento e cerca de madeira da rodovia
        x = -75 + rng() * 150;
        const sideSign = rng() < 0.5 ? -1 : 1;
        z = getHighwayCenterZ(x) + sideSign * (6.3 + rng() * 3.4);
      } else {
        // Bordas do caminho de terra original
        z = b.zMax + 1.2 + rng() * 52.0;
        const sideSign = rng() < 0.5 ? -1 : 1;
        x = getDirtRoadCenterX(z) + sideSign * (1.72 + rng() * 1.9);
      }
    } else if (i < 155) {
      // Perímetro externo da mureta/cerca
      const side = Math.floor(rng() * 4);
      const off = 0.35 + rng() * 1.85;
      if (side === 0) {
        x = b.xMin - 1.2 + rng() * (b.xMax - b.xMin + 2.4);
        z = b.zMax + off;
      } else if (side === 1) {
        x = b.xMin - 1.2 + rng() * (b.xMax - b.xMin + 2.4);
        z = b.zMin - off;
      } else if (side === 2) {
        x = b.xMin - off;
        z = b.zMin - 1.2 + rng() * (b.zMax - b.zMin + 2.4);
      } else {
        x = b.xMax + off;
        z = b.zMin - 1.2 + rng() * (b.zMax - b.zMin + 2.4);
      }
    } else {
      // Pequenos pontos isolados no campo próximo
      const ang = rng() * Math.PI * 2;
      const rad = 11 + rng() * 28;
      x = Math.cos(ang) * rad - 1.5;
      z = Math.sin(ang) * rad;
    }

    if (isInsideCompound(x, z, 0.25) || isInDirtWheelRuts(x, z)) continue;
    const y = getTerrainHeight(x, z);
    const col = new THREE.Color(0xe6d496).offsetHSL(
      (rng() - 0.5) * 0.025,
      (rng() - 0.5) * 0.08,
      (rng() - 0.5) * 0.09
    );
    dryClumps.push({
      x,
      y,
      z,
      sx: 0.55 + rng() * 0.35,
      sy: 1.35 + rng() * 0.7,
      sz: 0.55 + rng() * 0.35,
      rotY: rng() * Math.PI * 2,
      col,
    });
  }

  const dryClumpsMesh = new THREE.InstancedMesh(grassGeo, dryClumpMat, dryClumps.length);
  dryClumpsMesh.castShadow = false;
  dryClumpsMesh.receiveShadow = true;
  dryClumpsMesh.frustumCulled = false;
  dryClumps.forEach((c, idx) => {
    dummy.position.set(c.x + btOx, c.y + btOy, c.z + btOz);
    dummy.rotation.set((rng() - 0.5) * 0.14, c.rotY, (rng() - 0.5) * 0.14);
    dummy.scale.set(c.sx, c.sy, c.sz);
    dummy.updateMatrix();
    dryClumpsMesh.setMatrixAt(idx, dummy.matrix);
    dryClumpsMesh.setColorAt(idx, c.col);
  });
  dryClumpsMesh.computeBoundingSphere();
  root.add(dryClumpsMesh);

  // Pedras pequenas / cascalho espalhado nas bordas do caminho e junto à mureta
  const stoneGeo = new THREE.IcosahedronGeometry(0.11, 0);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });
  disposables.push(stoneGeo, stoneMat);

  const stonePalette = [
    new THREE.Color(0x8d877a),
    new THREE.Color(0x78746b),
    new THREE.Color(0x9a8c76),
    new THREE.Color(0x6b675f),
  ];

  interface PlacedStone {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    rx: number;
    ry: number;
    rz: number;
    col: THREE.Color;
  }
  const stones: PlacedStone[] = [];

  for (let i = 0; i < 145; i++) {
    let x = 0;
    let z = 0;
    if (i < 90) {
      if (isHighway) {
        // Pedras discretas na margem externa do acostamento da rodovia
        x = -65 + rng() * 130;
        const sideSign = rng() < 0.5 ? -1 : 1;
        z = getHighwayCenterZ(x) + sideSign * (5.9 + rng() * 2.2);
      } else {
        // Acostamento da estrada de terra original
        z = b.zMax + 0.6 + rng() * 46.0;
        const sideSign = rng() < 0.5 ? -1 : 1;
        x = getDirtRoadCenterX(z) + sideSign * (1.35 + rng() * 1.85);
      }
    } else {
      // Borda externa da mureta do cercado
      const side = Math.floor(rng() * 4);
      const off = 0.25 + rng() * 1.65;
      if (side === 0) {
        x = b.xMin - 0.8 + rng() * (b.xMax - b.xMin + 1.6);
        z = b.zMax + off;
      } else if (side === 1) {
        x = b.xMin - 0.8 + rng() * (b.xMax - b.xMin + 1.6);
        z = b.zMin - off;
      } else if (side === 2) {
        x = b.xMin - off;
        z = b.zMin - 0.8 + rng() * (b.zMax - b.zMin + 1.6);
      } else {
        x = b.xMax + off;
        z = b.zMin - 0.8 + rng() * (b.zMax - b.zMin + 1.6);
      }
    }

    if (isInsideCompound(x, z, 0.16) || (isHighway && getHighwayExclusionInfo(x, z, envPreset).distToHighway < 4.5)) continue;
    const y = getTerrainHeight(x, z);
    const base = 0.62 + rng() * 1.15;
    const col = stonePalette[i % stonePalette.length]
      .clone()
      .offsetHSL(0, 0, (rng() - 0.5) * 0.08);
    stones.push({
      x,
      y: y - 0.02,
      z,
      sx: base * (0.85 + rng() * 0.5),
      sy: base * (0.34 + rng() * 0.26),
      sz: base * (0.85 + rng() * 0.5),
      rx: rng() * Math.PI,
      ry: rng() * Math.PI * 2,
      rz: rng() * Math.PI,
      col,
    });
  }

  const stonesMesh = new THREE.InstancedMesh(stoneGeo, stoneMat, stones.length);
  stonesMesh.castShadow = false;
  stonesMesh.receiveShadow = true;
  stonesMesh.frustumCulled = false;
  stones.forEach((st, idx) => {
    dummy.position.set(st.x + btOx, st.y + btOy, st.z + btOz);
    dummy.rotation.set(st.rx, st.ry, st.rz);
    dummy.scale.set(st.sx, st.sy, st.sz);
    dummy.updateMatrix();
    stonesMesh.setMatrixAt(idx, dummy.matrix);
    stonesMesh.setColorAt(idx, st.col);
  });
  stonesMesh.computeBoundingSphere();
  root.add(stonesMesh);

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
