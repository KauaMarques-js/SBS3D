import * as THREE from 'three';
import { PBRLibrary, createStrut } from '../materials/pbrLibrary';
import { SiteTier, getActiveSiteConfig } from '../presets/siteConfig';
import { CR_BOUNDS, CR_DRIVEWAY_BOUNDS } from './ComandoRegional';
import { ExclusionZone, ExtraTreeSpot, isPointInExclusionZones } from './Vegetation';

export interface UrbanEnvironmentResult {
  group: THREE.Group;
  remoteBeacons: THREE.Mesh[];
  remoteDishTargets: THREE.Vector3[];
  /** Posições locais de árvores (consolidadas no InstancedMesh original da BT) */
  treeSpots: ExtraTreeSpot[];
  /** Zonas de exclusão locais (ruas, calçadas, pátios e prédios) para árvores e grama da BT */
  exclusionZones: ExclusionZone[];
  dispose(): void;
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

export function lockStatic(obj: THREE.Object3D): void {
  obj.updateMatrix();
  obj.matrixAutoUpdate = false;
}

/**
 * Prisma triangular limpo de telhado 2 águas (6 vértices / 8 triângulos — zero deformação).
 */
export function createGableRoofGeometry(): THREE.BufferGeometry {
  const hw = 0.54;
  const hd = 0.54;
  const h = 0.42;
  const positions = new Float32Array([
    // Vertente esquerda
    -hw, 0, -hd, -hw, 0, hd, 0, h, hd,
    -hw, 0, -hd, 0, h, hd, 0, h, -hd,
    // Vertente direita
    hw, 0, hd, hw, 0, -hd, 0, h, -hd,
    hw, 0, hd, 0, h, -hd, 0, h, hd,
    // Empena frente (+Z)
    -hw, 0, hd, hw, 0, hd, 0, h, hd,
    // Empena fundo (-Z)
    hw, 0, -hd, -hw, 0, -hd, 0, h, -hd,
  ]);
  const uvs = new Float32Array([
    0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 0.5, 1,
    0, 0, 1, 0, 0.5, 1,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Constrói o pátio britado cercado da SBS (compartilhado entre MT e AT, sem duplicar lógica).
 */
export function buildUrbanSBSCompound(
  pbr: PBRLibrary,
  tier: SiteTier,
  disposables: Array<{ dispose(): void }>
): THREE.Group {
  const cfg = getActiveSiteConfig(tier);
  const bounds = cfg.compoundBounds;
  const yardGroup = new THREE.Group();
  yardGroup.name = `UrbanSBSCompound_${tier}`;

  const yardW = bounds.xMax - bounds.xMin;
  const yardD = bounds.zMax - bounds.zMin;
  const yardCx = (bounds.xMin + bounds.xMax) * 0.5;
  const yardCz = (bounds.zMin + bounds.zMax) * 0.5;

  const gravelGeo = new THREE.PlaneGeometry(yardW, yardD);
  disposables.push(gravelGeo);
  const gravelBed = new THREE.Mesh(gravelGeo, pbr.gravel);
  gravelBed.rotation.x = -Math.PI / 2;
  gravelBed.position.set(yardCx, 0.118, yardCz);
  gravelBed.receiveShadow = true;
  lockStatic(gravelBed);
  yardGroup.add(gravelBed);

  // Calçada/soleira ligando o portão da SBS à avenida frontal (acima da calçada 0.08, zero z-fighting)
  const gateMidX = (cfg.gateXMin + cfg.gateXMax) * 0.5;
  const apronLen = 14.5 - bounds.zMax;
  const apronGeo = new THREE.BoxGeometry(cfg.gateXMax - cfg.gateXMin + 0.8, 0.06, apronLen);
  disposables.push(apronGeo);
  const apron = new THREE.Mesh(apronGeo, pbr.concrete);
  apron.position.set(gateMidX, 0.066, bounds.zMax + apronLen * 0.5);
  apron.receiveShadow = true;
  lockStatic(apron);
  yardGroup.add(apron);

  // Mureta de concreto + alambrado perimetral
  const curbH = 0.3;
  const fenceH = 2.2;
  const addFenceEdge = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    const ang = Math.atan2(z2 - z1, x2 - x1);

    const curbGeo = new THREE.BoxGeometry(len, curbH, 0.2);
    disposables.push(curbGeo);
    const curb = new THREE.Mesh(curbGeo, pbr.concrete);
    curb.position.set(mx, curbH * 0.5, mz);
    curb.rotation.y = -ang;
    curb.castShadow = true;
    curb.receiveShadow = true;
    lockStatic(curb);
    yardGroup.add(curb);

    const meshGeo = new THREE.PlaneGeometry(len, fenceH);
    disposables.push(meshGeo);
    const panel = new THREE.Mesh(meshGeo, pbr.chainLink);
    panel.position.set(mx, curbH + fenceH * 0.5, mz);
    panel.rotation.y = -ang;
    lockStatic(panel);
    yardGroup.add(panel);

    const topRail = createStrut(
      new THREE.Vector3(x1, curbH + fenceH, z1),
      new THREE.Vector3(x2, curbH + fenceH, z2),
      0.02,
      pbr.galvanized,
      6
    );
    topRail.castShadow = false;
    disposables.push(topRail.geometry);
    lockStatic(topRail);
    yardGroup.add(topRail);
  };

  addFenceEdge(bounds.xMin, bounds.zMin, bounds.xMax, bounds.zMin);
  addFenceEdge(bounds.xMin, bounds.zMin, bounds.xMin, bounds.zMax);
  addFenceEdge(bounds.xMax, bounds.zMin, bounds.xMax, bounds.zMax);
  addFenceEdge(bounds.xMin, bounds.zMax, cfg.gateXMin, bounds.zMax);
  addFenceEdge(cfg.gateXMax, bounds.zMax, bounds.xMax, bounds.zMax);

  // Sombras AO pintadas sob o container e a torre
  const addAO = (x: number, z: number, w: number, d: number) => {
    const geo = new THREE.PlaneGeometry(w, d);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, pbr.contactAORect);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.126, z);
    m.renderOrder = 1;
    lockStatic(m);
    yardGroup.add(m);
  };
  addAO(-7.25, 0, 6.9, 4.7);
  addAO(0, 0, 8.2, 8.2);

  return yardGroup;
}

/**
 * Constrói uma torre repetidora remota leve (treliça + parabólica + balizador) no ponto (x, baseY, z).
 */
export function buildRemoteRepeaterTower(
  pbr: PBRLibrary,
  x: number,
  baseY: number,
  z: number,
  height: number,
  lookTarget: THREE.Vector3,
  disposables: Array<{ dispose(): void }>
): { group: THREE.Group; beacon: THREE.Mesh; dishPos: THREE.Vector3 } {
  const g = new THREE.Group();
  g.position.set(x, baseY, z);

  const tiers = 5;
  for (let s = 0; s < tiers; s++) {
    const t0 = s / tiers;
    const t1 = (s + 1) / tiers;
    const h0 = THREE.MathUtils.lerp(1.5, 0.48, t0);
    const h1 = THREE.MathUtils.lerp(1.5, 0.48, t1);
    const y0 = t0 * height;
    const y1 = t1 * height;
    const mat = s % 2 === 0 ? pbr.towerOrange : pbr.towerWhite;

    const c0 = [
      new THREE.Vector3(-h0, y0, -h0),
      new THREE.Vector3(h0, y0, -h0),
      new THREE.Vector3(h0, y0, h0),
      new THREE.Vector3(-h0, y0, h0),
    ];
    const c1 = [
      new THREE.Vector3(-h1, y1, -h1),
      new THREE.Vector3(h1, y1, -h1),
      new THREE.Vector3(h1, y1, h1),
      new THREE.Vector3(-h1, y1, h1),
    ];

    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      const leg = createStrut(c0[i], c1[i], 0.065, mat, 5);
      const brace = createStrut(c0[i], c1[next], 0.032, mat, 4);
      leg.castShadow = false;
      brace.castShadow = false;
      disposables.push(leg.geometry, brace.geometry);
      lockStatic(leg);
      lockStatic(brace);
      g.add(leg, brace);
    }
  }

