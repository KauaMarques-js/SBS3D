import * as THREE from 'three';
import { PBRLibrary } from '../materials/pbrLibrary';
import { TIER_WORLD_OFFSETS } from '../presets/siteConfig';
import { buildCityTrafficRoute, sampleCityTrafficRoute } from '../systems/CityTrafficRoute';
import { VtrAgent, VtrSpec, createVtrFleet } from '../systems/VtrFleet';
import { SISPEN_PRISON_BOUNDS } from './ComandoRegional';
import {
  HIGHWAY_SHOULDER_OUTER, JOINED_HIGHWAY_END_X, NORTH_BELT_Z,
  eastRuralConnector, getHighwayCenterZ, westRuralConnector,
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
  vtrAgents: readonly VtrAgent[];
  exclusionZones: ExclusionZone[];
  isRepeaterPathBlocked(from: THREE.Vector3, to: THREE.Vector3): boolean;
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
 * - Colinas suaves de cerrado (até ~34 m) emoldurando as bordas externas para limitar o mapa de forma natural.
 */
export function getValleyElevation(wx: number, wz: number): number {
  const dx = Math.max(0, -332 - wx, wx - 352);
  const dz = Math.max(0, -420 - wz, wz - 234);
  const dOut = Math.hypot(dx, dz);
  if (dOut <= 0.001) return 0;
  const ramp = THREE.MathUtils.smoothstep(dOut, 0, 175);
  const ridge =
    0.65 +
    0.35 * Math.sin(wx * 0.011 + 0.6) * Math.cos(wz * 0.012 - 0.4) +
    0.18 * Math.sin((wx + wz) * 0.019);
  return ramp * 34.0 * Math.max(0.35, ridge);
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
export function buildCityConnectorInfill(pbr: PBRLibrary, hasBtHighway: boolean, hasBtFacility: boolean): CityConnectorInfillResult {
  const root = new THREE.Group();
  root.name = 'UnifiedCityConnectorInfill';
  const disposables: Array<{ dispose(): void }> = [];
  const rng = createRng(7331);

  const btOff = TIER_WORLD_OFFSETS.BT;
  const atOff = TIER_WORLD_OFFSETS.AT;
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
    { id: 'PM-01', force: 'PM_CR', radioMode: 'TMO', role: 'TMO', pairGroupId: 'PM-01' },
    { id: 'CB-01', force: 'CBMT', radioMode: 'TMO', role: 'TMO', pairGroupId: 'CB-01' },
    { id: 'PP-01', force: 'SISPEN', radioMode: 'TMO', role: 'TMO', pairGroupId: 'PP-01' },
    { id: 'PM-02', force: 'PM_CR', radioMode: 'TMO', role: 'TMO', pairGroupId: 'PM-02' },
    { id: 'CB-02', force: 'CBMT', radioMode: 'DMO', role: 'DMO_PAIR', pairGroupId: 'COMBOIO' },
    { id: 'CB-03', force: 'CBMT', radioMode: 'DMO', role: 'DMO_PAIR', pairGroupId: 'COMBOIO' },
    { id: 'PM-03', force: 'PM_CR', radioMode: 'REPEATER', role: 'REPEATER_END', pairGroupId: 'QUADRA' },
    { id: 'CB-04', force: 'CBMT', radioMode: 'REPEATER', role: 'REPEATER_HUB', pairGroupId: 'QUADRA' },
    { id: 'PM-04', force: 'PM_CR', radioMode: 'REPEATER', role: 'REPEATER_END', pairGroupId: 'QUADRA' },
    { id: 'PP-02', force: 'SISPEN', radioMode: 'GATEWAY', role: 'GATEWAY_HUB', pairGroupId: 'PATIO' },
    { id: 'PP-03', force: 'SISPEN', radioMode: 'GATEWAY', role: 'GATEWAY_END', pairGroupId: 'PATIO' },
    { id: 'PP-04', force: 'SISPEN', radioMode: 'GATEWAY', role: 'GATEWAY_END', pairGroupId: 'PATIO' },
  ];
  const vtrFleet = createVtrFleet(pbr, vtrSpecs);
  root.add(vtrFleet.group);
  const ringTraffic = ([1, -1] as const).map((direction, index) => ({
    route: sampleCityTrafficRoute(buildCityTrafficRoute(centerlines, direction)),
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
  const convoyRoute = sampleCityTrafficRoute(buildCityTrafficRoute(convoyRoads, hasBtHighway ? 1 : -1));
  let convoyDistance = 0;
  const carsPerDirection = 8;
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
  const treeSpots: ExtraTreeSpot[] = [];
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
      y: getValleyElevation(tx, tz) - 0.05,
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

  const repeaterCorners = [
    new THREE.Vector3(-56, 0, 174.6),
    new THREE.Vector3(-56, 0, 135.5),
    new THREE.Vector3(0, 0, 135.5),
    new THREE.Vector3(0, 0, 174.6),
  ];
  const repeaterRoads = repeaterCorners.map((corner, index) =>
    new THREE.LineCurve3(corner, repeaterCorners[(index + 1) % repeaterCorners.length])
  );
  const repeaterRoute = sampleCityTrafficRoute(buildCityTrafficRoute(repeaterRoads, 1));
  let repeaterDistance = 24;
  const repeaterObstacles = placedBoxes
    .filter((box) => box.xMin >= -56 && box.xMax <= 0 && box.zMin >= 135.5 && box.zMax <= 174.6)
    .map((box) => new THREE.Box3(new THREE.Vector3(box.xMin, 0, box.zMin), new THREE.Vector3(box.xMax, 3.2, box.zMax)));
  const repeaterRay = new THREE.Ray();
  const repeaterHit = new THREE.Vector3();

  // O corredor do Gateway é estreito. As viaturas operam nos pontos de rádio do pátio.
  const prisonCenterX = (SISPEN_PRISON_BOUNDS.xMin + 1 + SISPEN_PRISON_BOUNDS.xMax - 0.8) * 0.5;
  const gatewayY = hasBtFacility ? Math.max(0, getTerrainHeight(prisonCenterX, -23)) + 0.07 : 0.08;
  const gatewayPositions = hasBtFacility
    ? [
      { x: btOff[0] + 8.9, z: btOff[2] - 30.8, yaw: -Math.PI / 2 },
      { x: btOff[0] + 17.6, z: btOff[2] - 30.8, yaw: -Math.PI / 2 },
      { x: btOff[0] + 26.3, z: btOff[2] - 30.8, yaw: -Math.PI / 2 },
    ]
    : [
      { x: atOff[0] + 86.1, z: 123, yaw: 0 },
      { x: atOff[0] + 86.1, z: 114, yaw: 0 },
      { x: atOff[0] + 86.1, z: 105, yaw: 0 },
    ];
  const point = new THREE.Vector3();
  const front = new THREE.Vector3();
  const back = new THREE.Vector3();
  const routeDummy = new THREE.Object3D();

  const samplePose = (route: typeof convoyRoute, distance: number): number => {
    route.pointAt(distance, point);
    route.pointAt(distance + 0.5, front);
    route.pointAt(distance - 0.5, back);
    point.y = getUnifiedGroundY(point.x, point.z) + 0.1;
    return Math.atan2(front.x - back.x, front.z - back.z);
  };

  const updateFixedRouteTraffic = (elapsed: number, deltaSeconds: number) => {
    const dt = Math.min(deltaSeconds, 0.12);
    for (let direction = 0; direction < ringTraffic.length; direction++) {
      const traffic = ringTraffic[direction];
      const spacing = traffic.route.length / (carsPerDirection + 2);
      traffic.distance = (traffic.distance + 11 * dt) % traffic.route.length;
      for (let slot = 0; slot < carsPerDirection + 2; slot++) {
        const yaw = samplePose(traffic.route, traffic.distance + slot * spacing);
        if (slot === 0 || slot === 5) {
          const index = direction * 2 + Number(slot === 5);
          vtrFleet.move(index, point.x, point.y, point.z, yaw, elapsed);
          continue;
        }
        const car = direction * carsPerDirection + slot - (slot < 5 ? 1 : 2);
        routeDummy.position.set(point.x, point.y + 0.44, point.z);
        routeDummy.rotation.y = yaw;
        routeDummy.updateMatrix();
        routeBodies.setMatrixAt(car, routeDummy.matrix);

        routeDummy.position.y = point.y + 0.94;
        routeDummy.updateMatrix();
        routeCabins.setMatrixAt(car, routeDummy.matrix);

        routeDummy.position.y = point.y + 0.04;
        routeDummy.updateMatrix();
        routeShadows.setMatrixAt(car, routeDummy.matrix);
      }
    }

    convoyDistance = (convoyDistance + 5.4 * dt) % convoyRoute.length;
    for (let index = 0; index < 2; index++) {
      const yaw = samplePose(convoyRoute, convoyDistance + index * 22);
      vtrFleet.move(index + 4, point.x, point.y, point.z, yaw, elapsed);
    }
    repeaterDistance = (repeaterDistance + 5.4 * dt) % repeaterRoute.length;
    for (let index = 0; index < 3; index++) {
      const yaw = samplePose(repeaterRoute, repeaterDistance + index * 18);
      vtrFleet.move(index + 6, point.x, point.y, point.z, yaw, elapsed);

      const gateway = gatewayPositions[index];
      vtrFleet.move(index + 9, gateway.x, gatewayY, gateway.z, gateway.yaw, elapsed);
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
    vtrAgents: vtrFleet.agents,
    exclusionZones,
    isRepeaterPathBlocked(from, to) {
      repeaterRay.origin.copy(from);
      repeaterRay.direction.subVectors(to, from);
      const distanceSquared = repeaterRay.direction.lengthSq();
      repeaterRay.direction.normalize();
      for (const obstacle of repeaterObstacles) {
        if (repeaterRay.intersectBox(obstacle, repeaterHit) &&
            from.distanceToSquared(repeaterHit) < distanceSquared) return true;
      }
      return false;
    },
    update(elapsedSeconds: number, deltaSeconds: number) {
      updateFixedRouteTraffic(elapsedSeconds, deltaSeconds);
    },
    dispose() {
      vtrFleet.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}
