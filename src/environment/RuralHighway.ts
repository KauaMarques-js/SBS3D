import * as THREE from 'three';
import { PBRLibrary, createCable, createStrut } from '../materials/pbrLibrary';
import {
  ACTIVE_ENVIRONMENT,
  EnvironmentPreset,
  getActiveSiteConfig,
  hasComandoRegional,
} from '../presets/siteConfig';
import { getTerrainHeight } from './TerrainAndYard';
import {
  HIGHWAY_HALF_WIDTH,
  HIGHWAY_SHOULDER_OUTER,
  JOINED_HIGHWAY_END_X,
  eastRuralConnector,
  getHighwayCenterZ,
  getHighwayNormalXZ,
  getRuralConnectorDistance,
  westRuralConnector,
} from './RuralRoadLayout';

export { HIGHWAY_HALF_WIDTH, HIGHWAY_SHOULDER_OUTER, getHighwayCenterZ, getHighwayNormalXZ } from './RuralRoadLayout';

// Curva curta de terra batida e cascalho ligando o acostamento frontal da rodovia ao portão da SBS BT
const ACCESS_CURVE_FRONT = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-2.4, 0, 5.15),   // Portão frontal da ERB BT
  new THREE.Vector3(-3.1, 0, 8.6),    // Saída frontal suave
  new THREE.Vector3(-5.8, 0, 12.6),   // Curva orgânica rumo à rodovia
  new THREE.Vector3(-9.2, 0, 15.6),   // Aproximação do acostamento
  new THREE.Vector3(-12.2, 0, 17.5),  // Entroncamento aberto no acostamento frontal (-Z da pista)
]);

interface AccessSample {
  x: number;
  z: number;
  halfW: number;
}

const ACCESS_SAMPLES: AccessSample[] = (() => {
  const count = 40;
  const arr: AccessSample[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const p = ACCESS_CURVE_FRONT.getPoint(t);
    const flare = THREE.MathUtils.smoothstep(t, 0.7, 1.0) * 1.95;
    const gateTaper = (1 - THREE.MathUtils.smoothstep(t, 0.0, 0.16)) * 0.35;
    arr.push({
      x: p.x,
      z: p.z,
      halfW: 2.3 + flare - gateTaper,
    });
  }
  return arr;
})();

export interface HighwayExclusionInfo {
  /** Verdadeiro sobre o asfalto, acostamento compacto ou alça de acesso ao portão */
  onRoadOrAccess: boolean;
  /** Verdadeiro na faixa imediatamente externa ao acostamento ou à alça (ideal para reforço de grama) */
  onRoadEdgeBand: boolean;
  /** Distância mínima ao eixo da rodovia (m) */
  distToHighway: number;
  /** Distância mínima ao eixo da curva de acesso (m) */
  distToAccess: number;
}

/**
 * Máscara espacial compartilhada com TerrainAndYard.ts e Vegetation.ts:
 * impede spawn de árvores/grama no asfalto, acostamento e curva de acesso,
 * e identifica a faixa de borda para concentrar moitas extras.
 */
export function getHighwayExclusionInfo(
  x: number,
  z: number,
  _envPreset: EnvironmentPreset = ACTIVE_ENVIRONMENT
): HighwayExclusionInfo {
  const hz = getHighwayCenterZ(x);
  const { nz } = getHighwayNormalXZ(x);
  const distToHighway = Math.min(Math.abs(z - hz) * nz, getRuralConnectorDistance(x, z));

  let distToAccess = Infinity;
  let localAccessHalfW = 2.35;
  for (let i = 0; i < ACCESS_SAMPLES.length; i++) {
    const s = ACCESS_SAMPLES[i];
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < distToAccess) {
      distToAccess = d;
      localAccessHalfW = s.halfW;
    }
  }

  const onHighway = distToHighway < 6.05;
  const onAccess = distToAccess < localAccessHalfW + 0.18;
  const onRoadOrAccess = onHighway || onAccess;

  const onHighwayEdge = distToHighway >= 6.05 && distToHighway <= 9.6;
  const onAccessEdge = distToAccess >= localAccessHalfW + 0.18 && distToAccess <= localAccessHalfW + 2.4;

  return {
    onRoadOrAccess,
    onRoadEdgeBand: !onRoadOrAccess && (onHighwayEdge || onAccessEdge),
    distToHighway,
    distToAccess,
  };
}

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
 * Constrói uma faixa contínua conformada à função de altura `getTerrainHeight(x, z)`
 * com perfil transversal configurável (offset de altura + UVs limpos) para zero flutuação e zero z-fighting.
 */
