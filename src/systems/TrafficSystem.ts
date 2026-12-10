import * as THREE from 'three';
import { getHighwayCenterZ } from '../environment/RuralHighway';
import { getTerrainHeight } from '../environment/TerrainAndYard';
import { PBRLibrary } from '../materials/pbrLibrary';
import {
  EnvironmentPreset,
  SecurityForce,
  SiteTier,
  getCurrentSecurityForce,
  hasRuralHighway,
} from '../presets/siteConfig';

export interface VtrAgent {
  readonly id: number;
  readonly position: THREE.Vector3;
  readonly roofHeight: number;
}

export interface TrafficSystem {
  group: THREE.Group;
  getVtrAgents(): readonly VtrAgent[];
  update(elapsedSeconds: number, deltaSeconds: number): void;
  dispose(): void;
}

interface LaneRunner {
  /** 'highway' segue getHighwayCenterZ; 'lineX' corre em X fixo Z; 'lineZ' corre em Z fixo X */
  kind: 'highway' | 'lineX' | 'lineZ';
  /** Identificador único da faixa física (mão única) para controle de distância */
  laneId: string;
  fixedCoord: number;
  minPos: number;
  maxPos: number;
  pos: number;
  /** Sentido fixo da faixa: +1 ou -1 (mão única estrita) */
  dir: 1 | -1;
  /** Velocidade de cruzeiro positiva (m/s) */
  maxSpeed: number;
  /** Velocidade instantânea positiva (m/s) suavizada com frenagem e aceleração */
  curSpeed: number;
  /** Meia-extensão do veículo (m) para espaçamento exato para-choque a para-choque */
  halfLength: number;
  laneOffset: number;
}

interface VtrVisual {
  agent: VtrAgent;
  runner: LaneRunner;
  root: THREE.Group;
  redMat: THREE.MeshStandardMaterial;
  blueMat: THREE.MeshStandardMaterial;
  phase: number;
}

function makeRunner(
  kind: LaneRunner['kind'],
  fixedCoord: number,
  laneOffset: number,
  minPos: number,
  maxPos: number,
  pos: number,
  signedSpeed: number,
  halfLength: number
): LaneRunner {
  const dir: 1 | -1 = signedSpeed >= 0 ? 1 : -1;
  const maxSpeed = Math.abs(signedSpeed);
  const laneKeyCoord = kind === 'highway' ? laneOffset.toFixed(2) : fixedCoord.toFixed(2);
  return {
    kind,
    laneId: `${kind}:${laneKeyCoord}:${dir}`,
    fixedCoord,
    minPos,
    maxPos,
    pos,
    dir,
    maxSpeed,
    curSpeed: maxSpeed,
    halfLength,
    laneOffset,
  };
}

/**
 * Sistema de Tráfego Leve reaproveitável para BT, MT e AT (zero alocações no loop update):
 * - Mão única estrita por faixa (regra de mão direita brasileira: +X no lado +Z, -X no lado -Z; +Z no lado -X, -Z no lado +X)
 * - Controle de distância para-choque a para-choque (car-following) na mesma faixa (zero colisões traseiras)
 * - Semáforo virtual sincronizado de 2 fases + tempo de limpeza nos cruzamentos urbanos (zero colisões transversais)
 */
