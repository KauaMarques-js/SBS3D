import * as THREE from 'three';
import { PBRLibrary } from '../materials/pbrLibrary';
import { CR_BOUNDS, CR_DRIVEWAY_BOUNDS } from './ComandoRegional';
import {
  CondoWallRect,
  UrbanEnvironmentResult,
  buildCondominiumWalls,
  buildRemoteRepeaterTower,
  buildUrbanSBSCompound,
  buildUrbanStreetProps,
  createGableRoofGeometry,
  lockStatic,
} from './UrbanSuburbMT';
import { ExclusionZone, ExtraTreeSpot, isPointInExclusionZones } from './Vegetation';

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
 * AMBIENTE AT — CENTRO METROPOLITANO DENSO (CIDADE) + CR 2 PAVIMENTOS
 * Referência: `refs/conceito-at-centro.jpg`.
 * - Avenidas largas de múltiplas faixas, cruzamentos com faixas de pedestre, calçadas e postes
 * - Entorno misto de quadras urbanas + skyline denso de ~96 edifícios médios e altos (InstancedMesh)
 * - 2 torres repetidoras em topos de prédios (rooftop) em lados opostos, alinhadas às 2 parabólicas (05)
 */
export function buildUrbanDenseAT(
  pbr: PBRLibrary,
  includeRemoteTowers = true
): UrbanEnvironmentResult {
  const root = new THREE.Group();
  root.name = 'EnvironmentUrbanDenseAT';
  const disposables: Array<{ dispose(): void }> = [];
  const rng = createRng(9207);

  // 1. Base urbana nivelada reaproveitando exatamente a mesma textura de grama da BT (pbr.terrain)
  const groundGeo = new THREE.PlaneGeometry(400, 400, 16, 16);
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  const gCols = new Float32Array(gPos.count * 3);
  const colGrass = new THREE.Color(0x5e723d);
  const colUrbanSoil = new THREE.Color(0x747666);
  const tmpG = new THREE.Color();
  for (let i = 0; i < gPos.count; i++) {
    const gx = gPos.getX(i);
    const gz = gPos.getZ(i);
    const d = Math.hypot(gx, gz);
    tmpG.copy(colGrass).lerp(colUrbanSoil, d < 80 ? 0.28 : 0.1);
    gCols[i * 3] = tmpG.r;
    gCols[i * 3 + 1] = tmpG.g;
    gCols[i * 3 + 2] = tmpG.b;
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(gCols, 3));
  disposables.push(groundGeo);
  const ground = new THREE.Mesh(groundGeo, pbr.terrain);
  ground.receiveShadow = true;
  lockStatic(ground);
  root.add(ground);

  // 2. Malha Viária Metropolitana Intensa (avenida larga frontal + cruzamentos + malha arterial)
  const addAvenue = (cx: number, cz: number, w: number, len: number, alongX: boolean) => {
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

  // Avenida frontal larga (12.0m = 4 faixas movimentadas) + avenidas paralelas e transversais
  // No chunk unificado (!includeRemoteTowers), todas as avenidas fecham limpas no Centro (local x = -139), Perimetral Leste (local x = +134), Norte (z = -107) e Sul (z = +62)
  const ewLen = includeRemoteTowers ? 380 : 274;
  const ewCenterX = includeRemoteTowers ? 0 : -2.5;
  const nsLen = includeRemoteTowers ? 340 : 176;
  const nsCenterZ = includeRemoteTowers ? 0 : -22.5;
  const nsOuterLen = includeRemoteTowers ? 320 : 176;
  addAvenue(ewCenterX, 19.8, 12.0, ewLen, true);
  addAvenue(ewCenterX, -19.5, 10.0, ewLen, true);
  addAvenue(ewCenterX, 62.0, 9.6, includeRemoteTowers ? 360 : 274, true);
  addAvenue(ewCenterX, -64.0, 9.6, includeRemoteTowers ? 360 : 274, true);
  addAvenue(-21.0, nsCenterZ, 10.4, nsLen, false);
  addAvenue(38.8, nsCenterZ, 10.4, nsLen, false);
  addAvenue(-72.0, nsCenterZ, 9.2, nsOuterLen, false);
  addAvenue(88.0, nsCenterZ, 9.2, nsOuterLen, false);

  // Calçadas de concreto nas quadras urbanas (topo em y = 0.08: acima do asfalto 0.055 e abaixo dos pátios 0.118)
  const addSidewalk = (cx: number, cz: number, w: number, d: number) => {
    const sGeo = new THREE.BoxGeometry(w, 0.08, d);
    disposables.push(sGeo);
    const m = new THREE.Mesh(sGeo, pbr.urbanSidewalk);
    m.position.set(cx, 0.04, cz);
    m.receiveShadow = true;
    lockStatic(m);
    root.add(m);
  };
  addSidewalk(9.0, -0.5, 49.0, 29.0);
  addSidewalk(-46.5, -0.5, 40.0, 29.0);
  addSidewalk(63.4, -0.5, 38.5, 29.0);
  addSidewalk(9.0, 41.2, 49.0, 30.5);
  addSidewalk(-46.5, 41.2, 40.0, 30.5);
  addSidewalk(63.4, 41.2, 38.5, 30.5);
  addSidewalk(9.0, -41.5, 49.0, 34.0);
  addSidewalk(-46.5, -41.5, 40.0, 34.0);
  addSidewalk(63.4, -41.5, 38.5, 34.0);
  // Quadras periféricas oeste e leste da AT (evita casas sobre grama solta)
  addSidewalk(-96.0, -0.5, 36.0, 29.0);
  addSidewalk(-96.0, 41.2, 36.0, 30.5);
  addSidewalk(-96.0, -41.5, 36.0, 34.0);
  addSidewalk(112.0, -0.5, 36.0, 29.0);
  addSidewalk(112.0, 41.2, 36.0, 30.5);
  addSidewalk(112.0, -41.5, 36.0, 34.0);
  // Quadras dos condomínios verticais ao norte (entre z = -64 e Perimetral Norte z = -107)
  addSidewalk(-96.0, -85.5, 36.0, 31.5);
  addSidewalk(-46.5, -85.5, 40.0, 31.5);
  addSidewalk(9.0, -85.5, 49.0, 31.5);
  addSidewalk(63.4, -85.5, 38.5, 31.5);
  addSidewalk(112.0, -85.5, 36.0, 31.5);

  // Faixas de pedestre nos cruzamentos movimentados (atravessando 100% da pista!)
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
  addCrosswalk(-13.8, 19.8, 11.2, 3.0, true);
  addCrosswalk(-28.2, 19.8, 11.2, 3.0, true);
  addCrosswalk(-21.0, 12.2, 9.6, 3.0, false);
  addCrosswalk(-21.0, 27.4, 9.6, 3.0, false);
  addCrosswalk(31.6, 19.8, 11.2, 3.0, true);
  addCrosswalk(46.0, 19.8, 11.2, 3.0, true);
  addCrosswalk(38.8, 12.2, 9.6, 3.0, false);

  // 3. Pátio SBS AT Cercado
  root.add(buildUrbanSBSCompound(pbr, 'AT', disposables));

  // 4. Comércio de esquina imediato à esquerda da SBS (escala humana no primeiro plano)
  const shopGeo = new THREE.BoxGeometry(10.0, 4.4, 8.0);
  disposables.push(shopGeo);
  const cornerShop = new THREE.Mesh(shopGeo, [
    pbr.shopCornerFacade,
    pbr.crStucco,
    pbr.roofFiberCement,
    pbr.crStucco,
    pbr.shopCornerFacade,
    pbr.crStucco,
  ]);
  cornerShop.position.set(-31.8, 2.3, 8.8);
  cornerShop.castShadow = true;
  cornerShop.receiveShadow = true;
  lockStatic(cornerShop);
  root.add(cornerShop);

  // 5. Zoneamento AABB estrito + Bairros de Casas com quintais próprios (100% isolados dos prédios)
  interface Box2D {
    xMin: number;
    xMax: number;
    zMin: number;
    zMax: number;
  }

  const fromCenterSize = (x: number, z: number, w: number, d: number, rotY = 0): Box2D => {
    const swapped = Math.abs(Math.sin(rotY)) > 0.5;
    const effW = swapped ? d : w;
    const effD = swapped ? w : d;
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

  const avenueBoxes: Box2D[] = [
    { xMin: -195, xMax: 195, zMin: 13.8, zMax: 25.8 }, // z = 19.8, w = 12.0
    { xMin: -195, xMax: 195, zMin: -24.5, zMax: -14.5 }, // z = -19.5, w = 10.0
    { xMin: -185, xMax: 185, zMin: 57.2, zMax: 66.8 }, // z = 62.0, w = 9.6
    { xMin: -185, xMax: 185, zMin: -68.8, zMax: -59.2 }, // z = -64.0, w = 9.6
    { xMin: -195, xMax: 195, zMin: -112.5, zMax: -101.5 }, // Perimetral Norte (World Z = 48)
    { xMin: -26.2, xMax: -15.8, zMin: -175, zMax: 175 }, // x = -21.0, w = 10.4
    { xMin: 33.6, xMax: 44.0, zMin: -175, zMax: 175 }, // x = 38.8, w = 10.4
    { xMin: -76.6, xMax: -67.4, zMin: -165, zMax: 165 }, // x = -72.0, w = 9.2
    { xMin: 83.4, xMax: 92.6, zMin: -165, zMax: 165 }, // x = 88.0, w = 9.2
  ];

  const cornerShopBox: Box2D = { xMin: -37.8, xMax: -25.8, zMin: 3.8, zMax: 13.8 };

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const gableGeo = createGableRoofGeometry();
  disposables.push(unitBoxGeo, gableGeo);

  const lowHouses: Array<{ x: number; z: number; w: number; h: number; d: number; rotY: number }> = [];
  const lowHouseBoxes: Box2D[] = [];

  const residentialRows: Array<{ xs: number[]; z: number; rotY: number }> = [
    // West-Mid (x in [-67.4, -26.2], z in [-14.5, 13.8]) — 3 lotes espaçados (~11.5m entre centros)
    { xs: [-59.8, -48.2, -36.6], z: -8.2, rotY: Math.PI },
    { xs: [-59.8, -48.2], z: 7.4, rotY: 0 },
    // East-Mid (x in [44.0, 83.4], z in [-14.5, 13.8])
    { xs: [51.2, 63.2, 75.2], z: -8.2, rotY: Math.PI },
    { xs: [51.2, 63.2, 75.2], z: 7.4, rotY: 0 },
    // West-South (x in [-67.4, -26.2], z in [25.8, 57.2])
    { xs: [-59.8, -48.2, -36.6], z: 32.4, rotY: Math.PI },
    { xs: [-59.8, -48.2, -36.6], z: 41.8, rotY: Math.PI },
    { xs: [-59.8, -48.2, -36.6], z: 50.8, rotY: 0 },
    // South-Center (x in [-15.8, 33.6], z in [25.8, 57.2]) — 4 lotes bem espaçados sem invadir vias
    { xs: [-8.8, 3.0, 26.2], z: 32.4, rotY: Math.PI },
    { xs: [-8.8, 3.0, 14.8, 26.2], z: 41.8, rotY: 0 },
    { xs: [-8.8, 3.0, 14.8, 26.2], z: 50.8, rotY: 0 },
    // East-South (x in [44.0, 83.4], z in [25.8, 57.2])
    { xs: [51.2, 63.2, 75.2], z: 32.4, rotY: Math.PI },
    { xs: [51.2, 63.2, 75.2], z: 41.8, rotY: Math.PI },
    { xs: [51.2, 63.2, 75.2], z: 50.8, rotY: 0 },
    // North-Center (x in [-15.8, 33.6], z in [-59.2, -24.5])
    { xs: [-8.8, 3.0, 14.8, 26.2], z: -31.2, rotY: 0 },
    { xs: [-8.8, 3.0, 14.8, 26.2], z: -41.6, rotY: 0 },
    { xs: [-8.8, 3.0, 14.8, 26.2], z: -52.0, rotY: Math.PI },
    // Outer West & East residential extensions (bem afastadas das avenidas x = -72 e x = 88)
    { xs: [-107.0, -95.2, -83.8], z: -8.2, rotY: Math.PI },
    { xs: [-107.0, -95.2, -83.8], z: 7.4, rotY: 0 },
    { xs: [-107.0, -95.2, -83.8], z: 32.6, rotY: Math.PI },
    { xs: [-107.0, -95.2, -83.8], z: 50.2, rotY: 0 },
    { xs: [100.0, 111.8, 123.6], z: -8.2, rotY: Math.PI },
    { xs: [100.0, 111.8, 123.6], z: 7.4, rotY: 0 },
    { xs: [100.0, 111.8, 123.6], z: 32.6, rotY: Math.PI },
    { xs: [100.0, 111.8, 123.6], z: 50.2, rotY: 0 },
  ];

  const centralBlockBox: Box2D = { xMin: -16.2, xMax: 34.0, zMin: -15.0, zMax: 14.2 };

  for (const row of residentialRows) {
    for (const baseX of row.xs) {
      const x = baseX + (rng() - 0.5) * 0.6;
      const z = row.z + (rng() - 0.5) * 0.5;
      const w = 6.2 + rng() * 1.4;
      const h = 3.4 + rng() * 2.0;
      const d = 5.6 + rng() * 1.2;
      // Footprint real considerando rotação + beiral do telhado 2 águas (1.12x)
      const box = fromCenterSize(x, z, w * 1.12, d * 1.12, row.rotY);

      if (boxesOverlap(box, cornerShopBox, 1.4)) continue;
      if (boxesOverlap(box, centralBlockBox, 1.4)) continue;
      if (avenueBoxes.some((av) => boxesOverlap(box, av, 2.2))) continue;
      if (lowHouseBoxes.some((hb) => boxesOverlap(box, hb, 2.2))) continue;

      lowHouses.push({ x, z, w, h, d, rotY: row.rotY });
      lowHouseBoxes.push(box);
    }
  }

  const dummy = new THREE.Object3D();
  const yardMat = new THREE.MeshStandardMaterial({
    color: 0x5c7542,
    roughness: 0.92,
    metalness: 0.0,
  });
  disposables.push(yardMat);

  const lowYards = new THREE.InstancedMesh(unitBoxGeo, yardMat, lowHouses.length);
  const lowMesh = new THREE.InstancedMesh(unitBoxGeo, pbr.houseFacadeA, lowHouses.length);
  const lowRoofs = new THREE.InstancedMesh(gableGeo, pbr.roofClayTile, lowHouses.length);
  lowYards.castShadow = false;
  lowYards.receiveShadow = true;
  lowMesh.castShadow = false;
  lowMesh.receiveShadow = true;
  lowRoofs.castShadow = false;
  lowRoofs.receiveShadow = true;
  const lowPalette = [
    new THREE.Color(0xf6efe6),
    new THREE.Color(0xe6e8ea),
    new THREE.Color(0xf0dfd0),
    new THREE.Color(0xdce2e6),
  ];

  lowHouses.forEach((lh, idx) => {
    dummy.position.set(lh.x, 0.095, lh.z);
    dummy.rotation.set(0, lh.rotY, 0);
    dummy.scale.set(lh.w + 1.4, 0.03, lh.d + 1.4);
    dummy.updateMatrix();
    lowYards.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(lh.x, lh.h * 0.5 + 0.11, lh.z);
    dummy.rotation.set(0, lh.rotY, 0);
    dummy.scale.set(lh.w, lh.h, lh.d);
    dummy.updateMatrix();
    lowMesh.setMatrixAt(idx, dummy.matrix);
    lowMesh.setColorAt(idx, lowPalette[idx % lowPalette.length]);

    dummy.position.set(lh.x, lh.h + 0.11, lh.z);
    dummy.scale.set(lh.w * 1.03, 2.0, lh.d * 1.03);
    dummy.updateMatrix();
    lowRoofs.setMatrixAt(idx, dummy.matrix);
  });
  lowYards.computeBoundingSphere();
  lowMesh.computeBoundingSphere();
  lowRoofs.computeBoundingSphere();
  lockStatic(lowYards);
  lockStatic(lowMesh);
  lockStatic(lowRoofs);
  root.add(lowYards, lowMesh, lowRoofs);

  // 6. SKYLINE METROPOLITANO EQUILIBRADO (~24 Edifícios bem espaçados, ZERO sobreposição com casas ou vias)
  interface SkylineBuilding {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    commercial: boolean;
    tint: THREE.Color;
  }

  const skyline: SkylineBuilding[] = [];
  const skylineBoxes: Box2D[] = [];
  const skyTints = [
    new THREE.Color(0xf5f2ec),
    new THREE.Color(0xe5e9ee),
    new THREE.Color(0xdad4c8),
    new THREE.Color(0xd2dce6),
    new THREE.Color(0xede6da),
  ];

  // Zonas proibidas para prédios altos: 5 bairros de casas, miolo SBS/CR e corredor frontal da câmera
  const skylineNoBuildZones: Box2D[] = [
    { xMin: -67.4, xMax: -26.2, zMin: -14.5, zMax: 13.8 }, // West-Mid residential
    { xMin: 44.0, xMax: 83.4, zMin: -14.5, zMax: 13.8 }, // East-Mid residential
    { xMin: -67.4, xMax: -26.2, zMin: 25.8, zMax: 57.2 }, // West-South residential
    { xMin: 44.0, xMax: 83.4, zMin: 25.8, zMax: 57.2 }, // East-South residential
    { xMin: -15.8, xMax: 33.6, zMin: -59.2, zMax: -24.5 }, // North-Center residential
    { xMin: -16.5, xMax: 34.5, zMin: -15.5, zMax: 14.5 }, // Central SBS + CR block
    { xMin: -28.0, xMax: 50.0, zMin: 10.0, zMax: 92.0 }, // Front camera corridor
  ];

  const canPlaceSkyline = (x: number, z: number, w: number, d: number): boolean => {
    const candBox = fromCenterSize(x, z, w, d);
    if (avenueBoxes.some((av) => boxesOverlap(candBox, av, 2.4))) return false;
    if (skylineNoBuildZones.some((nb) => boxesOverlap(candBox, nb, 2.5))) return false;
    if (lowHouseBoxes.some((hb) => boxesOverlap(candBox, hb, 3.2))) return false;
    if (skylineBoxes.some((sb) => boxesOverlap(candBox, sb, 3.0))) return false;
    return true;
  };

  const pushSkyline = (b: SkylineBuilding): boolean => {
    if (!canPlaceSkyline(b.x, b.z, b.w, b.d)) return false;
    skyline.push(b);
    skylineBoxes.push(fromCenterSize(b.x, b.z, b.w, b.d));
    return true;
  };

  // Dois prédios-âncora específicos para sustentar as 2 torres repetidoras rooftop em lados opostos (fora das avenidas)
  const westHost = { x: -88, z: -42, w: 14, h: 26, d: 13 };
  const eastHost = { x: 104, z: -42, w: 14, h: 24, d: 13 };
  pushSkyline({ ...westHost, commercial: false, tint: skyTints[0] });
  pushSkyline({ ...eastHost, commercial: true, tint: skyTints[1] });

  // Condomínios Verticais Organizados (múltiplas torres agrupadas dentro de quadras muradas e pavimentadas!)
  const condoTowerClusters: Array<{
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    comm: boolean;
  }> = [
    // Condomínio Comercial Oeste (z = -42, x in [-66, -27]) — 3 torres juntas
    { x: -57, z: -49, w: 12, h: 24, d: 11, comm: true },
    { x: -37, z: -49, w: 12, h: 29, d: 11, comm: false },
    { x: -47, z: -33, w: 14, h: 21, d: 10, comm: true },
    // Condomínio Comercial Leste (z = -42, x in [44.5, 82.5]) — 3 torres juntas
    { x: 54, z: -49, w: 12, h: 26, d: 11, comm: false },
    { x: 73, z: -49, w: 12, h: 31, d: 11, comm: true },
    { x: 63, z: -33, w: 14, h: 22, d: 10, comm: true },
    // Torres vizinhas aos hosts oeste/leste (formando duplas de condomínio)
    { x: -105, z: -42, w: 12, h: 22, d: 12, comm: true },
    { x: 121, z: -42, w: 12, h: 28, d: 12, comm: false },
    // Condomínio Vertical Noroeste (z = -85.5, x in [-112, -78]) — 3 torres juntas
    { x: -105, z: -93, w: 12, h: 30, d: 11, comm: false },
    { x: -87, z: -93, w: 12, h: 35, d: 11, comm: true },
    { x: -96, z: -77, w: 13, h: 25, d: 10, comm: false },
    // Condomínio Vertical Norte-Oeste (z = -85.5, x in [-66, -27]) — 4 torres juntas
    { x: -57, z: -93, w: 12, h: 34, d: 11, comm: true },
    { x: -37, z: -93, w: 12, h: 40, d: 11, comm: false },
    { x: -57, z: -77, w: 12, h: 27, d: 10, comm: false },
    { x: -37, z: -77, w: 12, h: 31, d: 10, comm: true },
    // Condomínio Vertical Norte-Centro (z = -85.5, x in [-15, 33]) — 4 torres altas juntas
    { x: -6, z: -93, w: 13, h: 38, d: 11, comm: true },
    { x: 12, z: -93, w: 13, h: 46, d: 11, comm: false },
    { x: 26, z: -85, w: 11, h: 34, d: 13, comm: true },
    { x: 2, z: -77, w: 14, h: 30, d: 10, comm: false },
    // Condomínio Vertical Norte-Leste (z = -85.5, x in [44.5, 82.5]) — 4 torres juntas
    { x: 54, z: -93, w: 12, h: 42, d: 11, comm: false },
    { x: 73, z: -93, w: 12, h: 36, d: 11, comm: true },
    { x: 54, z: -77, w: 12, h: 29, d: 10, comm: true },
    { x: 73, z: -77, w: 12, h: 33, d: 10, comm: false },
    // Condomínio Vertical Nordeste (z = -85.5, x in [93.5, 127]) — 3 torres juntas
    { x: 103, z: -93, w: 12, h: 36, d: 11, comm: true },
    { x: 121, z: -93, w: 12, h: 31, d: 11, comm: false },
    { x: 112, z: -77, w: 13, h: 26, d: 10, comm: false },
  ];

  for (const t of condoTowerClusters) {
    pushSkyline({
      x: t.x,
      z: t.z,
      w: t.w,
      h: t.h,
      d: t.d,
      commercial: t.comm,
      tint: skyTints[Math.floor(rng() * skyTints.length)],
    });
  }

  // Muros perimetrais + portarias transformando os conjuntos de prédios e casas em condomínios fechados
  const atCondos: CondoWallRect[] = [
    // 5 Condomínios Verticais ao Norte (entre z = -64 e Perimetral Norte z = -107)
    { xMin: -113.5, xMax: -78.5, zMin: -100.8, zMax: -70.2, gateSide: 'S', height: 2.4, withGatehouse: true },
    { xMin: -66.0, xMax: -27.0, zMin: -100.8, zMax: -70.2, gateSide: 'S', height: 2.4, withGatehouse: true },
    { xMin: -15.0, xMax: 33.0, zMin: -100.8, zMax: -70.2, gateSide: 'S', height: 2.4, withGatehouse: true },
    { xMin: 44.6, xMax: 82.2, zMin: -100.8, zMax: -70.2, gateSide: 'S', height: 2.4, withGatehouse: true },
    { xMin: 94.5, xMax: 129.5, zMin: -100.8, zMax: -70.2, gateSide: 'S', height: 2.4, withGatehouse: true },
    // 2 Condomínios Comerciais intermediários (z = -42)
    { xMin: -66.0, xMax: -27.0, zMin: -58.2, zMax: -25.2, gateSide: 'S', height: 2.3, withGatehouse: true },
    { xMin: 44.6, xMax: 82.2, zMin: -58.2, zMax: -25.2, gateSide: 'S', height: 2.3, withGatehouse: true },
    // Condomínios de Casas fechados (muros + guaritas)
    { xMin: -15.0, xMax: 33.0, zMin: -58.2, zMax: -25.2, gateSide: 'S', height: 2.1, withGatehouse: true },
    { xMin: -66.0, xMax: -27.0, zMin: 26.4, zMax: 56.0, gateSide: 'N', height: 2.1, withGatehouse: true },
    { xMin: 44.6, xMax: 82.2, zMin: 26.4, zMax: 56.0, gateSide: 'N', height: 2.1, withGatehouse: true },
    { xMin: 44.6, xMax: 82.2, zMin: -13.8, zMax: 13.2, gateSide: 'S', height: 2.0 },
  ];
  root.add(buildCondominiumWalls(pbr, atCondos, disposables));

  // Separa em 2 InstancedMesh (residencial vs comercial vidro/concreto) + 1 InstancedMesh de casas de máquinas no topo
  [false, true].forEach((isComm) => {
    const list = skyline.filter((b) => b.commercial === isComm);
    if (list.length === 0) return;
    const mesh = new THREE.InstancedMesh(
      unitBoxGeo,
      isComm ? pbr.skylineFacadeB : pbr.skylineFacadeA,
      list.length
    );
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    list.forEach((b, idx) => {
      dummy.position.set(b.x, b.h * 0.5, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      mesh.setColorAt(idx, b.tint);
    });
    mesh.computeBoundingSphere();
    lockStatic(mesh);
    root.add(mesh);
  });

  // Casas de máquinas / caixas d'água simples nos topos dos prédios (sem obstruir os 2 hosts das torres)
  const rooftopBoxes = skyline.slice(2);
  const pentMesh = new THREE.InstancedMesh(unitBoxGeo, pbr.concrete, rooftopBoxes.length);
  pentMesh.castShadow = false;
  rooftopBoxes.forEach((b, idx) => {
    dummy.position.set(b.x, b.h + 1.4, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.w * 0.42, 2.8, b.d * 0.42);
    dummy.updateMatrix();
    pentMesh.setMatrixAt(idx, dummy.matrix);
  });
  pentMesh.computeBoundingSphere();
  lockStatic(pentMesh);
  root.add(pentMesh);

  // 7. Postes urbanos + zonas de exclusão e árvores originais da BT (incluindo 4 Ipês via setColorAt)
  const exclusionZones: ExclusionZone[] = [
    // Avenidas asfaltadas (com folga lateral)
    { xMin: -195, xMax: 195, zMin: 13.0, zMax: 26.6 },
    { xMin: -195, xMax: 195, zMin: -25.2, zMax: -13.8 },
    { xMin: -185, xMax: 185, zMin: 56.4, zMax: 67.6 },
    { xMin: -185, xMax: 185, zMin: -69.6, zMax: -58.4 },
    { xMin: -27.0, xMax: -15.0, zMin: -175, zMax: 175 },
    { xMin: 32.8, xMax: 44.8, zMin: -175, zMax: 175 },
    { xMin: -77.4, xMax: -66.6, zMin: -165, zMax: 165 },
    { xMin: 82.6, xMax: 93.4, zMin: -165, zMax: 165 },
    // Calçadas das quadras urbanas (nenhuma árvore ou grama sobre calçada)
    { xMin: -16.0, xMax: 34.0, zMin: -15.5, zMax: 14.5 },
    { xMin: -67.0, xMax: -26.0, zMin: -15.5, zMax: 14.5 },
    { xMin: 43.6, xMax: 83.2, zMin: -15.5, zMax: 14.5 },
    { xMin: -16.0, xMax: 34.0, zMin: 25.4, zMax: 57.0 },
    { xMin: -67.0, xMax: -26.0, zMin: 25.4, zMax: 57.0 },
    { xMin: 43.6, xMax: 83.2, zMin: 25.4, zMax: 57.0 },
    { xMin: -16.0, xMax: 34.0, zMin: -59.0, zMax: -24.0 },
    { xMin: -67.0, xMax: -26.0, zMin: -59.0, zMax: -24.0 },
    { xMin: 43.6, xMax: 83.2, zMin: -59.0, zMax: -24.0 },
    // Pátio SBS AT, lote CR 2F e acesso pavimentado
    { xMin: -13.4, xMax: 6.0, zMin: -7.4, zMax: 15.0 },
    { xMin: CR_BOUNDS.xMin - 0.8, xMax: CR_BOUNDS.xMax + 0.8, zMin: CR_BOUNDS.zMin - 0.8, zMax: CR_BOUNDS.zMax + 0.8 },
    { xMin: CR_DRIVEWAY_BOUNDS.xMin - 0.6, xMax: CR_DRIVEWAY_BOUNDS.xMax + 0.6, zMin: CR_DRIVEWAY_BOUNDS.zMin, zMax: 15.5 },
    // Comércio de esquina
    { xMin: -37.8, xMax: -25.8, zMin: 3.8, zMax: 13.8 },
  ];

  for (const h of lowHouses) {
    exclusionZones.push({
      xMin: h.x - h.w * 0.58 - 1.2,
      xMax: h.x + h.w * 0.58 + 1.2,
      zMin: h.z - h.d * 0.58 - 1.2,
      zMax: h.z + h.d * 0.58 + 1.2,
    });
  }
  for (const b of skyline) {
    exclusionZones.push({
      xMin: b.x - b.w * 0.58 - 1.5,
      xMax: b.x + b.w * 0.58 + 1.5,
      zMin: b.z - b.d * 0.58 - 1.5,
      zMax: b.z + b.d * 0.58 + 1.5,
    });
  }

  const poleCoords: Array<[number, number, number]> = [];
  for (let x = -104; x <= 112; x += 20) {
    if (Math.abs(x + 21.0) < 6 || Math.abs(x - 38.8) < 6) continue;
    poleCoords.push([x, 13.4, -Math.PI / 2]);
    poleCoords.push([x + 10, 26.2, Math.PI / 2]);
  }
  root.add(buildUrbanStreetProps(pbr, poleCoords, disposables));

  // Árvores originais da BT em áreas verdes urbanas livres + 4 Ipês (2 amarelos #e6b422 e 2 roxos #b84a8c) via setColorAt!
  const candidateTrees: Array<{ x: number; z: number; sc: number; tintHex?: number }> = [
    // 4 Ipês em destaque nas praças/áreas verdes livres ao redor da AT (reuso 100% da árvore BT)
    { x: -82.0, z: 4.0, sc: 1.16, tintHex: 0xe6b422 },  // Ipê amarelo
    { x: 98.0, z: 6.0, sc: 1.18, tintHex: 0xb84a8c },   // Ipê roxo
    { x: -82.0, z: 36.0, sc: 1.14, tintHex: 0xb84a8c }, // Ipê roxo
    { x: 98.0, z: 38.0, sc: 1.15, tintHex: 0xe6b422 },  // Ipê amarelo
    // Demais árvores verdes da BT nos canteiros/parques periféricos livres
    { x: -84.0, z: -32.0, sc: 1.08 },
    { x: -96.0, z: -10.0, sc: 1.12 },
    { x: -92.0, z: 48.0, sc: 1.05 },
    { x: -54.0, z: 72.0, sc: 1.1 },
    { x: -32.0, z: 72.0, sc: 1.06 },
    { x: 46.0, z: 72.0, sc: 1.1 },
    { x: 72.0, z: 72.0, sc: 1.05 },
    { x: 102.0, z: -30.0, sc: 1.1 },
    { x: 106.0, z: -6.0, sc: 1.06 },
    { x: 104.0, z: 48.0, sc: 1.12 },
    { x: -46.0, z: -74.0, sc: 1.08 },
    { x: 8.0, z: -74.0, sc: 1.12 },
    { x: 56.0, z: -74.0, sc: 1.08 },
  ];

  const treeSpots: ExtraTreeSpot[] = [];
  for (const ct of candidateTrees) {
    if (isPointInExclusionZones(ct.x, ct.z, exclusionZones, 1.4)) continue;
    treeSpots.push({ x: ct.x, y: 0, z: ct.z, scale: ct.sc, tintHex: ct.tintHex });
  }

  // 8. Torres Repetidoras Rooftop opcionais (omitidas no chunk triangular unificado onde BT/MT/AT se ligam entre si)
  const remoteBeacons: THREE.Mesh[] = [];
  const remoteDishTargets: THREE.Vector3[] = [];
  if (includeRemoteTowers) {
    const mainTowerAim = new THREE.Vector3(0, 29.0, 0);
    const remoteEast = buildRemoteRepeaterTower(
      pbr,
      eastHost.x,
      eastHost.h,
      eastHost.z,
      22.0,
      mainTowerAim,
      disposables
    );
    const remoteWest = buildRemoteRepeaterTower(
      pbr,
      westHost.x,
      westHost.h,
      westHost.z,
      22.0,
      mainTowerAim,
      disposables
    );
    root.add(remoteEast.group, remoteWest.group);
    remoteBeacons.push(remoteEast.beacon, remoteWest.beacon);
    remoteDishTargets.push(remoteEast.dishPos, remoteWest.dishPos);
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
