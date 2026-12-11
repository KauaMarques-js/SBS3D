import * as THREE from 'three';
import { PBRLibrary } from '../materials/pbrLibrary';
import { TIER_WORLD_OFFSETS } from '../presets/siteConfig';
import { buildCityTrafficRoute, sampleCityTrafficRoute } from '../systems/CityTrafficRoute';
import { VtrAgent, VtrSpec, createVtrFleet } from '../systems/VtrFleet';
import {
  HIGHWAY_SHOULDER_OUTER, JOINED_HIGHWAY_END_X, NORTH_BELT_Z,
  eastRuralConnector, getHighwayCenterZ, getRuralConnectorDistance, westRuralConnector,
} from './RuralRoadLayout';
import { getTerrainHeight } from './TerrainAndYard';
import {
  CondoWallRect,
  buildCondominiumWalls,
  buildUrbanStreetProps,
  createGableRoofGeometry,
  lockStatic,
} from './UrbanSuburbMT';
import { ExclusionZone, ExtraTreeSpot, isPointInExclusionZones } from './Vegetation';

export interface CityConnectorInfillResult {
  group: THREE.Group;
  treeSpots: ExtraTreeSpot[];
  ruralExclusions: ExclusionZone[];
  vtrAgents: readonly VtrAgent[];
  exclusionZones: ExclusionZone[];
  update(elapsedSeconds: number, deltaSeconds: number): void;
  dispose(): void;
}

interface Box2D {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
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

function fromCenterSize(x: number, z: number, w: number, d: number, rotY = 0): Box2D {
  const swapped = Math.abs(Math.sin(rotY)) > 0.5;
  const effW = swapped ? d : w;
  const effD = swapped ? w : d;
  return {
    xMin: x - effW * 0.5,
    xMax: x + effW * 0.5,
    zMin: z - effD * 0.5,
    zMax: z + effD * 0.5,
  };
}

function boxesOverlap(a: Box2D, b: Box2D, pad = 0): boolean {
  return (
    a.xMin - pad < b.xMax &&
    a.xMax + pad > b.xMin &&
    a.zMin - pad < b.zMax &&
    a.zMax + pad > b.zMin
  );
}

/**
 * Elevação natural do vale ao redor da cidade + BT:
 * - 0 dentro da área construída (MT, Centro, AT, rodovias e BT).
 * - Encostas laterais e serras ao fundo, com as áreas construídas no vale.
 */
export const VALLEY_SIZE = 1260;
export const VALLEY_SEGMENTS = 144;
export const VALLEY_CENTER_Z = -70;

// Encostas fora das pistas e da área construída. As mesmas posições orientam os bosques.
const valleyHills = [
  [-291, -294, 75, 120, 48], [-281, -122, 62, 112, 64],
  [284, -238, 69, 118, 69], [271, -83, 56, 100, 55],
  [-193, -495, 105, 68, 66], [20, -515, 128, 78, 86], [190, -496, 105, 70, 62],
  [-403, 35, 67, 113, 58], [420, 118, 66, 110, 60], [112, 360, 119, 79, 51],
] as const;

export function getValleyElevation(wx: number, wz: number): number {
  const dx = Math.max(0, -332 - wx, wx - 352);
  const dz = Math.max(0, -420 - wz, wz - 234);
  const dOut = Math.hypot(dx, dz);
  const ramp = THREE.MathUtils.smoothstep(dOut, 0, 180);
  const ridge =
    0.65 +
    0.35 * Math.sin(wx * 0.011 + 0.6) * Math.cos(wz * 0.012 - 0.4) +
    0.18 * Math.sin((wx + wz) * 0.019);
  let elevation = ramp * 22 * Math.max(0.35, ridge);
  for (const [x, z, rx, rz, height] of valleyHills) {
    const u = (wx - x) / rx;
    const v = (wz - z) / rz;
    const radius = u * u + v * v;
    if (radius >= 1) continue;
    const slope = 1 - radius;
    elevation += height * slope * slope * (1 + 0.14 * Math.sin(u * 5 + v * 6));
  }
  return elevation;
}

// Interpola o mesmo triângulo usado pela malha, para assentar as árvores nas encostas.
function getValleySurfaceY(x: number, z: number): number {
  const step = VALLEY_SIZE / VALLEY_SEGMENTS;
  const gx = (x + VALLEY_SIZE / 2) / step;
  const gz = (z - VALLEY_CENTER_Z + VALLEY_SIZE / 2) / step;
  const u = gx - Math.floor(gx);
  const v = gz - Math.floor(gz);
  const x0 = x - u * step;
  const z0 = z - v * step;
  const right = getValleyElevation(x0 + step, z0);
  const bottom = getValleyElevation(x0, z0 + step);
  return (u + v <= 1
    ? (1 - u - v) * getValleyElevation(x0, z0) + u * right + v * bottom
    : (u + v - 1) * getValleyElevation(x0 + step, z0 + step) + (1 - v) * right + (1 - u) * bottom) - 0.06;
}

/**
 * Altura do terreno em coordenadas mundiais:
 * - Dentro do terreno rural da BT, acompanha o relevo suave de getTerrainHeight.
 * - Rampa suave ao sair da borda sul da BT para o plano urbano nivelado y = 0.
 */
export function getUnifiedGroundY(wx: number, wz: number): number {
  const [btx, , btz] = TIER_WORLD_OFFSETS.BT;
  const lx = wx - btx;
  const lz = wz - btz;
  if (Math.abs(lx) <= 190 && Math.abs(lz) <= 190) {
    return Math.max(0, getTerrainHeight(lx, lz));
  }
  if (Math.abs(lx) <= 190 && lz > 190 && lz < 214) {
    const edgeH = Math.max(0, getTerrainHeight(lx, 190));
    const t = 1 - THREE.MathUtils.smoothstep(lz, 190, 214);
    return edgeH * t;
  }
  return 0;
}

/**
 * POPULAÇÃO URBANA CONTÍNUA EM QUADRAS DENSAS + RODOVIAS DE LIGAÇÃO PARA A BT
 * - 100% reaproveitamento dos mesmos assets existentes (casas, sobrados, Mercado Central,
 *   prédios residenciais/comerciais, asfalto, calçadas, faixas, postes e árvores da BT).
 * - Toda quadra urbana tem calçada completa e ocupação densa (zero casa solta na grama, zero prédio em rua).
 */
export function buildCityConnectorInfill(pbr: PBRLibrary, hasBtHighway: boolean): CityConnectorInfillResult {
  const root = new THREE.Group();
  root.name = 'UnifiedCityConnectorInfill';
  const disposables: Array<{ dispose(): void }> = [];
  const rng = createRng(7331);

  const btOff = TIER_WORLD_OFFSETS.BT;
  const northBeltZ = NORTH_BELT_Z;
  const southAvenueZ = 217;
  const westBeltX = -309;
  const eastBeltX = 329;

  // =========================================================================
  // 1. MALHA VIÁRIA CONTÍNUA UNINDO MT <-> CENTRO <-> AT (SEM PONTAS SOLTAS)
  // =========================================================================
  const addFlatRoad = (
    cx: number,
    cz: number,
    w: number,
    len: number,
    alongX: boolean,
    y = 0.052
  ) => {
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
    m.position.set(cx, y, cz);
    m.receiveShadow = true;
    lockStatic(m);
    root.add(m);
  };

  // Avenidas Leste-Oeste no miolo central (ligam X = -56 até X = +56, onde MT e AT continuam!)
  addFlatRoad(0, 174.6, 10.6, 122, true, 0.054);
  addFlatRoad(0, 135.5, 9.2, 122, true, 0.052);
  addFlatRoad(0, southAvenueZ, 8.8, 122, true, 0.052);
  // Z = 91.0 (arterial norte): da Perimetral Oeste (x = -309) até a avenida norte da AT (x = +56)
  addFlatRoad(-126.5, 91.0, 9.4, 374, true, 0.054);
  // Z = 48.0 (Perimetral Norte): fecha TODAS as transversais de Perimetral Oeste (-309) até Perimetral Leste (+329)
  addFlatRoad(10.0, northBeltZ, 9.0, 647, true, 0.054);

  // Perimetrais Oeste (x = -309) e Leste (x = +329): fecham TODAS as 5 avenidas E-W sem nenhuma rua sem saída!
  addFlatRoad(westBeltX, 132.5, 8.6, 177, false, 0.046);
  addFlatRoad(eastBeltX, 132.5, 9.2, 177, false, 0.046);

  // Ruas transversais Norte-Sul no miolo entre MT e AT (fechadas entre Z = 48 e Z = 217)
  addFlatRoad(-56, 132.5, 8.6, 177, false, 0.046);
  addFlatRoad(0, 132.5, 9.4, 177, false, 0.046);
  addFlatRoad(56, 132.5, 9.2, 177, false, 0.046);

  // Faixas de pedestre nos cruzamentos do miolo
  const addCrosswalk = (x: number, z: number, roadW: number, stripeLen: number, acrossZ: boolean) => {
    const geo = new THREE.PlaneGeometry(roadW, stripeLen);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, pbr.urbanCrosswalk);
    m.rotation.x = -Math.PI / 2;
    if (acrossZ) m.rotation.z = Math.PI / 2;
    m.position.set(x, 0.068, z);
    m.renderOrder = 2;
    lockStatic(m);
    root.add(m);
  };
  for (const cx of [-56, 0, 56]) {
    addCrosswalk(cx - 7.5, 174.6, 9.8, 2.8, true);
    addCrosswalk(cx + 7.5, 174.6, 9.8, 2.8, true);
    addCrosswalk(cx, 167.2, 8.2, 2.6, false);
    addCrosswalk(cx, 128.5, 8.2, 2.6, false);
  }