export function buildTrafficSystem(
  pbr: PBRLibrary,
  tier: SiteTier,
  envPreset: EnvironmentPreset,
  force: SecurityForce = getCurrentSecurityForce(),
  worldOffset: readonly [number, number, number] = [0, 0, 0]
): TrafficSystem {
  const [wox, woy, woz] = worldOffset;
  const root = new THREE.Group();
  root.name = `TrafficSystem_${tier}_${force}`;

  const disposables: Array<{ dispose(): void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // No modo BT puro 'campo-aberto' (sem rodovia), não gera tráfego
  const hasRoad = tier !== 'BT' || hasRuralHighway(envPreset);
  if (!hasRoad) {
    return {
      group: root,
      getVtrAgents: () => [],
      update() { },
      dispose() { },
    };
  }

  const carRunners: LaneRunner[] = [];
  const busRunners: LaneRunner[] = [];
  const vtrRunners: LaneRunner[] = [];

  // Coordenadas dos cruzamentos urbanos (vazias na BT rodoviária)
  let crossXs: number[] = [];
  let crossZs: number[] = [];
  let intersectionBoxHalf = 0;

  const CAR_HALF_LEN = 2.15;
  const VTR_HALF_LEN = 2.48;
  const BUS_HALF_LEN = 4.95;

  if (tier === 'BT') {
    // Rodovia rural de pista simples (mão direita: +X em laneOffset +1.95; contramão -X em -1.95)
    // Todos os veículos da mesma faixa compartilham velocidade e sentido únicos!
    carRunners.push(
      // Sentido +X (mão direita, lado externo +Z)
      makeRunner('highway', 0, 1.95, -165, 165, -135, 13.5, CAR_HALF_LEN),
      makeRunner('highway', 0, 1.95, -165, 165, 55, 13.5, CAR_HALF_LEN),
      // Sentido -X (contramão / sentido oposto, lado interno -Z junto à SBS)
      makeRunner('highway', 0, -1.95, -165, 165, 125, -14.0, CAR_HALF_LEN),
      makeRunner('highway', 0, -1.95, -165, 165, -45, -14.0, CAR_HALF_LEN)
    );
    // VTR trafega na mão certa (+X em +1.95) respeitando exatamente o fluxo da faixa
    vtrRunners.push(
      makeRunner('highway', 0, 1.95, -165, 165, -35, 13.5, VTR_HALF_LEN)
    );
  } else if (tier === 'MT') {
    // Bairro Metropolitano (ruas de 2 faixas com mão direita brasileira + cruzamentos sincronizados)
    // Limites exatos do anel viário fechado: X in [-110, 134], Z in [-103, 58] (zero carro na grama!)
    crossXs = [-20.5, 38.5];
    crossZs = [19.5, -19.5];
    intersectionBoxHalf = 6.3;

    carRunners.push(
      // Avenida frontal (z = 19.5): +X na faixa +Z (21.8) | -X na faixa -Z (17.2)
      makeRunner('lineX', 21.8, 0, -106, 130, -90, 9.4, CAR_HALF_LEN),
      makeRunner('lineX', 21.8, 0, -106, 130, 12, 9.4, CAR_HALF_LEN),
      makeRunner('lineX', 17.2, 0, -106, 130, 108, -9.4, CAR_HALF_LEN),
      makeRunner('lineX', 17.2, 0, -106, 130, -62, -9.4, CAR_HALF_LEN),
      // Rua traseira (z = -19.5): +X em -17.5 | -X em -21.5
      makeRunner('lineX', -17.5, 0, -106, 130, -58, 8.8, CAR_HALF_LEN),
      makeRunner('lineX', -21.5, 0, -106, 130, 76, -8.8, CAR_HALF_LEN),
      // Rua transversal oeste (x = -20.5): +Z em -22.6 | -Z em -18.4
      makeRunner('lineZ', -22.6, 0, -101, 56, -64, 8.5, CAR_HALF_LEN),
      makeRunner('lineZ', -18.4, 0, -101, 56, 34, -8.5, CAR_HALF_LEN),
      // Rua transversal leste (x = 38.5): +Z em 36.4 | -Z em 40.6
      makeRunner('lineZ', 36.4, 0, -101, 56, 32, 8.5, CAR_HALF_LEN),
      makeRunner('lineZ', 40.6, 0, -101, 56, -56, -8.5, CAR_HALF_LEN)
    );

    // 1 VTR patrulhando na faixa -X (z = 17.2, rente à SBS e ao CR) no sentido correto da via
    vtrRunners.push(
      makeRunner('lineX', 17.2, 0, -106, 130, 16, -9.4, VTR_HALF_LEN)
    );
  } else {
    // AT: Centro Metropolitano — maior movimento em todas as avenidas dentro do anel viário fechado
    // Limites estritos com folga de para-choque: X in [-130, 126], Z in [-101, 56] (zero veículo na grama!)
    crossXs = [-72.0, -21.0, 38.8, 88.0];
    crossZs = [-64.0, -19.5, 19.8, 62.0];
    intersectionBoxHalf = 6.2;

    carRunners.push(
      // Avenida frontal (z = 19.8): 4 faixas movimentadas
      makeRunner('lineX', 21.3, 0, -130, 126, -114, 12.2, CAR_HALF_LEN),
      makeRunner('lineX', 21.3, 0, -130, 126, -46, 12.2, CAR_HALF_LEN),
      makeRunner('lineX', 21.3, 0, -130, 126, 62, 12.2, CAR_HALF_LEN),

      makeRunner('lineX', 24.0, 0, -130, 126, -118, 9.8, CAR_HALF_LEN),
      makeRunner('lineX', 24.0, 0, -130, 126, 10, 9.8, CAR_HALF_LEN),
      makeRunner('lineX', 24.0, 0, -130, 126, 100, 9.8, CAR_HALF_LEN),

      makeRunner('lineX', 18.3, 0, -130, 126, 114, -12.2, CAR_HALF_LEN),
      makeRunner('lineX', 18.3, 0, -130, 126, 12, -12.2, CAR_HALF_LEN),
      makeRunner('lineX', 18.3, 0, -130, 126, -96, -12.2, CAR_HALF_LEN),

      makeRunner('lineX', 15.6, 0, -130, 126, 106, -9.8, CAR_HALF_LEN),
      makeRunner('lineX', 15.6, 0, -130, 126, -6, -9.8, CAR_HALF_LEN),
      makeRunner('lineX', 15.6, 0, -130, 126, -104, -9.8, CAR_HALF_LEN),

      // Avenida paralela traseira (z = -19.5): +X em -17.1 | -X em -21.9
      makeRunner('lineX', -17.1, 0, -130, 126, -112, 10.8, CAR_HALF_LEN),
      makeRunner('lineX', -17.1, 0, -130, 126, -4, 10.8, CAR_HALF_LEN),
      makeRunner('lineX', -17.1, 0, -130, 126, 98, 10.8, CAR_HALF_LEN),
      makeRunner('lineX', -21.9, 0, -130, 126, 110, -10.8, CAR_HALF_LEN),
      makeRunner('lineX', -21.9, 0, -130, 126, 6, -10.8, CAR_HALF_LEN),
      makeRunner('lineX', -21.9, 0, -130, 126, -100, -10.8, CAR_HALF_LEN),

      // Avenida transversal oeste (x = -21.0): +Z em -23.5 | -Z em -18.5
      makeRunner('lineZ', -23.5, 0, -101, 56, -90, 10.0, CAR_HALF_LEN),
      makeRunner('lineZ', -23.5, 0, -101, 56, -32, 10.0, CAR_HALF_LEN),
      makeRunner('lineZ', -23.5, 0, -101, 56, 34, 10.0, CAR_HALF_LEN),
      makeRunner('lineZ', -18.5, 0, -101, 56, 44, -10.4, CAR_HALF_LEN),
      makeRunner('lineZ', -18.5, 0, -101, 56, -14, -10.4, CAR_HALF_LEN),
      makeRunner('lineZ', -18.5, 0, -101, 56, -80, -10.4, CAR_HALF_LEN),

      // Avenida transversal leste (x = 38.8): +Z em 36.3 | -Z em 41.3
      makeRunner('lineZ', 36.3, 0, -101, 56, -88, 10.4, CAR_HALF_LEN),
      makeRunner('lineZ', 36.3, 0, -101, 56, -28, 10.4, CAR_HALF_LEN),
      makeRunner('lineZ', 36.3, 0, -101, 56, 38, 10.4, CAR_HALF_LEN),
      makeRunner('lineZ', 41.3, 0, -101, 56, 42, -10.4, CAR_HALF_LEN),
      makeRunner('lineZ', 41.3, 0, -101, 56, -18, -10.4, CAR_HALF_LEN),
      makeRunner('lineZ', 41.3, 0, -101, 56, -78, -10.4, CAR_HALF_LEN),

      // Avenidas externas (sul z = 62.0, norte z = -64.0, oeste x = -72.0, leste x = 88.0)
      makeRunner('lineX', 64.2, 0, -130, 126, -100, 10.2, CAR_HALF_LEN),
      makeRunner('lineX', 64.2, 0, -130, 126, 56, 10.2, CAR_HALF_LEN),
      makeRunner('lineX', 59.8, 0, -130, 126, 100, -10.2, CAR_HALF_LEN),
      makeRunner('lineX', 59.8, 0, -130, 126, -48, -10.2, CAR_HALF_LEN),

      makeRunner('lineX', -61.8, 0, -130, 126, -102, 10.2, CAR_HALF_LEN),
      makeRunner('lineX', -61.8, 0, -130, 126, 60, 10.2, CAR_HALF_LEN),
      makeRunner('lineX', -66.2, 0, -130, 126, 104, -10.2, CAR_HALF_LEN),
      makeRunner('lineX', -66.2, 0, -130, 126, -46, -10.2, CAR_HALF_LEN),

      makeRunner('lineZ', -74.2, 0, -101, 56, -84, 9.6, CAR_HALF_LEN),
      makeRunner('lineZ', -74.2, 0, -101, 56, 22, 9.6, CAR_HALF_LEN),
      makeRunner('lineZ', -69.8, 0, -101, 56, 40, -9.6, CAR_HALF_LEN),
      makeRunner('lineZ', -69.8, 0, -101, 56, -40, -9.6, CAR_HALF_LEN),

      makeRunner('lineZ', 85.8, 0, -101, 56, -80, 9.6, CAR_HALF_LEN),
      makeRunner('lineZ', 85.8, 0, -101, 56, 24, 9.6, CAR_HALF_LEN),
      makeRunner('lineZ', 90.2, 0, -101, 56, 38, -9.6, CAR_HALF_LEN),
      makeRunner('lineZ', 90.2, 0, -101, 56, -38, -9.6, CAR_HALF_LEN)
    );

    // 4 Ônibus urbanos nas faixas da direita (espaçados para nunca travar cruzamentos)
    busRunners.push(
      makeRunner('lineX', 24.0, 0, -130, 126, -52, 9.8, BUS_HALF_LEN),
      makeRunner('lineX', 15.6, 0, -130, 126, 64, -9.8, BUS_HALF_LEN),
      makeRunner('lineX', -21.9, 0, -130, 126, -48, -10.8, BUS_HALF_LEN),
      makeRunner('lineX', 64.2, 0, -130, 126, -4, 10.2, BUS_HALF_LEN)
    );

    // 4 VTRs simultâneas em 4 faixas de mão única distintas
    vtrRunners.push(
      makeRunner('lineX', 21.3, 0, -130, 126, 8, 12.2, VTR_HALF_LEN),
      makeRunner('lineX', 18.3, 0, -130, 126, -44, -12.2, VTR_HALF_LEN),
      makeRunner('lineZ', -18.5, 0, -101, 56, -2, -10.4, VTR_HALF_LEN),
      makeRunner('lineZ', 36.3, 0, -101, 56, 4, 10.4, VTR_HALF_LEN)
    );
  }

  // Agrupa todos os veículos (carros + ônibus + VTRs) por faixa física única para controle de distância
  const allRunners: LaneRunner[] = [...carRunners, ...busRunners, ...vtrRunners];
  const laneGroupsMap = new Map<string, LaneRunner[]>();
  for (const r of allRunners) {
    let list = laneGroupsMap.get(r.laneId);
    if (!list) {
      list = [];
      laneGroupsMap.set(r.laneId, list);
    }
    list.push(r);
  }
  const laneGroups: LaneRunner[][] = Array.from(laneGroupsMap.values());

  // ===========================================================================
  // 1. CARROS CIVIS ULTRA LOW-POLY (InstancedMesh: corpo + cabine + sombra = 26 tris/carro)
  // ===========================================================================
  const carBodyGeo = trackGeo(new THREE.BoxGeometry(1.76, 0.56, 4.1));
  const carCabinGeo = trackGeo(new THREE.BoxGeometry(1.56, 0.52, 1.98));
  const carShadowGeo = trackGeo(new THREE.PlaneGeometry(2.4, 4.6));
  carShadowGeo.rotateX(-Math.PI / 2);

  const carCabinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2630,
      roughness: 0.24,
      metalness: 0.25,
      envMapIntensity: 0.65,
    })
  );

  const carBodiesMesh = new THREE.InstancedMesh(carBodyGeo, pbr.civilCarSide, carRunners.length);
  const carCabinsMesh = new THREE.InstancedMesh(carCabinGeo, carCabinMat, carRunners.length);
  const carShadowsMesh = new THREE.InstancedMesh(carShadowGeo, pbr.contactAORect, carRunners.length);
  carBodiesMesh.castShadow = false;
  carBodiesMesh.receiveShadow = true;
  carCabinsMesh.castShadow = false;
  carShadowsMesh.renderOrder = 3;
  carBodiesMesh.frustumCulled = false;
  carCabinsMesh.frustumCulled = false;
  carShadowsMesh.frustumCulled = false;

  const carPalette = [
    new THREE.Color(0xd8dce0), // Prata
    new THREE.Color(0xf0f2f4), // Branco
    new THREE.Color(0x4c545e), // Grafite
    new THREE.Color(0x2d4466), // Azul-marinho
    new THREE.Color(0x7c3430), // Vinho discreto
    new THREE.Color(0xb8aea0), // Bege-areia
    new THREE.Color(0x282c32), // Preto fosco
  ];
  carRunners.forEach((_, i) => {
    carBodiesMesh.setColorAt(i, carPalette[i % carPalette.length]);
  });
  root.add(carBodiesMesh, carCabinsMesh, carShadowsMesh);

  // ===========================================================================
  // 2. ÔNIBUS URBANOS ESTILIZADOS (InstancedMesh, exclusivo AT — 14 tris/ônibus)
  // ===========================================================================
  let busBodiesMesh: THREE.InstancedMesh | null = null;
  let busShadowsMesh: THREE.InstancedMesh | null = null;
  if (busRunners.length > 0) {
    const busGeo = trackGeo(new THREE.BoxGeometry(2.45, 2.75, 9.6));
    const busShadowGeo = trackGeo(new THREE.PlaneGeometry(3.2, 10.4));
    busShadowGeo.rotateX(-Math.PI / 2);
    const busMats: THREE.Material[] = [
      pbr.urbanBusSide, // +X
      pbr.urbanBusSide, // -X
      pbr.crStucco,     // +Y
      pbr.darkSteel,    // -Y
      pbr.crPoliceFront,// +Z
      pbr.urbanBusSide, // -Z
    ];
    busBodiesMesh = new THREE.InstancedMesh(busGeo, busMats, busRunners.length);
    busShadowsMesh = new THREE.InstancedMesh(busShadowGeo, pbr.contactAORect, busRunners.length);
    busBodiesMesh.castShadow = false;
    busBodiesMesh.receiveShadow = true;
    busBodiesMesh.frustumCulled = false;
    busShadowsMesh.frustumCulled = false;
    busShadowsMesh.renderOrder = 3;
    root.add(busBodiesMesh, busShadowsMesh);
  }

  // ===========================================================================
  // 3. VIATURAS POLICIAIS (VTRs) EM MOVIMENTO COM GIROFLEX PISCANDO SUAVE
  // ===========================================================================
  const vtrBodyGeo = trackGeo(new THREE.BoxGeometry(1.9, 0.64, 4.72));
  const vtrCabinGeo = trackGeo(new THREE.BoxGeometry(1.76, 0.62, 2.02));
  const vtrBedGeo = trackGeo(new THREE.BoxGeometry(1.68, 0.08, 1.5));
  const vtrWheelGeo = trackGeo(new THREE.CylinderGeometry(0.35, 0.35, 0.24, 8));
  vtrWheelGeo.rotateZ(Math.PI / 2);
  const vtrBarGeo = trackGeo(new THREE.BoxGeometry(0.5, 0.12, 0.24));
  const vtrShadowGeo = trackGeo(new THREE.PlaneGeometry(2.75, 5.4));
  vtrShadowGeo.rotateX(-Math.PI / 2);

  // Skin da VTR vinculada automaticamente à força ativa (SISPEN / CBMT / PM_CR)
  const vtrSkin =
    force === 'SISPEN'
      ? {
        side: pbr.sispenVtrSide,
        front: pbr.sispenVtrFront,
        rear: pbr.sispenVtrRear,
        roofHex: 0x24282e,
        rightBarColor: 0x2563eb,
        rightBarEmissive: 0x2578ff,
      }
      : force === 'CBMT'
        ? {
          side: pbr.cbmtVtrSide,
          front: pbr.cbmtVtrFront,
          rear: pbr.cbmtVtrRear,
          roofHex: 0xb91c1c,
          rightBarColor: 0xf59e0b,
          rightBarEmissive: 0xfbbf24,
        }
        : {
          side: pbr.crPoliceSide,
          front: pbr.crPoliceFront,
          rear: pbr.crPoliceRear,
          roofHex: 0xebedf0,
          rightBarColor: 0x2563eb,
          rightBarEmissive: 0x2578ff,
        };

  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: vtrSkin.roofHex, roughness: 0.48, metalness: 0.22 })
  );
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d2126, roughness: 0.9, metalness: 0.04 })
  );

  const vtrBodyMats: THREE.Material[] = [
    vtrSkin.side,
    vtrSkin.side,
    roofMat,
    pbr.darkSteel,
    vtrSkin.front,
    vtrSkin.rear,
  ];
  const vtrCabinMats: THREE.Material[] = [
    vtrSkin.side,
    vtrSkin.side,
    roofMat,
    pbr.darkSteel,
    carCabinMat,
    carCabinMat,
  ];

  const vtrs: VtrVisual[] = vtrRunners.map((runner, idx) => {
    const g = new THREE.Group();
    g.name = `PatrolVTR_${idx + 1}`;

    const body = new THREE.Mesh(vtrBodyGeo, vtrBodyMats);
    body.position.set(0, 0.64, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const cabin = new THREE.Mesh(vtrCabinGeo, vtrCabinMats);
    cabin.position.set(0, 1.25, 0.16);
    cabin.castShadow = true;
    g.add(cabin);

    const bed = new THREE.Mesh(vtrBedGeo, pbr.darkSteel);
    bed.position.set(0, 0.96, -1.55);
    g.add(bed);

    const redMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff3b30,
        emissive: 0xff2b20,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    );
    const blueMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: vtrSkin.rightBarColor,
        emissive: vtrSkin.rightBarEmissive,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    );

    const barL = new THREE.Mesh(vtrBarGeo, redMat);
    barL.position.set(-0.26, 1.63, 0.36);
    g.add(barL);

    const barR = new THREE.Mesh(vtrBarGeo, blueMat);
    barR.position.set(0.26, 1.63, 0.36);
    g.add(barR);

    [
      [-0.92, 1.42],
      [0.92, 1.42],
      [-0.92, -1.42],
      [0.92, -1.42],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(vtrWheelGeo, tireMat);
      w.position.set(wx, 0.35, wz);
      g.add(w);
    });

    const shadow = new THREE.Mesh(vtrShadowGeo, pbr.contactAORect);
    shadow.position.set(0, 0.04, 0);
    shadow.renderOrder = 3;
    g.add(shadow);

    root.add(g);

    return {
      agent: {
        id: idx,
        position: new THREE.Vector3(),
        roofHeight: 1.72,
      },
      runner,
      root: g,
      redMat,
      blueMat,
      phase: idx * 2.1,
    };
  });

  const vtrAgents = vtrs.map((v) => v.agent);

  // Objetos temporários pré-alocados (ZERO alocações no loop update!)
  const dummy = new THREE.Object3D();
  const sampleOut = { x: 0, y: 0, z: 0, yaw: 0 };

  const MIN_BUMPER_GAP = 3.6;
  const FOLLOW_BRAKE_ZONE = 16.0;
  const SIGNAL_CYCLE = 11.0; // 0..4.6s Leste-Oeste verde | 4.6..5.6s limpeza | 5.6..9.8s Norte-Sul verde | 9.8..11.0s limpeza

  const stepPhysics = (elapsedSeconds: number, dt: number): void => {
    if (dt <= 0) return;

    const cycleT = elapsedSeconds % SIGNAL_CYCLE;
    let ewGreen = cycleT < 4.6;
    let nsGreen = cycleT >= 5.6 && cycleT < 9.8;

    // Trava anti-colisão livre de deadlock:
    // - Só segura o sentido perpendicular se houver veículo EM MOVIMENTO dentro do miolo do cruzamento
    // - Nunca trava os dois sentidos simultaneamente (se ambos acusarem ocupação, libera a fase vigente)
    if (intersectionBoxHalf > 0) {
      let ewInsideBox = false;
      let nsInsideBox = false;

      for (let i = 0; i < allRunners.length; i++) {
        const r = allRunners[i];
        if (r.curSpeed < 0.8) continue;
        if (r.kind === 'lineX') {
          for (let cIdx = 0; cIdx < crossXs.length; cIdx++) {
            if (Math.abs(r.pos - crossXs[cIdx]) < intersectionBoxHalf + r.halfLength - 0.5) {
              ewInsideBox = true;
              break;
            }
          }
        } else if (r.kind === 'lineZ') {
          for (let cIdx = 0; cIdx < crossZs.length; cIdx++) {
            if (Math.abs(r.pos - crossZs[cIdx]) < intersectionBoxHalf + r.halfLength - 0.5) {
              nsInsideBox = true;
              break;
            }
          }
        }
      }

      if (ewInsideBox && !nsInsideBox) nsGreen = false;
      if (nsInsideBox && !ewInsideBox) ewGreen = false;
    }

    // Atualiza cada faixa física isoladamente (semáforo nos cruzamentos + distância segura para o veículo à frente)
    for (let gIdx = 0; gIdx < laneGroups.length; gIdx++) {
      const lane = laneGroups[gIdx];
      const count = lane.length;

      for (let i = 0; i < count; i++) {
        const r = lane[i];
        let targetSpeed = r.maxSpeed;

        // Regra 1: Semáforo virtual nos cruzamentos (somente MT e AT)
        if (intersectionBoxHalf > 0 && r.kind !== 'highway') {
          const isGreen = r.kind === 'lineX' ? ewGreen : nsGreen;
          if (!isGreen) {
            const crossings = r.kind === 'lineX' ? crossXs : crossZs;
            for (let cIdx = 0; cIdx < crossings.length; cIdx++) {
              const c = crossings[cIdx];
              const stopLine =
                r.dir === 1
                  ? c - intersectionBoxHalf - r.halfLength
                  : c + intersectionBoxHalf + r.halfLength;
              const distToStop = (stopLine - r.pos) * r.dir;

              // Freia suavemente somente se ainda está antes da linha de retenção (quem já entrou no cruzamento sai!)
              if (distToStop >= -0.25 && distToStop < 16.0) {
                if (distToStop <= 0.45) {
                  targetSpeed = 0;
                } else {
                  const stopCap = Math.sqrt(2 * 9.5 * (distToStop - 0.35));
                  if (stopCap < targetSpeed) targetSpeed = stopCap;
                }
              }
            }
          }
        }

        // Regra 2: Distância segura para o veículo imediatamente à frente na mesma faixa (zero colisão traseira)
        if (count > 1) {
          const loopLen = r.maxPos - r.minPos;
          let nearestGap = Infinity;
          let aheadSpeed = r.maxSpeed;

          for (let j = 0; j < count; j++) {
            if (j === i) continue;
            const other = lane[j];
            let forwardDist = (other.pos - r.pos) * r.dir;
            if (forwardDist <= 0) forwardDist += loopLen;
            const bumperGap = forwardDist - r.halfLength - other.halfLength;
            if (bumperGap < nearestGap) {
              nearestGap = bumperGap;
              aheadSpeed = other.curSpeed;
            }
          }

          if (nearestGap <= MIN_BUMPER_GAP) {
            targetSpeed = 0;
          } else if (nearestGap < FOLLOW_BRAKE_ZONE) {
            const brakeCap = Math.sqrt(2 * 10.5 * (nearestGap - MIN_BUMPER_GAP));
            const followCap = Math.min(brakeCap, aheadSpeed + brakeCap * 0.45);
            if (followCap < targetSpeed) targetSpeed = followCap;
          }
        }

        // Aceleração e frenagem suaves
        if (targetSpeed < r.curSpeed) {
          r.curSpeed = Math.max(targetSpeed, r.curSpeed - 18.0 * dt);
        } else {
          r.curSpeed = Math.min(targetSpeed, r.curSpeed + 7.5 * dt);
        }
      }

      // Integra posição mantendo o wrap cíclico exato sem sobreposição
      for (let i = 0; i < count; i++) {
        const r = lane[i];
        let step = r.curSpeed * dt;

        // Trava absoluta contra invasão de para-choque mesmo em picos de dt
        if (count > 1 && step > 0) {
          const loopLen = r.maxPos - r.minPos;
          for (let j = 0; j < count; j++) {
            if (j === i) continue;
            const other = lane[j];
            let forwardDist = (other.pos - r.pos) * r.dir;
            if (forwardDist <= 0) forwardDist += loopLen;
            const maxAllowed = forwardDist - r.halfLength - other.halfLength - 2.6;
            if (maxAllowed < step) {
              step = Math.max(0, maxAllowed);
            }
          }
        }

        r.pos += r.dir * step;
        if (r.dir === 1 && r.pos > r.maxPos) {
          r.pos = r.minPos + (r.pos - r.maxPos);
        } else if (r.dir === -1 && r.pos < r.minPos) {
          r.pos = r.maxPos - (r.minPos - r.pos);
        }
      }
    }
  };

  const sampleRunner = (r: LaneRunner): void => {
    if (r.kind === 'highway') {
      const x = r.pos;
      const zCenter = getHighwayCenterZ(x);
      const stepX = r.dir * 1.5;
      const zNext = getHighwayCenterZ(x + stepX);
      const z = zCenter + r.laneOffset;
      sampleOut.x = x;
      sampleOut.z = z;
      sampleOut.y = getTerrainHeight(x, z) + 0.1;
      sampleOut.yaw = Math.atan2(stepX, zNext - zCenter);
    } else if (r.kind === 'lineX') {
      sampleOut.x = r.pos;
      sampleOut.z = r.fixedCoord;
      sampleOut.y = 0.08;
      sampleOut.yaw = r.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      sampleOut.x = r.fixedCoord;
      sampleOut.z = r.pos;
      sampleOut.y = 0.08;
      sampleOut.yaw = r.dir === 1 ? 0 : Math.PI;
    }
  };

  // Posiciona todos os veículos imediatamente no frame 0
  const updateAll = (elapsedSeconds: number, deltaSeconds: number) => {
    const dt = Math.min(deltaSeconds, 0.06);
    stepPhysics(elapsedSeconds, dt);

    // 1. Carros civis (InstancedMesh)
    for (let i = 0; i < carRunners.length; i++) {
      sampleRunner(carRunners[i]);
      const { x, y, z, yaw } = sampleOut;

      dummy.position.set(x, y + 0.44, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carBodiesMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 0.94, z);
      dummy.updateMatrix();
      carCabinsMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 0.04, z);
      dummy.updateMatrix();
      carShadowsMesh.setMatrixAt(i, dummy.matrix);
    }
    carBodiesMesh.instanceMatrix.needsUpdate = true;
    carCabinsMesh.instanceMatrix.needsUpdate = true;
    carShadowsMesh.instanceMatrix.needsUpdate = true;

    // 2. Ônibus urbanos (AT)
    if (busBodiesMesh && busShadowsMesh) {
      for (let i = 0; i < busRunners.length; i++) {
        sampleRunner(busRunners[i]);
        const { x, y, z, yaw } = sampleOut;

        dummy.position.set(x, y + 1.52, z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        busBodiesMesh.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, y + 0.04, z);
        dummy.updateMatrix();
        busShadowsMesh.setMatrixAt(i, dummy.matrix);
      }
      busBodiesMesh.instanceMatrix.needsUpdate = true;
      busShadowsMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. VTRs em patrulha + giroflex suave
    for (let i = 0; i < vtrs.length; i++) {
      const v = vtrs[i];
      sampleRunner(v.runner);
      v.root.position.set(sampleOut.x, sampleOut.y, sampleOut.z);
      v.root.rotation.y = sampleOut.yaw;
      // Posição mundial real da VTR (inclui o offset do vértice no triângulo unificado)
      v.agent.position.set(sampleOut.x + wox, sampleOut.y + woy, sampleOut.z + woz);

      const blink = Math.sin(elapsedSeconds * 9.5 + v.phase);
      v.redMat.emissiveIntensity = blink > 0 ? 2.1 : 0.25;
      v.blueMat.emissiveIntensity = blink <= 0 ? 2.1 : 0.25;
    }
  };

  updateAll(0, 0);

  return {
    group: root,
    getVtrAgents: () => vtrAgents,
    update: updateAll,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
