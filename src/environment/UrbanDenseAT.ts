import * as THREE from 'three';
import { PBRLibrary } from '../materials/pbrLibrary';
import { CR_BOUNDS, CR_DRIVEWAY_BOUNDS } from './ComandoRegional';
import {
  UrbanEnvironmentResult,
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
  addAvenue(0, 19.8, 12.0, 380, true);
  addAvenue(0, -19.5, 10.0, 380, true);
  addAvenue(0, 62.0, 9.6, 360, true);
  addAvenue(0, -64.0, 9.6, 360, true);
  addAvenue(-21.0, 0, 10.4, 340, false);
  addAvenue(38.8, 0, 10.4, 340, false);
  addAvenue(-72.0, 0, 9.2, 320, false);
  addAvenue(88.0, 0, 9.2, 320, false);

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

  const fromCenterSize = (x: number, z: number, w: number, d: number): Box2D => ({
    xMin: x - w * 0.5,
    xMax: x + w * 0.5,
    zMin: z - d * 0.5,
    zMax: z + d * 0.5,
  });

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
    // West-Mid (x in [-67.4, -26.2], z in [-14.5, 13.8])
    { xs: [-61.5, -51.0, -40.5, -30.0], z: -8.6, rotY: Math.PI },
    { xs: [-61.5, -51.0, -40.5], z: 7.4, rotY: 0 },
    // East-Mid (x in [44.0, 83.4], z in [-14.5, 13.8])
    { xs: [49.2, 59.4, 69.6, 79.4], z: -8.6, rotY: Math.PI },
    { xs: [49.2, 59.4, 69.6, 79.4], z: 7.4, rotY: 0 },
    // West-South (x in [-67.4, -26.2], z in [25.8, 57.2])
    { xs: [-61.5, -51.0, -40.5, -30.0], z: 32.0, rotY: Math.PI },
    { xs: [-61.5, -51.0, -40.5, -30.0], z: 41.5, rotY: Math.PI / 2 },
    { xs: [-61.5, -51.0, -40.5, -30.0], z: 51.0, rotY: 0 },
    // South-Center (x in [-15.8, 33.6], z in [25.8, 57.2]) — preenche quadra em frente ao AT
    { xs: [-10.0, 1.0, 18.0, 28.5], z: 32.4, rotY: Math.PI },
    { xs: [-10.0, 1.0, 12.0, 23.0, 30.0], z: 42.2, rotY: 0 },
    { xs: [-10.0, 1.0, 12.0, 23.0, 30.0], z: 51.5, rotY: 0 },
    // East-South (x in [44.0, 83.4], z in [25.8, 57.2])
    { xs: [49.2, 59.4, 69.6, 79.4], z: 32.0, rotY: Math.PI },
    { xs: [49.2, 59.4, 69.6, 79.4], z: 41.5, rotY: -Math.PI / 2 },
    { xs: [49.2, 59.4, 69.6, 79.4], z: 51.0, rotY: 0 },
    // North-Center (x in [-15.8, 33.6], z in [-59.2, -24.5])
    { xs: [-10.5, 0.5, 11.5, 22.5, 30.5], z: -31.0, rotY: 0 },
    { xs: [-10.5, 0.5, 11.5, 22.5, 30.5], z: -41.5, rotY: Math.PI },
    { xs: [-10.5, 0.5, 11.5, 22.5, 30.5], z: -52.0, rotY: Math.PI },
    // Outer West & East residential extensions
    { xs: [-98.0, -87.0, -79.0], z: -8.6, rotY: Math.PI },
    { xs: [-98.0, -87.0, -79.0], z: 7.4, rotY: 0 },
    { xs: [-98.0, -87.0, -79.0], z: 33.0, rotY: Math.PI },
    { xs: [-98.0, -87.0, -79.0], z: 50.0, rotY: 0 },
    { xs: [97.5, 108.5, 119.5], z: -8.6, rotY: Math.PI },
    { xs: [97.5, 108.5, 119.5], z: 7.4, rotY: 0 },
    { xs: [97.5, 108.5, 119.5], z: 33.0, rotY: Math.PI },
    { xs: [97.5, 108.5, 119.5], z: 50.0, rotY: 0 },
  ];

  for (const row of residentialRows) {
    for (const baseX of row.xs) {
      const x = baseX + (rng() - 0.5) * 0.9;
      const z = row.z + (rng() - 0.5) * 0.7;
      const w = 6.6 + rng() * 1.8;
      const h = 3.4 + rng() * 2.2;
      const d = 6.0 + rng() * 1.6;
      const box = fromCenterSize(x, z, w, d);

      if (boxesOverlap(box, cornerShopBox, 0.5)) continue;
      if (avenueBoxes.some((av) => boxesOverlap(box, av, 1.6))) continue;
      if (lowHouseBoxes.some((hb) => boxesOverlap(box, hb, 2.0))) continue;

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
    dummy.scale.set(lh.w + 2.4, 0.03, lh.d + 2.6);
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
    if (avenueBoxes.some((av) => boxesOverlap(candBox, av, 3.2))) return false;
    if (skylineNoBuildZones.some((nb) => boxesOverlap(candBox, nb, 3.5))) return false;
    if (skylineBoxes.some((sb) => boxesOverlap(candBox, sb, 7.0))) return false;
    return true;
  };

  const pushSkyline = (b: SkylineBuilding): boolean => {
    if (!canPlaceSkyline(b.x, b.z, b.w, b.d)) return false;
    skyline.push(b);
    skylineBoxes.push(fromCenterSize(b.x, b.z, b.w, b.d));
    return true;
  };

  // Dois prédios-âncora específicos para sustentar as 2 torres repetidoras rooftop em lados opostos (fora das avenidas)
  const westHost = { x: -88, z: -44, w: 16, h: 24, d: 14 };
  const eastHost = { x: 104, z: -44, w: 16, h: 22, d: 14 };
  pushSkyline({ ...westHost, commercial: false, tint: skyTints[0] });
  pushSkyline({ ...eastHost, commercial: true, tint: skyTints[1] });

  // 4 prédios comerciais médios nas duas quadras comerciais do norte (sem casas)
  const midCommercialAnchors: Array<{ x: number; z: number }> = [
    { x: -56, z: -42 },
    { x: -37, z: -42 },
    { x: 54, z: -42 },
    { x: 73, z: -42 },
  ];
  for (const anchor of midCommercialAnchors) {
    pushSkyline({
      x: anchor.x,
      z: anchor.z,
      w: 12 + rng() * 2,
      h: 19 + rng() * 7,
      d: 12 + rng() * 2,
      commercial: true,
      tint: skyTints[Math.floor(rng() * skyTints.length)],
    });
  }

  // 18 edifícios externos em 2 anéis bem espaçados (total ~24 prédios)
  const rings: Array<{ rMin: number; rMax: number; count: number; hMin: number; hMax: number }> = [
    { rMin: 82, rMax: 112, count: 8, hMin: 20, hMax: 32 },
    { rMin: 112, rMax: 150, count: 10, hMin: 26, hMax: 48 },
  ];

  for (const ring of rings) {
    let placed = 0;
    let tries = 0;
    while (placed < ring.count && tries < ring.count * 24) {
      tries++;
      const ang = -Math.PI * 1.08 + rng() * (Math.PI * 1.3);
      const rad = ring.rMin + rng() * (ring.rMax - ring.rMin);
      const x = Math.max(-148, Math.min(152, 8 + Math.cos(ang) * rad));
      const z = Math.max(-142, Math.min(46, Math.sin(ang) * rad));

      const w = 11 + rng() * 8;
      const d = 10 + rng() * 8;
      const h = ring.hMin + rng() * (ring.hMax - ring.hMin);
      if (
        pushSkyline({
          x,
          z,
          w,
          h,
          d,
          commercial: rng() < 0.5,
          tint: skyTints[Math.floor(rng() * skyTints.length)],
        })
      ) {
        placed++;
      }
    }
  }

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