  // Parabólica na torre remota voltada para a torre principal
  const dishY = height * 0.78;
  const dishGeo = new THREE.CylinderGeometry(0.65, 0.14, 0.28, 12);
  dishGeo.rotateX(Math.PI / 2);
  disposables.push(dishGeo);
  const dish = new THREE.Mesh(dishGeo, pbr.radomeWhite);
  dish.position.set(0, dishY, 0);
  dish.lookAt(lookTarget.clone().sub(new THREE.Vector3(x, baseY, z)));
  lockStatic(dish);
  g.add(dish);

  const beaconGeo = new THREE.SphereGeometry(0.18, 8, 8);
  const beaconMat = pbr.beaconRed.clone();
  disposables.push(beaconGeo, beaconMat);
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0, height + 0.35, 0);
  lockStatic(beacon);
  g.add(beacon);

  lockStatic(g);
  return {
    group: g,
    beacon,
    dishPos: new THREE.Vector3(x, baseY + dishY, z),
  };
}

/**
 * Adiciona postes de iluminação pública (InstancedMesh).
 * As árvores foram unificadas no InstancedMesh original da BT (`Vegetation.ts`).
 */
export function buildUrbanStreetProps(
  pbr: PBRLibrary,
  poleCoords: Array<[number, number, number]>, // [x, z, yaw]
  disposables: Array<{ dispose(): void }>
): THREE.Group {
  const propGroup = new THREE.Group();
  const dummy = new THREE.Object3D();

  // Postes de iluminação (cilindro 6 segs + braço luminária)
  const poleGeo = new THREE.CylinderGeometry(0.075, 0.11, 7.6, 6);
  const armGeo = new THREE.BoxGeometry(1.45, 0.08, 0.12);
  disposables.push(poleGeo, armGeo);

  const polesMesh = new THREE.InstancedMesh(poleGeo, pbr.galvanized, poleCoords.length);
  const armsMesh = new THREE.InstancedMesh(armGeo, pbr.galvanized, poleCoords.length);
  polesMesh.castShadow = false;
  armsMesh.castShadow = false;

  poleCoords.forEach(([px, pz, yaw], idx) => {
    dummy.position.set(px, 3.8, pz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    polesMesh.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(px + Math.cos(yaw) * 0.65, 7.45, pz - Math.sin(yaw) * 0.65);
    dummy.updateMatrix();
    armsMesh.setMatrixAt(idx, dummy.matrix);
  });
  polesMesh.computeBoundingSphere();
  armsMesh.computeBoundingSphere();
  lockStatic(polesMesh);
  lockStatic(armsMesh);
  propGroup.add(polesMesh, armsMesh);

  return propGroup;
}

export interface CondoWallRect {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  /** Lado onde fica o portão de entrada do condomínio */
  gateSide: 'N' | 'S' | 'E' | 'W';
  /** Altura do muro (padrão 2.1m para casas, 2.4m para condomínios de prédios) */
  height?: number;
  /** Inclui uma pequena guarita ao lado do portão */
  withGatehouse?: boolean;
}

/**
 * Constrói muros perimetrais de condomínio + pilares de entrada + guaritas compactas
 * em apenas 2 InstancedMesh (pbr.crStucco + pbr.concreteDark), 100% leve e sem criar texturas novas.
 */
export function buildCondominiumWalls(
  pbr: PBRLibrary,
  rects: CondoWallRect[],
  disposables: Array<{ dispose(): void }>
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'CondominiumWalls';
  if (rects.length === 0) return g;

  interface BoxSpec {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
  }

  const stuccoBoxes: BoxSpec[] = [];
  const trimBoxes: BoxSpec[] = [];

  const wallT = 0.28;
  const gateW = 6.2;

  for (const r of rects) {
    const h = r.height ?? 2.1;
    const cx = (r.xMin + r.xMax) * 0.5;
    const cz = (r.zMin + r.zMax) * 0.5;
    const spanX = r.xMax - r.xMin;
    const spanZ = r.zMax - r.zMin;
    if (spanX < 10 || spanZ < 10) continue;

    const addSegX = (x1: number, x2: number, z: number) => {
      const len = x2 - x1;
      if (len <= 0.4) return;
      const mx = (x1 + x2) * 0.5;
      stuccoBoxes.push({ x: mx, y: h * 0.5 + 0.08, z, w: len, h, d: wallT });
      trimBoxes.push({ x: mx, y: h + 0.14, z, w: len + 0.04, h: 0.12, d: wallT + 0.08 });
    };

    const addSegZ = (z1: number, z2: number, x: number) => {
      const len = z2 - z1;
      if (len <= 0.4) return;
      const mz = (z1 + z2) * 0.5;
      stuccoBoxes.push({ x, y: h * 0.5 + 0.08, z: mz, w: wallT, h, d: len });
      trimBoxes.push({ x, y: h + 0.14, z: mz, w: wallT + 0.08, h: 0.12, d: len + 0.04 });
    };

    const addPillar = (x: number, z: number) => {
      const ph = h + 0.42;
      trimBoxes.push({ x, y: ph * 0.5 + 0.08, z, w: 0.52, h: ph, d: 0.52 });
    };

    // Parede Norte (zMin)
    if (r.gateSide === 'N') {
      addSegX(r.xMin, cx - gateW * 0.5, r.zMin);
      addSegX(cx + gateW * 0.5, r.xMax, r.zMin);
      addPillar(cx - gateW * 0.5, r.zMin);
      addPillar(cx + gateW * 0.5, r.zMin);
      if (r.withGatehouse) {
        stuccoBoxes.push({ x: cx - gateW * 0.5 - 1.5, y: 1.58, z: r.zMin + 1.2, w: 2.6, h: 3.0, d: 2.2 });
        trimBoxes.push({ x: cx - gateW * 0.5 - 1.5, y: 3.16, z: r.zMin + 1.2, w: 3.0, h: 0.2, d: 2.6 });
      }
    } else {
      addSegX(r.xMin, r.xMax, r.zMin);
    }

    // Parede Sul (zMax)
    if (r.gateSide === 'S') {
      addSegX(r.xMin, cx - gateW * 0.5, r.zMax);
      addSegX(cx + gateW * 0.5, r.xMax, r.zMax);
      addPillar(cx - gateW * 0.5, r.zMax);
      addPillar(cx + gateW * 0.5, r.zMax);
      if (r.withGatehouse) {
        stuccoBoxes.push({ x: cx - gateW * 0.5 - 1.5, y: 1.58, z: r.zMax - 1.2, w: 2.6, h: 3.0, d: 2.2 });
        trimBoxes.push({ x: cx - gateW * 0.5 - 1.5, y: 3.16, z: r.zMax - 1.2, w: 3.0, h: 0.2, d: 2.6 });
      }
    } else {
      addSegX(r.xMin, r.xMax, r.zMax);
    }

    // Parede Oeste (xMin)
    if (r.gateSide === 'W') {
      addSegZ(r.zMin, cz - gateW * 0.5, r.xMin);
      addSegZ(cz + gateW * 0.5, r.zMax, r.xMin);
      addPillar(r.xMin, cz - gateW * 0.5);
      addPillar(r.xMin, cz + gateW * 0.5);
    } else {
      addSegZ(r.zMin, r.zMax, r.xMin);
    }

    // Parede Leste (xMax)
    if (r.gateSide === 'E') {
      addSegZ(r.zMin, cz - gateW * 0.5, r.xMax);
      addSegZ(cz + gateW * 0.5, r.zMax, r.xMax);
      addPillar(r.xMax, cz - gateW * 0.5);
      addPillar(r.xMax, cz + gateW * 0.5);
    } else {
      addSegZ(r.zMin, r.zMax, r.xMax);
    }

    // Pilares de canto
    addPillar(r.xMin, r.zMin);
    addPillar(r.xMax, r.zMin);
    addPillar(r.xMin, r.zMax);
    addPillar(r.xMax, r.zMax);
  }

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  disposables.push(unitBox);
  const dummy = new THREE.Object3D();

  if (stuccoBoxes.length > 0) {
    const wallMesh = new THREE.InstancedMesh(unitBox, pbr.crStucco, stuccoBoxes.length);
    wallMesh.castShadow = false;
    wallMesh.receiveShadow = true;
    stuccoBoxes.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      wallMesh.setMatrixAt(i, dummy.matrix);
    });
    wallMesh.computeBoundingSphere();
    lockStatic(wallMesh);
    g.add(wallMesh);
  }

  if (trimBoxes.length > 0) {
    const trimMesh = new THREE.InstancedMesh(unitBox, pbr.concreteDark, trimBoxes.length);
    trimMesh.castShadow = false;
    trimMesh.receiveShadow = true;
    trimBoxes.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      trimMesh.setMatrixAt(i, dummy.matrix);
    });
    trimMesh.computeBoundingSphere();
    lockStatic(trimMesh);
    g.add(trimMesh);
  }

  return g;
}