function buildConformedHighwayRibbon(
  centerline: readonly { x: number; z: number; nx: number; nz: number }[],
  crossProfile: Array<{ offset: number; u: number; yLift: number }>,
  vTileMeters: number
): THREE.BufferGeometry {
  const cols = crossProfile.length;
  const rows = centerline.length;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices: number[] = [];

  let arcLen = 0;
  let previous = centerline[0];

  for (let r = 0; r < rows; r++) {
    const point = centerline[r];
    const { x, z, nx, nz } = point;
    arcLen += Math.hypot(x - previous.x, z - previous.z);
    previous = point;
    const vCoord = arcLen / vTileMeters;

    for (let c = 0; c < cols; c++) {
      const cp = crossProfile[c];
      const vx = x + nx * cp.offset;
      const vz = z + nz * cp.offset;
      const vy = getTerrainHeight(vx, vz) + cp.yLift;

      const vIdx = r * cols + c;
      positions[vIdx * 3] = vx;
      positions[vIdx * 3 + 1] = vy;
      positions[vIdx * 3 + 2] = vz;

      uvs[vIdx * 2] = cp.u;
      uvs[vIdx * 2 + 1] = vCoord;
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Constrói a malha da curva de acesso em terra batida/cascalho conformada ao terreno.
 */
function buildAccessCurveGeometry(): THREE.BufferGeometry {
  const segs = 36;
  const cols = 5;
  const rows = segs + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices: number[] = [];

  let arcLen = 0;
  let prevPt = ACCESS_CURVE_FRONT.getPoint(0);

  for (let r = 0; r < rows; r++) {
    const t = r / segs;
    const pt = ACCESS_CURVE_FRONT.getPoint(t);
    const tan = ACCESS_CURVE_FRONT.getTangent(t).normalize();
    if (r > 0) {
      arcLen += Math.hypot(pt.x - prevPt.x, pt.z - prevPt.z);
    }
    prevPt = pt;

    const nx = -tan.z;
    const nz = tan.x;
    const flare = THREE.MathUtils.smoothstep(t, 0.68, 1.0) * 2.15;
    const gateTaper = (1 - THREE.MathUtils.smoothstep(t, 0.0, 0.16)) * 0.3;
    const halfW = 2.6 + flare - gateTaper;

    for (let c = 0; c < cols; c++) {
      const frac = c / (cols - 1);
      const offset = (frac - 0.5) * 2 * halfW;
      const vx = pt.x + nx * offset;
      const vz = pt.z + nz * offset;
      const centerLift = 0.045 + (1 - Math.abs(frac - 0.5) * 2) * 0.015;
      const vy = getTerrainHeight(vx, vz) + centerLift;

      const vIdx = r * cols + c;
      positions[vIdx * 3] = vx;
      positions[vIdx * 3 + 1] = vy;
      positions[vIdx * 3 + 2] = vz;

      uvs[vIdx * 2] = frac;
      uvs[vIdx * 2 + 1] = arcLen / 7.5;
    }
  }

  for (let r = 0; r < segs; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface RuralHighwayBuildResult {
  group: THREE.Group;
  dispose(): void;
}

/**
 * Camada modular da Rodovia Rural Asfaltada alinhada à frente (+Z) da SBS BT e do COMANDO REGIONAL:
 * - Pista simples asfaltada + acostamentos de terra avermelhada esfumados sobre o terreno existente
 * - Curva curta de terra batida/cascalho conectando o acostamento diretamente ao portão frontal da ERB BT
 * - Postes de energia paralelos (`InstancedMesh`) + derivação coerente até o padrão de entrada rural
 * - Cerca rústica de madeira (`InstancedMesh`) + porteira simples e fios leves na faixa de domínio
 */
export function buildRuralHighway(
  pbr: PBRLibrary,
  envPreset: EnvironmentPreset = ACTIVE_ENVIRONMENT,
  joinCity = false
): RuralHighwayBuildResult {
  const withCR = hasComandoRegional(envPreset);
  const root = new THREE.Group();
  root.name = 'EnvironmentRuralHighway';

  const disposables: Array<{ dispose(): void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // ===========================================================================
  // 1. PISTA ASFALTADA + ACOSTAMENTOS EM TERRA AVERMELHADA (conformados ao terreno)
  // ===========================================================================
  const roadEnd = joinCity ? JOINED_HIGHWAY_END_X : 186;
  const roadSegs = Math.ceil(roadEnd * 2 / 2.25);
  const sampleConnector = (curve: THREE.CubicBezierCurve3, west: boolean) => {
    const length = curve.getLength();
    const segments = Math.ceil(length / 1.5);
    const cityTrim = 4.25 / length;
    return Array.from({ length: segments }, (_, i) => {
      const u = west
        ? THREE.MathUtils.lerp(cityTrim, 1, i / segments)
        : THREE.MathUtils.lerp(0, 1 - cityTrim, (i + 1) / segments);
      const point = curve.getPointAt(u);
      const tangent = curve.getTangentAt(u);
      return { x: point.x, z: point.z, nx: -tangent.z, nz: tangent.x };
    });
  };
  const centerline = Array.from({ length: roadSegs + 1 }, (_, i) => {
    const x = THREE.MathUtils.lerp(-roadEnd, roadEnd, i / roadSegs);
    return { x, z: getHighwayCenterZ(x), ...getHighwayNormalXZ(x) };
  });
  if (joinCity) {
    // Uma única fita compartilha vértices e mantém a fase da pintura nas curvas.
    centerline.unshift(...sampleConnector(westRuralConnector, true));
    centerline.push(...sampleConnector(eastRuralConnector, false));
  }

  const asphaltGeo = trackGeo(
    buildConformedHighwayRibbon(
      centerline,
      [
        { offset: -HIGHWAY_HALF_WIDTH, u: 0.0, yLift: 0.06 },
        { offset: -HIGHWAY_HALF_WIDTH * 0.5, u: 0.25, yLift: 0.095 },
        { offset: 0, u: 0.5, yLift: 0.115 },
        { offset: HIGHWAY_HALF_WIDTH * 0.5, u: 0.75, yLift: 0.095 },
        { offset: HIGHWAY_HALF_WIDTH, u: 1.0, yLift: 0.06 },
      ],
      12.0
    )
  );
  const asphaltMesh = new THREE.Mesh(asphaltGeo, pbr.highwayAsphalt);
  asphaltMesh.castShadow = false;
  asphaltMesh.receiveShadow = true;
  asphaltMesh.renderOrder = 2;
  root.add(asphaltMesh);

  // Acostamento lado da estação (-Z relativo à pista)
  const stationShoulderGeo = trackGeo(
    buildConformedHighwayRibbon(
      centerline,
      [
        { offset: -HIGHWAY_SHOULDER_OUTER, u: 1.0, yLift: 0.025 },
        { offset: -HIGHWAY_HALF_WIDTH - 1.4, u: 0.45, yLift: 0.045 },
        { offset: -HIGHWAY_HALF_WIDTH + 0.25, u: 0.0, yLift: 0.052 },
      ],
      9.0
    )
  );
  const stationShoulderMesh = new THREE.Mesh(stationShoulderGeo, pbr.highwayShoulder);
  stationShoulderMesh.castShadow = false;
  stationShoulderMesh.receiveShadow = true;
  stationShoulderMesh.renderOrder = 1;
  root.add(stationShoulderMesh);

  // Acostamento lado externo (+Z relativo à pista)
  const outerShoulderGeo = trackGeo(
    buildConformedHighwayRibbon(
      centerline,
      [
        { offset: HIGHWAY_HALF_WIDTH - 0.25, u: 0.0, yLift: 0.052 },
        { offset: HIGHWAY_HALF_WIDTH + 1.4, u: 0.45, yLift: 0.045 },
        { offset: HIGHWAY_SHOULDER_OUTER, u: 1.0, yLift: 0.025 },
      ],
      9.0
    )
  );
  const outerShoulderMesh = new THREE.Mesh(outerShoulderGeo, pbr.highwayShoulder);
  outerShoulderMesh.castShadow = false;
  outerShoulderMesh.receiveShadow = true;
  outerShoulderMesh.renderOrder = 1;
  root.add(outerShoulderMesh);

  // ===========================================================================
  // 2. CURVA DE ACESSO EM TERRA BATIDA E CASCALHO (Rodovia Frontal -> Portão SBS BT)
  // ===========================================================================
  const accessGeo = trackGeo(buildAccessCurveGeometry());
  const accessMesh = new THREE.Mesh(accessGeo, pbr.accessDirtRoad);
  accessMesh.castShadow = false;
  accessMesh.receiveShadow = true;
  accessMesh.renderOrder = 1;
  root.add(accessMesh);

  // ===========================================================================
  // 3. POSTES DE ENERGIA PARALELOS À PISTA (InstancedMesh) + DERIVAÇÃO RURAL
  // ===========================================================================
  // Espaçados respeitando os acessos da SBS (-12..-8) e do COMANDO REGIONAL (+9..+16)
  const poleXs = [-164, -134, -104, -74, -44, -16.5, 4.2, 32.8, 64, 96, 128, 160];
  const poleH = 8.9;
  const poleOffset = -7.35; // Margem voltada à estação (como em `refs/conceito-cr-sbs.jpg`)

  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.175, poleH, 8));
  const crossarmGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.12, 1.9));
  const insulatorGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.046, 0.13, 8));

  const polesMesh = new THREE.InstancedMesh(poleGeo, pbr.concrete, poleXs.length);
  polesMesh.castShadow = true;
  polesMesh.receiveShadow = true;

  const armsMesh = new THREE.InstancedMesh(crossarmGeo, pbr.woodPole, poleXs.length);
  armsMesh.castShadow = false;
  armsMesh.receiveShadow = true;

  const insMesh = new THREE.InstancedMesh(insulatorGeo, pbr.ceramicInsulator, poleXs.length * 3);

  const dummy = new THREE.Object3D();
  const wirePaths: [THREE.Vector3[], THREE.Vector3[], THREE.Vector3[]] = [[], [], []];
  let tapPoleTop: THREE.Vector3 | null = null;
  let insIdx = 0;

  poleXs.forEach((px, idx) => {
    const hz = getHighwayCenterZ(px);
    const { nx, nz } = getHighwayNormalXZ(px);
    const wx = px + nx * poleOffset;
    const wz = hz + nz * poleOffset;
    const wy = getTerrainHeight(wx, wz);

    dummy.position.set(wx, wy + poleH * 0.5 - 0.35, wz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    polesMesh.setMatrixAt(idx, dummy.matrix);

    const roadYaw = Math.atan2(nx, nz);
    const armY = wy + poleH - 0.92;
    dummy.position.set(wx, armY, wz);
    dummy.rotation.set(0, roadYaw, 0);
    dummy.updateMatrix();
    armsMesh.setMatrixAt(idx, dummy.matrix);

    [-0.78, 0, 0.78].forEach((lat, wIdx) => {
      const ix = wx + nx * lat;
      const iz = wz + nz * lat;
      const iy = armY + 0.12;
      dummy.position.set(ix, iy, iz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      insMesh.setMatrixAt(insIdx++, dummy.matrix);
      wirePaths[wIdx].push(new THREE.Vector3(ix, iy + 0.05, iz));
    });

    // Poste à frente-esquerda da SBS (x = -16.5) faz derivação limpa até o padrão de entrada rural
    if (Math.abs(px + 16.5) < 0.5) {
      tapPoleTop = new THREE.Vector3(wx - nx * 0.25, armY - 0.45, wz - nz * 0.25);
    }
  });

  polesMesh.computeBoundingSphere();
  armsMesh.computeBoundingSphere();
  insMesh.computeBoundingSphere();
  root.add(polesMesh, armsMesh, insMesh);

  const wireMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x1e2228,
    })
  );

  for (const pts of wirePaths) {
    const sagPts: THREE.Vector3[] = [];
    for (let i = 0; i < pts.length; i++) {
      sagPts.push(pts[i]);
      if (i < pts.length - 1) {
        const mid = pts[i].clone().lerp(pts[i + 1], 0.5);
        mid.y -= 0.48;
        sagPts.push(mid);
      }
    }
    const wire = createCable(sagPts, 0.017, wireMat, 68, 4);
    wire.castShadow = false;
    wire.receiveShadow = false;
    disposables.push(wire.geometry);
    root.add(wire);
  }

  // Derivação aérea coerente do poste da rodovia (x=-16.5) até o Padrão de Entrada Rural (-8.34, 4.26, 2.85)
  const cfg = getActiveSiteConfig();
  if (tapPoleTop && cfg.useRuralPowerStandard) {
    const tap = tapPoleTop as THREE.Vector3;
    const entryInsPos = new THREE.Vector3(cfg.compoundBounds.xMin + 0.26, 4.26, 2.85);
    const mid1 = tap.clone().lerp(entryInsPos, 0.5);
    mid1.y -= 0.58;
    const dropA = createCable([tap, mid1, entryInsPos], 0.014, wireMat, 18, 4);
    dropA.castShadow = false;
    disposables.push(dropA.geometry);
    root.add(dropA);

    const tapB = tap.clone().add(new THREE.Vector3(0.24, -0.18, -0.06));
    const entryB = entryInsPos.clone().add(new THREE.Vector3(0.06, -0.16, 0.06));
    const mid2 = tapB.clone().lerp(entryB, 0.5);
    mid2.y -= 0.64;
    const dropB = createCable([tapB, mid2, entryB], 0.012, wireMat, 18, 4);
    dropB.castShadow = false;
    disposables.push(dropB.geometry);
    root.add(dropB);
  }

  // ===========================================================================
  // 4. CERCA RÚSTICA DE FAZENDA (Mourões InstancedMesh + Fios + Porteira)
  // ===========================================================================
  const rng = createRng(7741);
  interface FencePostData {
    x: number;
    y: number;
    z: number;
    scaleY: number;
    tiltX: number;
    tiltZ: number;
    rotY: number;
  }

  const fencePosts: FencePostData[] = [];
  const wireVerts: number[] = [];
  const postBaseH = 1.38;

  const addFenceRun = (
    xStart: number,
    xEnd: number,
    sideOffset: number,
    step: number,
    skipGap?: { minX: number; maxX: number }
  ) => {
    let prevPost: FencePostData | null = null;
    for (let x = xStart; x <= xEnd; x += step) {
      if (skipGap && x > skipGap.minX && x < skipGap.maxX) {
        prevPost = null;
        continue;
      }
      const hz = getHighwayCenterZ(x);
      const { nx, nz } = getHighwayNormalXZ(x);
      const px = x + nx * sideOffset + (rng() - 0.5) * 0.14;
      const pz = hz + nz * sideOffset + (rng() - 0.5) * 0.14;
      const py = getTerrainHeight(px, pz);

      const post: FencePostData = {
        x: px,
        y: py,
        z: pz,
        scaleY: 0.9 + rng() * 0.2,
        tiltX: (rng() - 0.5) * 0.07,
        tiltZ: (rng() - 0.5) * 0.07,
        rotY: rng() * Math.PI * 2,
      };
      fencePosts.push(post);

      if (prevPost) {
        for (const hFrac of [0.34, 0.58, 0.82]) {
          wireVerts.push(
            prevPost.x,
            prevPost.y + postBaseH * prevPost.scaleY * hFrac,
            prevPost.z,
            post.x,
            post.y + postBaseH * post.scaleY * hFrac,
            post.z
          );
        }
      }
      prevPost = post;
    }
  };

  // Margem externa (+Z): cerca contínua com vão para porteira rústica
  addFenceRun(-148, 148, 9.2, 4.1, { minX: -36.5, maxX: -32.0 });
  // Margem da estação (-Z): respeita o acesso da SBS e o terreno do COMANDO REGIONAL
  addFenceRun(-148, -17.5, -8.4, 4.2);
  addFenceRun(withCR ? 34.5 : 8.5, 148, -8.4, 4.2);

  const woodPostGeo = trackGeo(new THREE.CylinderGeometry(0.058, 0.074, postBaseH, 6));
  const fencePostsMesh = new THREE.InstancedMesh(woodPostGeo, pbr.woodPole, fencePosts.length);
  fencePostsMesh.castShadow = false;
  fencePostsMesh.receiveShadow = true;

  fencePosts.forEach((p, idx) => {
    dummy.position.set(p.x, p.y + (postBaseH * p.scaleY) * 0.5 - 0.14, p.z);
    dummy.rotation.set(p.tiltX, p.rotY, p.tiltZ);
    dummy.scale.set(1, p.scaleY, 1);
    dummy.updateMatrix();
    fencePostsMesh.setMatrixAt(idx, dummy.matrix);
  });
  fencePostsMesh.computeBoundingSphere();
  root.add(fencePostsMesh);

  const fenceWireGeo = trackGeo(new THREE.BufferGeometry());
  fenceWireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
  const fenceWireMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x5c6066,
      transparent: true,
      opacity: 0.72,
    })
  );
  const fenceWires = new THREE.LineSegments(fenceWireGeo, fenceWireMat);
  root.add(fenceWires);

  // Porteira rústica simples de madeira na margem externa
  const gateX1 = -36.2;
  const gateX2 = -32.2;
  const g1z = getHighwayCenterZ(gateX1) + 9.2;
  const g2z = getHighwayCenterZ(gateX2) + 9.2;
  const g1y = getTerrainHeight(gateX1, g1z);
  const g2y = getTerrainHeight(gateX2, g2z);
  for (const railY of [0.35, 0.65, 0.95, 1.22]) {
    const bar = createStrut(
      new THREE.Vector3(gateX1, g1y + railY, g1z),
      new THREE.Vector3(gateX2, g2y + railY, g2z),
      0.036,
      pbr.woodPole,
      5
    );
    bar.castShadow = false;
    disposables.push(bar.geometry);
    root.add(bar);
  }
  const diag = createStrut(
    new THREE.Vector3(gateX1, g1y + 0.35, g1z),
    new THREE.Vector3(gateX2, g2y + 1.22, g2z),
    0.032,
    pbr.woodPole,
    5
  );
  diag.castShadow = false;
  disposables.push(diag.geometry);
  root.add(diag);

  return {
    group: root,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