  // =========================================================================
  // 2. CONECTORES COMPARTILHADOS COM A MALHA DA RODOVIA BT
  // =========================================================================
  const toWorldConnector = (source: THREE.CubicBezierCurve3): THREE.CubicBezierCurve3 => {
    const curve = source.clone();
    const offset = new THREE.Vector3(...btOff);
    for (const point of [curve.v0, curve.v1, curve.v2, curve.v3]) point.add(offset);
    return curve;
  };
  const westConnector = toWorldConnector(westRuralConnector);
  const eastConnector = toWorldConnector(eastRuralConnector);
  const connectorExclusions = hasBtHighway ? [westConnector, eastConnector].map((curve) => {
    const bounds = new THREE.Box3().setFromPoints(curve.getSpacedPoints(32));
    const margin = HIGHWAY_SHOULDER_OUTER + 2;
    return {
      xMin: bounds.min.x - margin,
      xMax: bounds.max.x + margin,
      zMin: bounds.min.z - margin,
      zMax: bounds.max.z + margin,
    };
  }) : [];

  // =========================================================================
  // 2B. ROTAS FECHADAS ENTRE CIDADES E RODOVIAS
  // Cada veículo percorre a cidade, entra numa ligação, cruza a BT e pode
  // sair por outra ligação. Os laços fechados evitam desaparecer ou reaparecer.
  // =========================================================================
  const bodyGeo = new THREE.BoxGeometry(1.76, 0.56, 4.1);
  const cabinGeo = new THREE.BoxGeometry(1.56, 0.52, 1.98);
  const shadowGeo = new THREE.PlaneGeometry(2.4, 4.6);
  shadowGeo.rotateX(-Math.PI / 2);
  disposables.push(bodyGeo, cabinGeo, shadowGeo);

  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x1e2630,
    roughness: 0.24,
    metalness: 0.25,
  });
  disposables.push(cabinMat);

  const mtNorth = new THREE.Vector3(westBeltX, 0, northBeltZ);
  const mtSouth = new THREE.Vector3(westBeltX, 0, southAvenueZ);
  const atNorth = new THREE.Vector3(eastBeltX, 0, northBeltZ);
  const atSouth = new THREE.Vector3(eastBeltX, 0, southAvenueZ);

  const centerlines: THREE.Curve<THREE.Vector3>[] = [
    new THREE.LineCurve3(atNorth, atSouth),
    new THREE.LineCurve3(atSouth, mtSouth),
    new THREE.LineCurve3(mtSouth, mtNorth),
  ];
  if (hasBtHighway) {
    const btTrunk = new THREE.CatmullRomCurve3(
      Array.from({ length: JOINED_HIGHWAY_END_X / 2 + 1 }, (_, i) => {
        const x = -JOINED_HIGHWAY_END_X + i * 4;
        return new THREE.Vector3(btOff[0] + x, 0, btOff[2] + getHighwayCenterZ(x));
      })
    );
    centerlines.push(
      new THREE.LineCurve3(mtNorth, westConnector.v0),
      westConnector,
      btTrunk,
      eastConnector,
      new THREE.LineCurve3(eastConnector.v3, atNorth)
    );
  } else {
    centerlines.push(new THREE.LineCurve3(mtNorth, atNorth));
  }

  const vtrSpecs: VtrSpec[] = [
    { id: 'PM-01', force: 'PM_CR', scenario: 'TMO', role: 'TMO', pairGroupId: 'PM-01' },
    { id: 'CB-01', force: 'CBMT', scenario: 'TMO', role: 'TMO', pairGroupId: 'CB-01' },
    { id: 'PP-05', force: 'SISPEN', scenario: 'TMO', role: 'TMO', pairGroupId: 'PP-05' },
    { id: 'PM-05', force: 'PM_CR', scenario: 'TMO', role: 'TMO', pairGroupId: 'PM-05' },
    { id: 'CB-05', force: 'CBMT', scenario: 'TMO', role: 'TMO', pairGroupId: 'CB-05' },
    { id: 'PP-01', force: 'SISPEN', scenario: 'TMO', role: 'TMO', pairGroupId: 'PP-01' },
    { id: 'PM-02', force: 'PM_CR', scenario: 'TMO', role: 'TMO', pairGroupId: 'PM-02' },
    { id: 'CB-06', force: 'CBMT', scenario: 'TMO', role: 'TMO', pairGroupId: 'CB-06' },
    { id: 'PP-06', force: 'SISPEN', scenario: 'TMO', role: 'TMO', pairGroupId: 'PP-06' },
    { id: 'PM-06', force: 'PM_CR', scenario: 'TMO', role: 'TMO', pairGroupId: 'PM-06' },
    { id: 'CB-02', force: 'CBMT', scenario: 'DMO', role: 'DMO_PAIR', pairGroupId: 'COMBOIO' },
    { id: 'CB-03', force: 'CBMT', scenario: 'DMO', role: 'DMO_PAIR', pairGroupId: 'COMBOIO' },
    { id: 'PM-03', force: 'PM_CR', scenario: 'REPEATER', role: 'REPEATER_END', pairGroupId: 'QUADRA' },
    { id: 'CB-04', force: 'CBMT', scenario: 'REPEATER', role: 'REPEATER_HUB', pairGroupId: 'QUADRA' },
    { id: 'PM-04', force: 'PM_CR', scenario: 'REPEATER', role: 'REPEATER_END', pairGroupId: 'QUADRA' },
    { id: 'PP-02', force: 'SISPEN', scenario: 'GATEWAY', role: 'GATEWAY_HUB', pairGroupId: 'QUADRA_LESTE' },
    { id: 'PP-03', force: 'SISPEN', scenario: 'GATEWAY', role: 'GATEWAY_END', pairGroupId: 'QUADRA_LESTE' },
    { id: 'PP-04', force: 'SISPEN', scenario: 'GATEWAY', role: 'GATEWAY_END', pairGroupId: 'QUADRA_LESTE' },
  ];
  const vtrFleet = createVtrFleet(pbr, vtrSpecs);
  root.add(vtrFleet.group);
  const roadHeight = (x: number, z: number): number => hasBtHighway && z < northBeltZ - 4.25
    ? getTerrainHeight(x - btOff[0], z - btOff[2]) + 0.095
    : 0.054;
  const ringTraffic = ([1, -1] as const).map((direction, index) => ({
    route: sampleCityTrafficRoute(buildCityTrafficRoute(centerlines, direction), roadHeight),
    distance: index === 0 ? 0 : 26,
  }));
  const convoyWest = hasBtHighway ? -56 : 0;
  const convoyEast = convoyWest + 56;
  const convoyNorth = hasBtHighway ? northBeltZ : 91;
  const convoySouth = hasBtHighway ? 91 : 135.5;
  const convoyCorners = [
    new THREE.Vector3(convoyWest, 0, convoyNorth),
    new THREE.Vector3(convoyWest, 0, convoySouth),
    new THREE.Vector3(convoyEast, 0, convoySouth),
    new THREE.Vector3(convoyEast, 0, convoyNorth),
  ];
  const convoyRoads = convoyCorners.map((point, i) =>
    new THREE.LineCurve3(point, convoyCorners[(i + 1) % convoyCorners.length])
  );
  const convoyRoute = sampleCityTrafficRoute(buildCityTrafficRoute(convoyRoads, -1), roadHeight);
  let convoyDistance = 0;
  const [shortPatrolRoute, longPatrolRoute] = (hasBtHighway ? [135.5, 91] : [135.5]).map((northZ) => {
    // As duas voltas compartilham a chegada e a saída.
    const corners = [
      new THREE.Vector3(0, 0, 174.6),
      new THREE.Vector3(56, 0, 174.6),
      new THREE.Vector3(56, 0, northZ),
      new THREE.Vector3(0, 0, northZ),
    ];
    const roads = corners.map((corner, i) => new THREE.LineCurve3(corner, corners[(i + 1) % corners.length]));
    return sampleCityTrafficRoute(buildCityTrafficRoute(roads, hasBtHighway ? 1 : -1), roadHeight);
  });
  const patrolLength = shortPatrolRoute.length + (longPatrolRoute?.length ?? 0);
  let patrolDistance = 26;
  const carsPerDirection = 8;
  const patrolSlots = [0, 3, 5, 8, 10];
  const slotsPerDirection = carsPerDirection + patrolSlots.length;
  const convoyStart = ringTraffic.length * patrolSlots.length;
  const repeaterStart = convoyStart + 2;
  const gatewayStart = repeaterStart + 3;
  const routeCarCount = carsPerDirection * ringTraffic.length;
  const routeBodies = new THREE.InstancedMesh(bodyGeo, pbr.civilCarSide, routeCarCount);
  const routeCabins = new THREE.InstancedMesh(cabinGeo, cabinMat, routeCarCount);
  const routeShadows = new THREE.InstancedMesh(shadowGeo, pbr.contactAORect, routeCarCount);
  routeBodies.castShadow = false;
  routeBodies.receiveShadow = true;
  routeBodies.frustumCulled = false;
  routeCabins.frustumCulled = false;
  routeShadows.frustumCulled = false;
  routeShadows.renderOrder = 3;

  const routePalette = [
    new THREE.Color(0xd8dce0),
    new THREE.Color(0xf0f2f4),
    new THREE.Color(0x4c545e),
    new THREE.Color(0x2d4466),
  ];
  for (let idx = 0; idx < routeCarCount; idx++) {
    routeBodies.setColorAt(idx, routePalette[idx % routePalette.length]);
  }
  root.add(routeBodies, routeCabins, routeShadows);

  // =========================================================================
  // 3. ZONAS DE EXCLUSÃO E BLOQUEIO TOTAL DE RUAS (ZERO PRÉDIO/CASA EM VIA)
  // =========================================================================
  const exclusionZones: ExclusionZone[] = [
    // Toda a mancha urbana pavimentada (fechada pelas 4 perimetrais: X [-315..+335], Z [43..222])
    { xMin: -315, xMax: 335, zMin: 43, zMax: 222 },
    // Núcleos já existentes
    { xMin: -325, xMax: -68, zMin: 96, zMax: 226 },
    { xMin: 46, xMax: 355, zMin: 8, zMax: 228 },
    { xMin: -190, xMax: 190, zMin: -425, zMax: -45 },
    // Faixas das 2 rodovias laterais até a BT
    ...connectorExclusions,
  ];

  // Núcleos já populados de MT e AT (preserva 100% intacto o que já existe lá)
  const existingBuiltZones: Box2D[] = [
    { xMin: -325, xMax: -68, zMin: 95, zMax: 226 },   // MT casas/ruas principais
    { xMin: 78, xMax: 355, zMin: 8, zMax: 226 },      // AT casas/prédios principais (oeste AT começa em x≈84)
    { xMin: -195, xMax: 195, zMin: -425, zMax: -42 }, // BT rural
  ];

  // TODAS as vias do chunk unificado (MT + Centro + AT + 2 Rodovias laterais)
  const roadBoxes: Box2D[] = [
    { xMin: -330, xMax: 350, zMin: 169.0, zMax: 180.2 },
    { xMin: -330, xMax: 350, zMin: 130.5, zMax: 140.5 },
    { xMin: -330, xMax: 350, zMin: 212.2, zMax: 221.8 },
    { xMin: -280, xMax: 350, zMin: 86.0, zMax: 96.0 },
    { xMin: -280, xMax: 300, zMin: 43.0, zMax: 53.0 },
    // Perimetrais Oeste e Leste
    { xMin: -314.0, xMax: -304.0, zMin: 40, zMax: 230 },
    { xMin: 324.0, xMax: 334.0, zMin: 40, zMax: 230 },
    // N-S (MT)
    { xMin: -267.5, xMax: -258.5, zMin: 40, zMax: 230 },
    { xMin: -220.5, xMax: -210.5, zMin: 40, zMax: 230 },
    { xMin: -161.5, xMax: -151.5, zMin: -235, zMax: 230 },
    { xMin: -113.5, xMax: -104.5, zMin: 40, zMax: 230 },
    // N-S (Centro)
    { xMin: -61.0, xMax: -51.0, zMin: 40, zMax: 230 },
    { xMin: -5.5, xMax: 5.5, zMin: -225, zMax: 230 },
    { xMin: 50.8, xMax: 61.2, zMin: 40, zMax: 230 },
    // N-S (AT)
    { xMin: 118.0, xMax: 128.0, zMin: 40, zMax: 230 },
    { xMin: 168.5, xMax: 179.5, zMin: -210, zMax: 230 },
    { xMin: 228.0, xMax: 239.5, zMin: 40, zMax: 230 },
    { xMin: 278.0, xMax: 288.0, zMin: 40, zMax: 230 },
    // Rodovias rurais
    ...connectorExclusions,
  ];

  const placedBoxes: Box2D[] = [];
  const canPlaceBox = (box: Box2D, roadPad = 2.6, objPad = 1.8): boolean => {
    if (existingBuiltZones.some((ez) => boxesOverlap(box, ez, 2.0))) return false;
    if (roadBoxes.some((rb) => boxesOverlap(box, rb, roadPad))) return false;
    if (placedBoxes.some((pb) => boxesOverlap(box, pb, objPad))) return false;
    return true;
  };

  // =========================================================================
  // 4. GERADOR DE QUADRAS DENSAS (CALÇADA + MERCADOS + PRÉDIOS + CASAS)
  // =========================================================================
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const gableGeo = createGableRoofGeometry();
  const shopGeo = new THREE.BoxGeometry(9.6, 4.2, 7.6);
  disposables.push(unitBoxGeo, gableGeo, shopGeo);

  const shopMats: THREE.Material[] = [
    pbr.shopCornerFacade,
    pbr.crStucco,
    pbr.roofFiberCement,
    pbr.crStucco,
    pbr.shopCornerFacade,
    pbr.crStucco,
  ];

  interface HouseEntry {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY: number;
    style: 0 | 1 | 2;
    clayRoof: boolean;
    baseY?: number;
  }
  interface MidBuilding {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    commercial: boolean;
    tint: THREE.Color;
  }

  const houses: HouseEntry[] = [];
  const buildings: MidBuilding[] = [];
  const skyTints = [
    new THREE.Color(0xf5f2ec),
    new THREE.Color(0xe5e9ee),
    new THREE.Color(0xdad4c8),
    new THREE.Color(0xd2dce6),
    new THREE.Color(0xede6da),
  ];

  const addSidewalk = (xMin: number, xMax: number, zMin: number, zMax: number) => {
    const w = xMax - xMin;
    const d = zMax - zMin;
    if (w <= 2 || d <= 2) return;
    const sGeo = new THREE.BoxGeometry(w, 0.08, d);
    disposables.push(sGeo);
    const m = new THREE.Mesh(sGeo, pbr.urbanSidewalk);
    m.position.set((xMin + xMax) * 0.5, 0.04, (zMin + zMax) * 0.5);
    m.receiveShadow = true;
    lockStatic(m);
    root.add(m);
  };

  // Definição exata das quadras urbanas livres (entre as vias oficiais do grid)
  type BlockKind = 'residential' | 'mixed' | 'commercial';
  interface CityBlockSpec {
    xMin: number;
    xMax: number;
    zMin: number;
    zMax: number;
    kind: BlockKind;
    addSlab: boolean;
    withMarket?: boolean;
  }

  const infillBlocks: CityBlockSpec[] = [
    // --- FAIXA NORTE DA MT (Z: 53.5 .. 85.5 — fecha completamente o fundo da MT até Perimetral Oeste!) ---
    { xMin: -303.5, xMax: -268.0, zMin: 53.5, zMax: 85.5, kind: 'residential', addSlab: true },
    { xMin: -258.0, xMax: -221.0, zMin: 53.5, zMax: 85.5, kind: 'residential', addSlab: true },
    { xMin: -210.0, xMax: -162.0, zMin: 53.5, zMax: 85.5, kind: 'mixed', addSlab: true, withMarket: true },
    { xMin: -151.0, xMax: -114.0, zMin: 53.5, zMax: 85.5, kind: 'residential', addSlab: true },
    { xMin: -104.0, xMax: -61.5, zMin: 53.5, zMax: 85.5, kind: 'mixed', addSlab: true, withMarket: true },

    // --- CORREDOR CENTRAL OESTE (X: -50.5 .. -6.0 — 4 quadras cheias ligando MT ao Centro) ---
    { xMin: -50.5, xMax: -6.0, zMin: 53.5, zMax: 85.5, kind: 'mixed', addSlab: true },
    { xMin: -50.5, xMax: -6.0, zMin: 96.5, zMax: 130.0, kind: 'mixed', addSlab: true, withMarket: true },
    { xMin: -50.5, xMax: -6.0, zMin: 141.0, zMax: 168.5, kind: 'residential', addSlab: true, withMarket: true },
    { xMin: -50.5, xMax: -6.0, zMin: 180.7, zMax: 211.7, kind: 'residential', addSlab: true },

    // --- CORREDOR CENTRAL LESTE (X: +6.0 .. +50.3 — 4 quadras cheias de transição para AT) ---
    { xMin: 6.0, xMax: 50.3, zMin: 53.5, zMax: 85.5, kind: 'commercial', addSlab: true },
    { xMin: 6.0, xMax: 50.3, zMin: 96.5, zMax: 130.0, kind: 'commercial', addSlab: true, withMarket: true },
    { xMin: 6.0, xMax: 50.3, zMin: 141.0, zMax: 168.5, kind: 'mixed', addSlab: true, withMarket: true },
    { xMin: 6.0, xMax: 50.3, zMin: 180.7, zMax: 211.7, kind: 'mixed', addSlab: true },

    // --- FAIXA DE TRANSIÇÃO AT OESTE (X: +61.7 .. +78.0 — preenche o vazio antes das casas da AT) ---
    { xMin: 61.7, xMax: 78.0, zMin: 53.5, zMax: 85.5, kind: 'commercial', addSlab: true },
    { xMin: 61.7, xMax: 78.0, zMin: 96.5, zMax: 130.0, kind: 'commercial', addSlab: true },
    { xMin: 61.7, xMax: 78.0, zMin: 141.0, zMax: 168.5, kind: 'mixed', addSlab: true },
    { xMin: 61.7, xMax: 78.0, zMin: 180.7, zMax: 211.7, kind: 'residential', addSlab: true },
  ];

  const condoRects: CondoWallRect[] = [];
  for (const blk of infillBlocks) {
    if (blk.addSlab) {
      addSidewalk(blk.xMin, blk.xMax, blk.zMin, blk.zMax);
    }
    // Quadras sem mercado de esquina recebem muro de condomínio + guarita (casas ou torres juntas)
    if (!blk.withMarket && blk.xMax - blk.xMin >= 22 && blk.zMax - blk.zMin >= 22) {
      condoRects.push({
        xMin: blk.xMin + 0.6,
        xMax: blk.xMax - 0.6,
        zMin: blk.zMin + 0.6,
        zMax: blk.zMax - 0.6,
        gateSide: blk.zMin < 130 ? 'S' : 'N',
        height: blk.kind === 'commercial' ? 2.4 : 2.1,
        withGatehouse: true,
      });
    }

    const innerXMin = blk.xMin + 2.6;
    const innerXMax = blk.xMax - 2.6;
    const innerZMin = blk.zMin + 2.6;
    const innerZMax = blk.zMax - 2.6;
    const bw = innerXMax - innerXMin;
    const bd = innerZMax - innerZMin;

    // 1) Mercado Central de esquina (quando configurado na quadra)
    if (blk.withMarket && bw >= 16 && bd >= 14) {
      const mx = innerXMax - 5.2;
      const mz = innerZMax - 4.4;
      const mBox = fromCenterSize(mx, mz, 10.2, 8.2, 0);
      if (canPlaceBox(mBox, 2.2, 1.6)) {
        const market = new THREE.Mesh(shopGeo, shopMats);
        market.position.set(mx, 2.18, mz);
        market.castShadow = false;
        market.receiveShadow = true;
        lockStatic(market);
        root.add(market);
        placedBoxes.push(mBox);
      }
    }

    // 2) Prédios residenciais/comerciais (quadras commercial e mixed)
    if (blk.kind === 'commercial') {
      const cols = Math.max(1, Math.floor(bw / 16.5));
      const rows = Math.max(1, Math.floor(bd / 15.0));
      const stepX = bw / cols;
      const stepZ = bd / rows;
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const bx = innerXMin + stepX * (c + 0.5);
          const bz = innerZMin + stepZ * (r + 0.5);
          const w = Math.min(13.5, stepX - 3.6);
          const d = Math.min(12.2, stepZ - 3.2);
          const h = 19 + rng() * 17;
          const bBox = fromCenterSize(bx, bz, w, d);
          if (!canPlaceBox(bBox, 2.8, 2.4)) continue;
          buildings.push({
            x: bx,
            z: bz,
            w,
            h,
            d,
            commercial: rng() < 0.55,
            tint: skyTints[Math.floor(rng() * skyTints.length)],
          });
          placedBoxes.push(bBox);
        }
      }
    } else if (blk.kind === 'mixed' && bw >= 22) {
      // 1 prédio médio na metade norte da quadra + restante preenchido por casas e sobrados
      const bx = innerXMin + 7.5;
      const bz = innerZMin + 6.8;
      const w = 12.0;
      const d = 10.8;
      const h = 17 + rng() * 10;
      const bBox = fromCenterSize(bx, bz, w, d);
      if (canPlaceBox(bBox, 2.8, 2.4)) {
        buildings.push({
          x: bx,
          z: bz,
          w,
          h,
          d,
          commercial: rng() < 0.45,
          tint: skyTints[Math.floor(rng() * skyTints.length)],
        });
        placedBoxes.push(bBox);
      }
    }

    // 3) Preenchimento denso e alinhado de Casas e Sobrados em TODO o espaço livre da quadra
    const cols = Math.max(1, Math.floor(bw / 9.2));
    const rows = Math.max(1, Math.floor(bd / 9.0));
    const stepX = bw / cols;
    const stepZ = bd / rows;

    for (let r = 0; r < rows; r++) {
      // Fileira norte olha para norte (PI), fileira sul olha para sul (0)
      const rotY = r === 0 ? Math.PI : 0;
      for (let c = 0; c < cols; c++) {
        const hx = innerXMin + stepX * (c + 0.5) + (rng() - 0.5) * 0.45;
        const hz = innerZMin + stepZ * (r + 0.5) + (rng() - 0.5) * 0.4;
        const w = Math.min(7.4, Math.max(5.8, stepX - 2.1 - rng() * 0.6));
        const d = Math.min(6.6, Math.max(5.2, stepZ - 2.2 - rng() * 0.5));
        const isSobrado = rng() < 0.32;
        const h = isSobrado ? 5.6 + rng() * 0.9 : 3.2 + rng() * 0.65;
        const hBox = fromCenterSize(hx, hz, w * 1.1, d * 1.1, rotY);

        if (!canPlaceBox(hBox, 2.2, 1.4)) continue;

        houses.push({
          x: hx,
          z: hz,
          w,
          h,
          d,
          rotY,
          style: Math.floor(rng() * 3) as 0 | 1 | 2,
          clayRoof: rng() < 0.68,
        });
        placedBoxes.push(hBox);
      }
    }
  }

  const ruralExclusions: ExclusionZone[] = [];
  const ruralTrees: ExtraTreeSpot[] = [];
  if (hasBtHighway) {
    const villageZ = btOff[2];
    const groundY = (x: number, z: number) => Math.max(-0.06, getTerrainHeight(x - btOff[0], z - villageZ));
    const addParkWalk = (x: number, z: number, width: number, depth: number): void => {
      const geo = new THREE.PlaneGeometry(width, depth, Math.ceil(width / 2), Math.ceil(depth / 2));
      geo.rotateX(-Math.PI / 2).translate(x, 0, z);
      const points = geo.attributes.position;
      for (let i = 0; i < points.count; i++) {
        points.setY(i, groundY(points.getX(i), points.getZ(i)) + 0.09);
      }
      geo.computeVertexNormals();
      disposables.push(geo);
      const walk = new THREE.Mesh(geo, pbr.urbanSidewalk);
      walk.receiveShadow = true;
      lockStatic(walk);
      root.add(walk);
      ruralExclusions.push(fromCenterSize(x, z, width, depth));
    };

    // Praça com passeio em volta e acesso pela abertura existente junto à rodovia.
    addParkWalk(-35, villageZ + 34.7, 2.4, 14.6);
    addParkWalk(-13, villageZ + 43, 74, 2.6);
    addParkWalk(-49, villageZ + 58, 2.4, 28);
    addParkWalk(23, villageZ + 58, 2.4, 28);
    addParkWalk(-13, villageZ + 73, 96, 2.6);
    addParkWalk(-13, villageZ + 58, 2.4, 28);

    for (let i = 0; i < 7; i++) {
      const x = -58 + i * 14;
      const z = villageZ + 85 + (i % 2) * 1.5;
      const w = 7.6 + (i % 3) * 0.6;
      const d = 8.4;
      let lowest = Infinity;
      let highest = -Infinity;
      for (const dx of [-w / 2, 0, w / 2]) {
        for (const dz of [-d / 2, 0, d / 2]) {
          const y = groundY(x + dx, z + dz);
          lowest = Math.min(lowest, y);
          highest = Math.max(highest, y);
        }
      }
      const baseY = highest + 0.16;
      const foundationBottom = lowest - 0.18;
      houses.push({ x, z, w, h: 3.1 + (i % 3) * 0.19, d, baseY, rotY: Math.PI,
        style: (i % 3) as HouseEntry['style'], clayRoof: i !== 5 });
      ruralExclusions.push(fromCenterSize(x, z, w + 1.6, d + 1.6));
      const foundation = new THREE.Mesh(unitBoxGeo, pbr.concrete);
      foundation.position.set(x, (baseY + foundationBottom) / 2, z);
      foundation.scale.set(w + 0.3, baseY - foundationBottom, d + 0.3);
      lockStatic(foundation);
      root.add(foundation);
      const walkEnd = z - d / 2;
      const walkStart = villageZ + 74.3;
      addParkWalk(x, (walkEnd + walkStart) / 2, 1.35, walkEnd - walkStart);
    }

    const planting = [
      [-43, 49], [-29, 49], [-20, 48], [-5, 48], [6, 49], [17, 49],
      [-44, 62], [-35, 59], [-24, 65], [-5, 64], [6, 58], [16, 63],
      [-59, 49], [-61, 62], [33, 49], [36, 61], [-48, 96], [-21, 99], [8, 97], [31, 95],
    ];
    planting.forEach(([x, localZ], i) => {
      const z = villageZ + localZ;
      ruralTrees.push({ x, z, y: groundY(x, z), scale: 0.91 + (i % 4) * 0.1,
        tintHex: i === 2 || i === 9 ? 0xe6b422 : undefined });
    });

    for (const x of [-25, -8, 8]) {
      const z = villageZ + 71;
      const y = groundY(x, z);
      for (const [dx, dy, width, height, depth, material] of [
        [0, 0.49, 1.9, 0.12, 0.52, pbr.woodPole],
        [-0.62, 0.22, 0.16, 0.44, 0.4, pbr.concreteDark],
        [0.62, 0.22, 0.16, 0.44, 0.4, pbr.concreteDark],
      ] as const) {
        const part = new THREE.Mesh(unitBoxGeo, material);
        part.position.set(x + dx, y + dy, z);
        part.scale.set(width, height, depth);
        lockStatic(part);
        root.add(part);
      }
      ruralExclusions.push(fromCenterSize(x, z, 2.4, 1.2));
    }
  }

  if (condoRects.length > 0) {
    root.add(buildCondominiumWalls(pbr, condoRects, disposables));
  }

  // =========================================================================
  // 5. INSTANCING DE CASAS, TELHADOS E PRÉDIOS (MESMOS ASSETS DE MT / AT)
  // =========================================================================
  const facadeMats = [pbr.houseFacadeA, pbr.houseFacadeB, pbr.houseFacadeC];
  const dummy = new THREE.Object3D();

  ([0, 1, 2] as const).forEach((st) => {
    const subset = houses.filter((h) => h.style === st);
    if (subset.length === 0) return;
    const mesh = new THREE.InstancedMesh(unitBoxGeo, facadeMats[st], subset.length);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    subset.forEach((h, idx) => {
      dummy.position.set(h.x, h.h * 0.5 + (h.baseY ?? 0.08), h.z);
      dummy.rotation.set(0, h.rotY, 0);
      dummy.scale.set(h.w, h.h, h.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.computeBoundingSphere();
    lockStatic(mesh);
    root.add(mesh);
  });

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
      dummy.position.set(h.x, h.h + (h.baseY ?? 0.08), h.z);
      dummy.rotation.set(0, h.rotY, 0);
      dummy.scale.set(h.w * 1.04, 2.1 + (h.w - 6.2) * 0.2, h.d * 1.04);
      dummy.updateMatrix();
      roofMesh.setMatrixAt(idx, dummy.matrix);
    });
    roofMesh.computeBoundingSphere();
    lockStatic(roofMesh);
    root.add(roofMesh);
  });

  [false, true].forEach((isComm) => {
    const subset = buildings.filter((b) => b.commercial === isComm);
    if (subset.length === 0) return;
    const mesh = new THREE.InstancedMesh(
      unitBoxGeo,
      isComm ? pbr.skylineFacadeB : pbr.skylineFacadeA,
      subset.length
    );
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    subset.forEach((b, idx) => {
      dummy.position.set(b.x, b.h * 0.5 + 0.08, b.z);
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

  if (buildings.length > 0) {
    const pentMesh = new THREE.InstancedMesh(unitBoxGeo, pbr.concrete, buildings.length);
    pentMesh.castShadow = false;
    buildings.forEach((b, idx) => {
      dummy.position.set(b.x, b.h + 1.38, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.w * 0.42, 2.6, b.d * 0.42);
      dummy.updateMatrix();
      pentMesh.setMatrixAt(idx, dummy.matrix);
    });
    pentMesh.computeBoundingSphere();
    lockStatic(pentMesh);
    root.add(pentMesh);
  }

  // =========================================================================
  // 6. POSTES DE ILUMINAÇÃO NO MIOLO URBANO + AO LONGO DAS 2 RODOVIAS PARA A BT
  // =========================================================================
  const poleCoords: Array<[number, number, number]> = [];
  for (let x = -72; x <= 72; x += 24) {
    if (Math.abs(x) < 8 || Math.abs(x - 56) < 8 || Math.abs(x + 56) < 8) continue;
    poleCoords.push([x, 168.8, -Math.PI / 2]);
    poleCoords.push([x + 12, 180.4, Math.PI / 2]);
    poleCoords.push([x, 85.8, -Math.PI / 2]);
    poleCoords.push([x, 42.6, -Math.PI / 2]);
  }
  for (let z = 34; z >= -185; z -= 36) {
    poleCoords.push([-10.5, z, 0]);
  }
  if (hasBtHighway) {
    for (const [curve, fromStart] of [[westConnector, true], [eastConnector, false]] as const) {
      const length = curve.getLength();
      const side = fromStart ? -1 : 1;
      for (let distance = 15; distance < length - 32; distance += 36) {
        const t = fromStart ? distance / length : 1 - distance / length;
        const point = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t);
        const nx = -tangent.z * side;
        const nz = tangent.x * side;
        const offset = HIGHWAY_SHOULDER_OUTER + 1.6;
        poleCoords.push([point.x + nx * offset, point.z + nz * offset, Math.atan2(nz, -nx)]);
      }
    }
  }
  root.add(buildUrbanStreetProps(pbr, poleCoords, disposables));

  // =========================================================================
  // 7. ÁRVORES ORIGINAIS DA BT NAS MARGENS DAS 2 RODOVIAS RURAIS (Z < 42)
  // =========================================================================
  const treeSpots = ruralTrees;
  const tryPushTree = (tx: number, tz: number, scale: number, tintHex?: number) => {
    if (isPointInExclusionZones(tx, tz, exclusionZones, 2.2)) return;
    const tBox = fromCenterSize(tx, tz, 4.5, 4.5);
    if (roadBoxes.some((rb) => boxesOverlap(tBox, rb, 2.4))) return;
    if (placedBoxes.some((pb) => boxesOverlap(tBox, pb, 2.0))) return;
    treeSpots.push({
      x: tx,
      y: getUnifiedGroundY(tx, tz),
      z: tz,
      scale,
      tintHex,
    });
  };

  // Vegetação rural orgânica acompanhando as 2 rodovias entre a Perimetral Norte e a BT
  for (let z = 32; z >= -185; z -= 20) {
    tryPushTree(-178 - rng() * 16, z + (rng() - 0.5) * 8, 1.0 + rng() * 0.3);
    tryPushTree(-138 + rng() * 16, z + (rng() - 0.5) * 8, 0.95 + rng() * 0.3);
    tryPushTree(148 - rng() * 16, z + (rng() - 0.5) * 8, 1.0 + rng() * 0.3);
    tryPushTree(188 + rng() * 16, z + (rng() - 0.5) * 8, 0.95 + rng() * 0.3);
    tryPushTree(-24 - rng() * 20, z + (rng() - 0.5) * 10, 0.95 + rng() * 0.32);
    tryPushTree(18 + rng() * 20, z + (rng() - 0.5) * 10, 0.95 + rng() * 0.32);
  }

  // Cinturão verde natural (mesmas árvores da BT) emoldurando as bordas Sul, Oeste e Leste da cidade até as colinas
  const pushValleyTree = (tx: number, tz: number, sc: number) => {
    const tint = rng() < 0.07 ? (rng() < 0.55 ? 0xe6b422 : 0xb84a8c) : undefined;
    treeSpots.push({
      x: tx,
      y: getValleySurfaceY(tx, tz),
      z: tz,
      scale: sc,
      tintHex: tint,
    });
  };

  // Borda Sul (logo após Avenida Sul Z = 217 -> parque arborizado subindo suavemente para as colinas)
  for (let i = 0; i < 88; i++) {
    const tx = -330 + rng() * 680;
    const tz = 227 + rng() * 88;
    pushValleyTree(tx, tz, 0.95 + rng() * 0.45);
  }
  // Borda Oeste (logo após Perimetral Oeste X = -309)
  for (let i = 0; i < 36; i++) {
    const tx = -395 + rng() * 76;
    const tz = 38 + rng() * 210;
    pushValleyTree(tx, tz, 0.95 + rng() * 0.42);
  }
  // Borda Leste (logo após Perimetral Leste X = +329)
  for (let i = 0; i < 36; i++) {
    const tx = 338 + rng() * 76;
    const tz = 38 + rng() * 210;
    pushValleyTree(tx, tz, 0.95 + rng() * 0.42);
  }

  const landscapeRng = createRng(4268);
  const plantTree = (x: number, z: number, y: number, scale: number): void => {
    if (treeSpots.some((tree) => (tree.x - x) ** 2 + (tree.z - z) ** 2 < 5.5 ** 2)) return;
    const tintHex = landscapeRng() < 0.085 ? 0xe6b422 : undefined;
    treeSpots.push({ x, z, y, scale, tintHex });
  };

  for (const [x, z, rx, rz] of valleyHills) {
    for (let n = 0; n < 46; n++) {
      const angle = landscapeRng() * Math.PI * 2;
      const radius = 0.18 + Math.sqrt(landscapeRng()) * 0.72;
      const tx = x + Math.cos(angle) * radius * rx;
      const tz = z + Math.sin(angle) * radius * rz;
      plantTree(tx, tz, getValleySurfaceY(tx, tz), 0.85 + landscapeRng() * 0.66);
    }
  }

  if (hasBtHighway) {
    // Clareiras entre os bosques preservam a leitura da vila e das torres do outro lado do vale.
    for (const [cx, cz, rx, rz] of [
      [-94, -119, 24, 18], [-61, -71, 19, 26], [-98, -20, 24, 27],
      [67, -117, 21, 24], [88, -64, 24, 22], [27, -22, 18, 28],
    ] as const) {
      for (let i = 0; i < 18; i++) {
        const angle = landscapeRng() * Math.PI * 2;
        const radius = Math.sqrt(landscapeRng());
        const x = cx + Math.cos(angle) * rx * radius;
        const z = cz + Math.sin(angle) * rz * radius;
        plantTree(x, z, Math.max(getUnifiedGroundY(x, z), getValleySurfaceY(x, z)),
          0.92 + landscapeRng() * 0.46);
      }
    }

    // Bosques descontínuos acompanham os acessos, mantendo o acostamento aberto.
    const position = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    for (const curve of [westConnector, eastConnector]) {
      const length = curve.getLength();
      for (let distance = 18; distance < length - 17; distance += 22) {
        const t = distance / length;
        curve.getPointAt(t, position);
        curve.getTangentAt(t, tangent);
        for (const side of [-1, 1]) {
          for (let i = 0; i < 5; i++) {
            const across = side * (18 + landscapeRng() * 33);
            const along = (landscapeRng() - 0.5) * 25;
            const x = position.x - tangent.z * across + tangent.x * along;
            const z = position.z + tangent.x * across + tangent.z * along;
            const localX = x - btOff[0];
            const localZ = z - btOff[2];
            if (z > 33 || getRuralConnectorDistance(localX, localZ) < 14 ||
                Math.abs(localZ - getHighwayCenterZ(localX)) < 15) continue;
            plantTree(x, z, Math.max(getUnifiedGroundY(x, z), getValleySurfaceY(x, z)),
              0.82 + landscapeRng() * 0.53);
          }
        }
      }
    }
  }

  const point = new THREE.Vector3();
  const front = new THREE.Vector3();
  const back = new THREE.Vector3();
  const routeDummy = new THREE.Object3D();

  const samplePose = (route: typeof convoyRoute, distance: number): number => {
    route.pointAt(distance, point);
    route.pointAt(distance + 0.5, front);
    route.pointAt(distance - 0.5, back);
    return Math.atan2(front.x - back.x, front.z - back.z);
  };

  const moveUrbanPatrol = (index: number, distance: number, elapsed: number, distanceTraveled: number): void => {
    const progress = THREE.MathUtils.euclideanModulo(distance, patrolLength);
    const yaw = longPatrolRoute && progress >= shortPatrolRoute.length
      ? samplePose(longPatrolRoute, progress - shortPatrolRoute.length)
      : samplePose(shortPatrolRoute, progress);
    vtrFleet.move(index, point.x, point.y, point.z, yaw, elapsed, distanceTraveled);
  };

  const updateFixedRouteTraffic = (elapsed: number, deltaSeconds: number) => {
    const dt = Math.min(deltaSeconds, 0.12);
    const ringStep = 11 * dt;
    const patrolStep = 5.4 * dt;
    for (let direction = 0; direction < ringTraffic.length; direction++) {
      const traffic = ringTraffic[direction];
      const spacing = traffic.route.length / slotsPerDirection;
      traffic.distance = (traffic.distance + ringStep) % traffic.route.length;
      let vtr = direction * patrolSlots.length;
      let car = direction * carsPerDirection;
      for (let slot = 0; slot < slotsPerDirection; slot++) {
        const yaw = samplePose(traffic.route, traffic.distance + slot * spacing);
        if (patrolSlots.includes(slot)) {
          vtrFleet.move(vtr++, point.x, point.y, point.z, yaw, elapsed, ringStep);
          continue;
        }
        routeDummy.position.set(point.x, point.y + 0.28, point.z);
        routeDummy.rotation.y = yaw;
        routeDummy.updateMatrix();
        routeBodies.setMatrixAt(car, routeDummy.matrix);

        routeDummy.position.y = point.y + 0.81;
        routeDummy.updateMatrix();
        routeCabins.setMatrixAt(car, routeDummy.matrix);

        routeDummy.position.y = point.y + 0.002;
        routeDummy.updateMatrix();
        routeShadows.setMatrixAt(car++, routeDummy.matrix);
      }
    }

    convoyDistance = (convoyDistance + patrolStep) % convoyRoute.length;
    for (let index = 0; index < 2; index++) {
      const yaw = samplePose(convoyRoute, convoyDistance + index * 22);
      vtrFleet.move(convoyStart + index, point.x, point.y, point.z, yaw, elapsed, patrolStep);
    }
    patrolDistance = (patrolDistance + patrolStep) % patrolLength;
    // As viaturas usam o mesmo sentido, com distância entre os dois grupos.
    for (let index = 0; index < 3; index++) {
      moveUrbanPatrol(gatewayStart + index, patrolDistance - index * 12, elapsed, patrolStep);
      moveUrbanPatrol(repeaterStart + index, patrolDistance - 52 - index * 18, elapsed, patrolStep);
    }

    vtrFleet.update(elapsed);
    routeBodies.instanceMatrix.needsUpdate = true;
    routeCabins.instanceMatrix.needsUpdate = true;
    routeShadows.instanceMatrix.needsUpdate = true;
  };
  updateFixedRouteTraffic(0, 0);

  return {
    group: root,
    treeSpots,
    ruralExclusions,
    vtrAgents: vtrFleet.agents,
    exclusionZones,
    update(elapsedSeconds: number, deltaSeconds: number) {
      updateFixedRouteTraffic(elapsedSeconds, deltaSeconds);
    },
    dispose() {
      root.remove(vtrFleet.group);
      vtrFleet.dispose();
      root.traverse((object) => {
        if (object instanceof THREE.InstancedMesh) object.dispose();
      });
      disposables.forEach((d) => d.dispose());
    },
  };
}