/**
 * AMBIENTE MT — BAIRRO METROPOLITANO MENOS DENSO (VILA) + CR
 * Referência: `refs/conceito-mt-bairro.jpg`.
 * - Ruas asfaltadas de 2 faixas, faixas de pedestre, calçadas e postes (InstancedMesh)
 * - Casas térreas, sobrados simples, comércio de esquina e muros com texturas PBR limpas
 * - Poucos prédios baixos/médios no horizonte distante + 1 torre repetidora em colina ao fundo
 */
export function buildUrbanSuburbMT(
  pbr: PBRLibrary,
  includeRemoteTowers = true
): UrbanEnvironmentResult {
  const root = new THREE.Group();
  root.name = 'EnvironmentUrbanSuburbMT';
  const disposables: Array<{ dispose(): void }> = [];
  const rng = createRng(4102);

  // 1. Solo urbano nivelado (plano único + colina suave distante no fundo esquerdo para a torre remota)
  const groundGeo = new THREE.PlaneGeometry(380, 380, 32, 32);
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  const gColors = new Float32Array(gPos.count * 3);
  const colUrbanGrass = new THREE.Color(0x5d733d);
  const colHill = new THREE.Color(0x687b44);
  const colSoil = new THREE.Color(0x7c7668);
  const tmpCol = new THREE.Color();

  const remoteHillCenter = new THREE.Vector2(-88, -68);
  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i);
    const z = gPos.getZ(i);
    const dist = Math.hypot(x, z);
    const hDist = Math.hypot(x - remoteHillCenter.x, z - remoteHillCenter.y);
    const remoteHill = includeRemoteTowers
      ? Math.pow(Math.max(0, 1 - hDist / 44), 1.8) * 11.5
      : 0;
    const farHills = includeRemoteTowers
      ? THREE.MathUtils.smoothstep(dist, 105, 185) *
        (4.5 + Math.sin(x * 0.03) * Math.cos(z * 0.025) * 4.0)
      : 0;
    gPos.setY(i, remoteHill + farHills);

    tmpCol.copy(colUrbanGrass);
    if (dist < 62) tmpCol.lerp(colSoil, 0.25);
    if (hDist < 42) tmpCol.lerp(colHill, 0.5);
    gColors[i * 3] = tmpCol.r;
    gColors[i * 3 + 1] = tmpCol.g;
    gColors[i * 3 + 2] = tmpCol.b;
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(gColors, 3));
  groundGeo.computeVertexNormals();
  disposables.push(groundGeo);
  const groundMesh = new THREE.Mesh(groundGeo, pbr.terrain);
  groundMesh.receiveShadow = true;
  lockStatic(groundMesh);
  root.add(groundMesh);

  // 2. Malha Viária Urbana de 2 Faixas + Calçadas + Faixas de Pedestre
  const addRoad = (cx: number, cz: number, w: number, len: number, alongX: boolean) => {
    const rGeo = new THREE.PlaneGeometry(w, len);
    const uvAttr = rGeo.attributes.uv;
    const vReps = len / 12.0;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setY(i, uvAttr.getY(i) * vReps);
    }
    disposables.push(rGeo);
    const m = new THREE.Mesh(rGeo, pbr.urbanAsphalt);
    m.rotation.x = -Math.PI / 2;
    if (alongX) m.rotation.z = Math.PI / 2;
    m.position.set(cx, alongX ? 0.055 : 0.045, cz);
    m.receiveShadow = true;
    lockStatic(m);
    root.add(m);
  };

  // Avenida frontal (+Z = 19.5), rua traseira (-Z = -19.5) e ruas transversais
  // No chunk unificado (!includeRemoteTowers), todas as ruas fecham limpas na Perimetral Oeste (local x = -114), Centro (local x = +139), Norte (z = -107) e Sul (z = +62)
  const ewLen = includeRemoteTowers ? 340 : 254;
  const ewCenterX = includeRemoteTowers ? 0 : 12.5;
  const nsLen = includeRemoteTowers ? 300 : 176;
  const nsCenterZ = includeRemoteTowers ? 0 : -22.5;
  const nsOuterLen = includeRemoteTowers ? 260 : 176;
  addRoad(ewCenterX, 19.5, 9.4, ewLen, true);
  addRoad(ewCenterX, -19.5, 8.2, ewLen, true);
  addRoad(ewCenterX, 62.0, 8.0, includeRemoteTowers ? 320 : 254, true);
  addRoad(-20.5, nsCenterZ, 8.6, nsLen, false);
  addRoad(38.5, nsCenterZ, 8.6, nsLen, false);
  addRoad(-68.0, nsCenterZ, 7.6, nsOuterLen, false);
  addRoad(86.0, nsCenterZ, 7.6, nsOuterLen, false);

  // Calçadas de concreto nas quadras centrais (topo em y = 0.08: acima do asfalto 0.055 e abaixo dos pátios 0.118)
  const addSidewalk = (cx: number, cz: number, w: number, d: number) => {
    const sGeo = new THREE.BoxGeometry(w, 0.08, d);
    disposables.push(sGeo);
    const sMesh = new THREE.Mesh(sGeo, pbr.urbanSidewalk);
    sMesh.position.set(cx, 0.04, cz);
    sMesh.receiveShadow = true;
    lockStatic(sMesh);
    root.add(sMesh);
  };
  // Quadra central (SBS + Força) e todas as quadras residenciais (zero casa sobre grama solta)
  addSidewalk(9.0, 0.0, 50.0, 30.0);
  addSidewalk(-44.0, 0.0, 38.5, 30.0);
  addSidewalk(62.2, 0.0, 39.0, 30.0);
  addSidewalk(9.0, 40.8, 50.0, 33.0);
  addSidewalk(-44.0, 40.8, 38.5, 33.0);
  addSidewalk(62.2, 40.8, 39.0, 33.0);
  // Quadras norte (-Z: entre z = -64 e z = -19.5)
  addSidewalk(9.0, -41.5, 50.0, 35.0);
  addSidewalk(-44.0, -41.5, 38.5, 35.0);
  addSidewalk(62.2, -41.5, 39.0, 35.0);
  // Quadras periféricas oeste (x < -71.8) e leste (x > 89.8)
  addSidewalk(-91.5, 0.0, 37.0, 30.0);
  addSidewalk(-91.5, 40.8, 37.0, 33.0);
  addSidewalk(-91.5, -41.5, 37.0, 35.0);
  addSidewalk(109.5, 0.0, 37.0, 30.0);
  addSidewalk(109.5, 40.8, 37.0, 33.0);
  addSidewalk(109.5, -41.5, 37.0, 35.0);

  // Faixas de pedestre nos cruzamentos principais (sempre atravessando 100% da largura da via!)
  const addCrosswalk = (x: number, z: number, roadWidth: number, stripeLen: number, acrossZ: boolean) => {
    const geo = new THREE.PlaneGeometry(roadWidth, stripeLen);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, pbr.urbanCrosswalk);
    m.rotation.x = -Math.PI / 2;
    if (acrossZ) m.rotation.z = Math.PI / 2;
    m.position.set(x, 0.068, z);
    m.renderOrder = 2;
    lockStatic(m);
    root.add(m);
  };
  // Faixas atravessando a rua frontal (alongX -> acrossZ = true)
  addCrosswalk(-14.0, 19.5, 8.6, 2.8, true);
  addCrosswalk(-27.0, 19.5, 8.6, 2.8, true);
  addCrosswalk(31.8, 19.5, 8.6, 2.8, true);
  // Faixas atravessando as transversais (alongZ -> acrossZ = false)
  addCrosswalk(-20.5, 12.8, 7.8, 2.8, false);
  addCrosswalk(38.5, 12.8, 7.8, 2.8, false);

  // 3. Pátio SBS MT Cercado
  root.add(buildUrbanSBSCompound(pbr, 'MT', disposables));

  // 4. Comércio de Esquina (referência visual do bairro à esquerda do cruzamento)
  const shopGeo = new THREE.BoxGeometry(9.6, 4.1, 7.6);
  disposables.push(shopGeo);
  const shopMats: THREE.Material[] = [
    pbr.shopCornerFacade,
    pbr.crStucco,
    pbr.roofFiberCement,
    pbr.crStucco,
    pbr.shopCornerFacade,
    pbr.crStucco,
  ];
  const cornerShop = new THREE.Mesh(shopGeo, shopMats);
  cornerShop.position.set(-30.5, 2.15, 9.8);
  cornerShop.castShadow = true;
  cornerShop.receiveShadow = true;
  lockStatic(cornerShop);
  root.add(cornerShop);

  // 5. Casas Térreas e Sobrados Organizados em Quadras (alinhadas às ruas, ZERO invasão de via ou sobreposição)
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const gableGeo = createGableRoofGeometry();
  disposables.push(unitBoxGeo, gableGeo);

  interface Box2D {
    xMin: number;
    xMax: number;
    zMin: number;
    zMax: number;
  }

  const houseFootprintBox = (x: number, z: number, w: number, d: number, rotY: number): Box2D => {
    const swapped = Math.abs(Math.sin(rotY)) > 0.5;
    const effW = (swapped ? d : w) * 1.12; // inclui beiral completo do telhado 2 águas
    const effD = (swapped ? w : d) * 1.12;
    return {
      xMin: x - effW * 0.5,
      xMax: x + effW * 0.5,
      zMin: z - effD * 0.5,
      zMax: z + effD * 0.5,
    };
  };

  const boxesOverlap = (a: Box2D, b: Box2D, pad = 0): boolean =>
    a.xMin - pad < b.xMax &&
    a.xMax + pad > b.xMin &&
    a.zMin - pad < b.zMax &&
    a.zMax + pad > b.zMin;

  // Caixas exatas de todas as ruas, comércio de esquina e quadra central (SBS + CBMT)
  const roadBoxes: Box2D[] = [
    { xMin: -175, xMax: 175, zMin: 14.8, zMax: 24.2 },   // Rua frontal z = 19.5 (w = 9.4)
    { xMin: -175, xMax: 175, zMin: -23.6, zMax: -15.4 }, // Rua traseira z = -19.5 (w = 8.2)
    { xMin: -165, xMax: 165, zMin: 58.0, zMax: 66.0 },   // Rua sul z = 62.0 (w = 8.0)
    { xMin: -24.8, xMax: -16.2, zMin: -155, zMax: 155 }, // Transversal oeste x = -20.5 (w = 8.6)
    { xMin: 34.2, xMax: 42.8, zMin: -155, zMax: 155 },   // Transversal leste x = 38.5 (w = 8.6)
    { xMin: -71.8, xMax: -64.2, zMin: -135, zMax: 135 }, // Periférica oeste x = -68.0 (w = 7.6)
    { xMin: 82.2, xMax: 89.8, zMin: -135, zMax: 135 },   // Periférica leste x = 86.0 (w = 7.6)
  ];
  const cornerShopBox: Box2D = { xMin: -35.6, xMax: -25.4, zMin: 5.8, zMax: 13.8 };
  const centralLotBox: Box2D = { xMin: -16.2, xMax: 34.2, zMin: -15.4, zMax: 14.8 };

  interface HouseEntry {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY: number;
    style: 0 | 1 | 2;
    clayRoof: boolean;
  }

  const houses: HouseEntry[] = [];
  const houseBoxes: Box2D[] = [];

  // Fileiras residenciais organizadas por quadra, sempre de frente para a rua mais próxima
  const residentialRows: Array<{ xs: number[]; z: number; rotY: number }> = [
    // Quadra Oeste-Centro (x: -64.2 .. -24.8, z: -15.4 .. 14.8)
    { xs: [-58.5, -47.5, -36.5], z: -8.6, rotY: Math.PI },
    { xs: [-58.5, -47.5], z: 8.0, rotY: 0 },
    // Quadra Leste-Centro (x: 42.8 .. 82.2, z: -15.4 .. 14.8)
    { xs: [49.5, 61.0, 72.5], z: -8.6, rotY: Math.PI },
    { xs: [49.5, 61.0, 72.5], z: 8.0, rotY: 0 },
    // Quadra Oeste-Sul (x: -64.2 .. -24.8, z: 24.2 .. 58.0)
    { xs: [-58.5, -47.5, -36.5], z: 31.2, rotY: Math.PI },
    { xs: [-58.5, -47.5, -36.5], z: 41.4, rotY: Math.PI },
    { xs: [-58.5, -47.5, -36.5], z: 51.2, rotY: 0 },
    // Quadra Centro-Sul (x: -16.2 .. 34.2, z: 24.2 .. 58.0) — recuo central livre para a câmera hero
    { xs: [-9.8, 1.5, 25.5], z: 31.2, rotY: Math.PI },
    { xs: [-9.8, 2.0, 14.0, 26.0], z: 41.4, rotY: 0 },
    { xs: [-9.8, 2.0, 14.0, 26.0], z: 51.2, rotY: 0 },
    // Quadra Leste-Sul (x: 42.8 .. 82.2, z: 24.2 .. 58.0)
    { xs: [49.5, 61.0, 72.5], z: 31.2, rotY: Math.PI },
    { xs: [49.5, 61.0, 72.5], z: 41.4, rotY: Math.PI },
    { xs: [49.5, 61.0, 72.5], z: 51.2, rotY: 0 },
    // Quadras ao Fundo Norte (-Z: -58 .. -23.6)
    { xs: [-58.5, -47.5, -36.5], z: -30.8, rotY: 0 },
    { xs: [-58.5, -47.5, -36.5], z: -41.4, rotY: 0 },
    { xs: [-58.5, -47.5, -36.5], z: -51.8, rotY: Math.PI },
    { xs: [-9.8, 2.0, 14.0, 26.0], z: -30.8, rotY: 0 },
    { xs: [-9.8, 2.0, 14.0, 26.0], z: -41.4, rotY: 0 },
    { xs: [-9.8, 2.0, 14.0, 26.0], z: -51.8, rotY: Math.PI },
    { xs: [49.5, 61.0, 72.5], z: -30.8, rotY: 0 },
    { xs: [49.5, 61.0, 72.5], z: -41.4, rotY: 0 },
    { xs: [49.5, 61.0, 72.5], z: -51.8, rotY: Math.PI },
    // Expansão periférica Oeste (x < -71.8) — dividida por quadra, sem nunca cruzar as vias!
    { xs: [-102.0, -90.5, -79.0], z: -42.0, rotY: 0 },
    { xs: [-102.0, -90.5, -79.0], z: -30.8, rotY: 0 },
    { xs: [-102.0, -90.5, -79.0], z: -8.6, rotY: Math.PI },
    { xs: [-102.0, -90.5, -79.0], z: 8.0, rotY: 0 },
    { xs: [-102.0, -90.5, -79.0], z: 31.2, rotY: Math.PI },
    { xs: [-102.0, -90.5, -79.0], z: 42.0, rotY: 0 },
    // Expansão periférica Leste (x > 89.8) — dividida por quadra, sem nunca cruzar as vias!
    { xs: [97.0, 108.5, 120.0], z: -42.0, rotY: 0 },
    { xs: [97.0, 108.5, 120.0], z: -30.8, rotY: 0 },
    { xs: [97.0, 108.5, 120.0], z: -8.6, rotY: Math.PI },
    { xs: [97.0, 108.5, 120.0], z: 8.0, rotY: 0 },
    { xs: [97.0, 108.5, 120.0], z: 31.2, rotY: Math.PI },
    { xs: [97.0, 108.5, 120.0], z: 42.0, rotY: 0 },
  ];

  for (const row of residentialRows) {
    for (const baseX of row.xs) {
      const x = baseX + (rng() - 0.5) * 0.65;
      const z = row.z + (rng() - 0.5) * 0.55;
      const w = 6.2 + rng() * 1.6;
      const d = 5.6 + rng() * 1.3;
      const isSobrado = rng() < 0.28;
      const h = isSobrado ? 5.5 + rng() * 1.0 : 3.2 + rng() * 0.65;
      const box = houseFootprintBox(x, z, w, d, row.rotY);

      if (boxesOverlap(box, cornerShopBox, 1.4)) continue;
      if (boxesOverlap(box, centralLotBox, 1.2)) continue;
      if (roadBoxes.some((rb) => boxesOverlap(box, rb, 2.2))) continue;
      if (houseBoxes.some((hb) => boxesOverlap(box, hb, 2.0))) continue;

      houses.push({
        x,
        z,
        w,
        h,
        d,
        rotY: row.rotY,
        style: Math.floor(rng() * 3) as 0 | 1 | 2,
        clayRoof: rng() < 0.68,
      });
      houseBoxes.push(box);
    }
  }

  const facadeMats = [pbr.houseFacadeA, pbr.houseFacadeB, pbr.houseFacadeC];
  const dummy = new THREE.Object3D();

  ([0, 1, 2] as const).forEach((st) => {
    const groupHouses = houses.filter((h) => h.style === st);
    if (groupHouses.length === 0) return;
    const mesh = new THREE.InstancedMesh(unitBoxGeo, facadeMats[st], groupHouses.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    groupHouses.forEach((h, idx) => {
      dummy.position.set(h.x, h.h * 0.5 + 0.08, h.z);
      dummy.rotation.set(0, h.rotY, 0);
      dummy.scale.set(h.w, h.h, h.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.computeBoundingSphere();
    lockStatic(mesh);
    root.add(mesh);
  });

  // Telhados 2 águas instanciados (telha cerâmica vs fibrocimento)
  [true, false].forEach((isClay) => {
    const subset = houses.filter((h) => h.clayRoof === isClay);
    if (subset.length === 0) return;
    const roofMesh = new THREE.InstancedMesh(
      gableGeo,
      isClay ? pbr.roofClayTile : pbr.roofFiberCement,
      subset.length
    );
    roofMesh.castShadow = false;
    roofMesh.receiveShadow = true;
    subset.forEach((h, idx) => {
      dummy.position.set(h.x, h.h + 0.08, h.z);
      dummy.rotation.set(0, h.rotY, 0);
      dummy.scale.set(h.w * 1.04, 2.2 + (h.w - 6.4) * 0.25, h.d * 1.04);
      dummy.updateMatrix();
      roofMesh.setMatrixAt(idx, dummy.matrix);
    });
    roofMesh.computeBoundingSphere();
    lockStatic(roofMesh);
    root.add(roofMesh);
  });

  // 6. Poucos prédios baixos/médios no horizonte distante (apenas no modo isolado; no chunk unificado o CityConnectorInfill popula sem invadir ruas)
  const distantTowers: Array<[number, number, number, number, number]> = includeRemoteTowers
    ? [
        [-115, -95, 11, 22, 10],
        [-98, -110, 10, 18, 10],
        [-46, -118, 13, 24, 11],
        [-26, -125, 11, 19, 10],
        [12, -128, 12, 26, 11],
        [34, -122, 11, 21, 10],
        [68, -115, 14, 28, 12],
        [94, -108, 11, 20, 10],
        [118, -92, 13, 24, 11],
        [130, -54, 12, 19, 11],
        [-124, -46, 11, 18, 10],
        [-118, 42, 12, 20, 10],
      ]
    : [];
  if (distantTowers.length > 0) {
    const distMesh = new THREE.InstancedMesh(unitBoxGeo, pbr.skylineFacadeA, distantTowers.length);
    distMesh.castShadow = false;
    distMesh.receiveShadow = true;
    distantTowers.forEach(([x, z, w, h, d], idx) => {
      dummy.position.set(x, h * 0.5 + 1.0, z);
      dummy.rotation.set(0, (idx % 2) * (Math.PI / 2), 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      distMesh.setMatrixAt(idx, dummy.matrix);
    });
    distMesh.computeBoundingSphere();
    lockStatic(distMesh);
    root.add(distMesh);
  }

  // 7. Postes de iluminação + lista de zonas de exclusão e árvores da BT para o bairro MT
  const exclusionZones: ExclusionZone[] = [
    // Ruas asfaltadas (com folga lateral)
    { xMin: -175, xMax: 175, zMin: 14.0, zMax: 25.0 },
    { xMin: -175, xMax: 175, zMin: -24.4, zMax: -14.6 },
    { xMin: -165, xMax: 165, zMin: 57.2, zMax: 66.8 },
    { xMin: -25.6, xMax: -15.4, zMin: -155, zMax: 155 },
    { xMin: 33.4, xMax: 43.6, zMin: -155, zMax: 155 },
    { xMin: -72.6, xMax: -63.4, zMin: -135, zMax: 135 },
    { xMin: 81.4, xMax: 90.6, zMin: -135, zMax: 135 },
    // Calçadas das quadras urbanas (nenhuma árvore ou grama sobre calçada)
    { xMin: -16.5, xMax: 34.5, zMin: -15.5, zMax: 15.5 },
    { xMin: -63.8, xMax: -24.2, zMin: -15.5, zMax: 15.5 },
    { xMin: 42.2, xMax: 82.2, zMin: -15.5, zMax: 15.5 },
    { xMin: -16.5, xMax: 34.5, zMin: 24.0, zMax: 57.6 },
    { xMin: -63.8, xMax: -24.2, zMin: 24.0, zMax: 57.6 },
    { xMin: 42.2, xMax: 82.2, zMin: 24.0, zMax: 57.6 },
    // Pátio SBS MT, lote CBMT e acesso pavimentado
    { xMin: -13.4, xMax: 6.0, zMin: -7.4, zMax: 15.0 },
    { xMin: CR_BOUNDS.xMin - 0.8, xMax: CR_BOUNDS.xMax + 0.8, zMin: CR_BOUNDS.zMin - 0.8, zMax: CR_BOUNDS.zMax + 0.8 },
    { xMin: CR_DRIVEWAY_BOUNDS.xMin - 0.6, xMax: CR_DRIVEWAY_BOUNDS.xMax + 0.6, zMin: CR_DRIVEWAY_BOUNDS.zMin, zMax: 15.5 },
    // Comércio de esquina
    { xMin: -36.5, xMax: -24.5, zMin: 4.5, zMax: 14.5 },
  ];

  // Inclui cada casa e torre distante nas zonas de exclusão
  for (const h of houses) {
    exclusionZones.push({
      xMin: h.x - h.w * 0.58 - 1.2,
      xMax: h.x + h.w * 0.58 + 1.2,
      zMin: h.z - h.d * 0.58 - 1.2,
      zMax: h.z + h.d * 0.58 + 1.2,
    });
  }
  for (const [dx, dz, dw, , dd] of distantTowers) {
    exclusionZones.push({
      xMin: dx - dw * 0.6 - 1.5,
      xMax: dx + dw * 0.6 + 1.5,
      zMin: dz - dd * 0.6 - 1.5,
      zMax: dz + dd * 0.6 + 1.5,
    });
  }

  const poleCoords: Array<[number, number, number]> = [];
  for (let x = -96; x <= 104; x += 22) {
    if (x > -24 && x < -17) continue;
    if (x > 34 && x < 42) continue;
    poleCoords.push([x, 14.3, -Math.PI / 2]);
    poleCoords.push([x + 11, 24.7, Math.PI / 2]);
  }
  root.add(buildUrbanStreetProps(pbr, poleCoords, disposables));

  // Condomínios fechados de casas nas quadras residenciais da MT (muros + portarias)
  const mtCondos: CondoWallRect[] = [
    { xMin: -63.0, xMax: -25.4, zMin: 25.0, zMax: 56.8, gateSide: 'N', height: 2.0, withGatehouse: true },
    { xMin: 43.4, xMax: 81.4, zMin: 25.0, zMax: 56.8, gateSide: 'N', height: 2.0, withGatehouse: true },
    { xMin: -15.4, xMax: 33.4, zMin: -58.2, zMax: -24.6, gateSide: 'S', height: 2.0, withGatehouse: true },
    { xMin: -63.0, xMax: -25.4, zMin: -58.2, zMax: -24.6, gateSide: 'S', height: 2.0 },
    { xMin: 43.4, xMax: 81.4, zMin: -58.2, zMax: -24.6, gateSide: 'S', height: 2.0 },
  ];
  root.add(buildCondominiumWalls(pbr, mtCondos, disposables));

  // Posições orgânicas de árvores originais da BT em áreas verdes livres (fora de asfalto/calçadas/prédios)
  const candidateTrees: Array<[number, number, number]> = [
    [-77.0, -8.0, 1.05],
    [-82.0, 6.0, 1.12],
    [-76.0, 32.0, 1.0],
    [-86.0, 48.0, 1.15],
    [-78.0, -34.0, 1.1],
    [-92.0, -44.0, 1.2],
    [-74.0, -56.0, 1.08],
    [-54.0, -64.0, 1.15],
    [-34.0, -62.0, 1.05],
    [-6.0, -65.0, 1.1],
    [18.0, -64.0, 1.12],
    [48.0, -66.0, 1.08],
    [74.0, -64.0, 1.15],
    [95.0, -48.0, 1.1],
    [98.0, -28.0, 1.04],
    [96.0, -4.0, 1.12],
    [95.0, 28.0, 1.06],
    [98.0, 46.0, 1.14],
    [72.0, 72.0, 1.05],
    [46.0, 72.0, 1.1],
    [-34.0, 72.0, 1.08],
    [-56.0, 72.0, 1.12],
    [-12.0, -32.0, 0.96],
    [24.0, -34.0, 1.0],
    [52.0, -30.0, 0.98],
    [-42.0, -30.0, 1.02],
  ];

  const treeSpots: ExtraTreeSpot[] = [];
  for (const [tx, tz, sc] of candidateTrees) {
    if (isPointInExclusionZones(tx, tz, exclusionZones, 1.4)) continue;
    const hDist = Math.hypot(tx - remoteHillCenter.x, tz - remoteHillCenter.y);
    const hillY = includeRemoteTowers
      ? Math.pow(Math.max(0, 1 - hDist / 44), 1.8) * 11.5
      : 0;
    treeSpots.push({ x: tx, y: hillY, z: tz, scale: sc });
  }

  // 8. Torre Repetidora Remota opcional (omitida no chunk triangular unificado onde BT/MT/AT se ligam diretamente)
  const remoteBeacons: THREE.Mesh[] = [];
  const remoteDishTargets: THREE.Vector3[] = [];
  if (includeRemoteTowers) {
    const remote = buildRemoteRepeaterTower(
      pbr,
      remoteHillCenter.x,
      11.2,
      remoteHillCenter.y,
      24.0,
      new THREE.Vector3(0, 28.65, 0),
      disposables
    );
    root.add(remote.group);
    remoteBeacons.push(remote.beacon);
    remoteDishTargets.push(remote.dishPos);
  }

  return {
    group: root,
    remoteBeacons,
    remoteDishTargets,
    treeSpots,
    exclusionZones,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
