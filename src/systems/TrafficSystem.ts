import * as THREE from 'three';
import { PBRLibrary } from '../materials/pbrLibrary';
import {
  SecurityForce,
  SiteTier,
  getCurrentSecurityForce,
} from '../presets/siteConfig';


export interface TrafficSystem {
  group: THREE.Group;
  update(elapsedSeconds: number, deltaSeconds: number): void;
  dispose(): void;
}

interface LaneRunner {
  kind: 'lineX' | 'lineZ';
  fixedCoord: number;
  minPos: number;
  maxPos: number;
  pos: number;
  dir: 1 | -1;
  maxSpeed: number;
  curSpeed: number;
  halfLength: number;
  step: number;
}

function makeRunner(
  kind: LaneRunner['kind'],
  fixedCoord: number,
  minPos: number,
  maxPos: number,
  pos: number,
  signedSpeed: number,
  halfLength: number
): LaneRunner {
  return {
    kind, fixedCoord, minPos, maxPos, pos, halfLength,
    dir: signedSpeed >= 0 ? 1 : -1,
    maxSpeed: Math.abs(signedSpeed),
    curSpeed: Math.abs(signedSpeed),
    step: 0,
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
  force: SecurityForce = getCurrentSecurityForce()
): TrafficSystem {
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

  if (tier === 'BT') {
    return { group: root, update() {}, dispose() {} };
  }

  const carRunners: LaneRunner[] = [];
  const busRunners: LaneRunner[] = [];
  const laneGroups: LaneRunner[][] = [];
  const crossXs = tier === 'MT' ? [-20.5, 38.5, 86] : [-72, -21, 38.8];
  const crossZs = tier === 'MT' ? [-19.5, 19.5] : [-64, -19.5, 19.8];
  const intersectionBoxHalf = 6.3;
  const MIN_BUMPER_GAP = 3.6;
  const signalCycle = 18;
  const crossingOwners = new Int8Array(crossXs.length * crossZs.length);
  const carHalfLength = 2.15;
  const busHalfLength = 4.95;

  const addLane = (
    kind: LaneRunner['kind'],
    fixedCoord: number,
    min: number,
    max: number,
    speed: number,
    cars: number,
    hasBus = false
  ) => {
    const lane: LaneRunner[] = [];
    const count = cars + Number(hasBus);
    const spacing = (max - min) / count;
    const crossings = kind === 'lineX' ? crossXs : crossZs;
    // Encontre uma fase de spawn para a faixa inteira sem ocupar nenhum cruzamento.
    for (let shift = 0; shift < spacing; shift += 0.25) {
      let clear = true;
      for (let i = 0; i < count && clear; i++) {
        const position = min + shift + i * spacing;
        const halfLength = hasBus && i === 0 ? busHalfLength : carHalfLength;
        clear = crossings.every((cross) => Math.abs(position - cross) > intersectionBoxHalf + halfLength);
      }
      if (!clear) continue;
      for (let i = 0; i < count; i++) {
        const bus = hasBus && i === 0;
        const runner = makeRunner(kind, fixedCoord, min, max, min + shift + i * spacing,
          speed, bus ? busHalfLength : carHalfLength);
        lane.push(runner);
        (bus ? busRunners : carRunners).push(runner);
      }
      laneGroups.push(lane);
      return;
    }
    // Se não houver fase livre, a faixa continua vazia.
  };

  const addAvenue = (centerZ: number, offset: number, count: number, buses = false) => {
    const min = tier === 'MT' ? -106 : -125;
    const max = tier === 'MT' ? 127 : 125;
    addLane('lineX', centerZ + offset, min, max, 9.4, count, buses);
    addLane('lineX', centerZ - offset, min, max, -9.4, count, buses);
  };
  addAvenue(tier === 'MT' ? 19.5 : 19.8, tier === 'MT' ? 2.1 : 1.55, tier === 'MT' ? 3 : 4, tier === 'AT');
  addAvenue(-19.5, 2.15, tier === 'MT' ? 3 : 4, tier === 'AT');
  if (tier === 'AT') {
    addAvenue(19.8, 4.4, 4, true);
    addAvenue(-64, 2.1, 4);
  }

  for (const centerX of crossXs) {
    addLane('lineZ', centerX - 2.05, -98, 52, 8.3, tier === 'MT' ? 1 : 4);
    addLane('lineZ', centerX + 2.05, -98, 52, -8.3, tier === 'MT' ? 1 : 4);
  }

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

  const dummy = new THREE.Object3D();
  const sampleOut = { x: 0, y: 0, z: 0, yaw: 0 };

  const stepPhysics = (elapsed: number, dt: number): void => {
    if (dt <= 0) return;
    const phase = elapsed % signalCycle;
    crossingOwners.fill(0);

    for (const lane of laneGroups) {
      for (const runner of lane) {
        const eastWest = runner.kind === 'lineX';
        for (let x = 0; x < crossXs.length; x++) {
          for (let z = 0; z < crossZs.length; z++) {
            const cross = eastWest ? crossXs[x] : crossZs[z];
            const fixedCross = eastWest ? crossZs[z] : crossXs[x];
            if (Math.abs(runner.fixedCoord - fixedCross) < intersectionBoxHalf &&
                Math.abs(runner.pos - cross) < intersectionBoxHalf + runner.halfLength) {
              crossingOwners[x * crossZs.length + z] |= eastWest ? 1 : 2;
            }
          }
        }
      }
    }

    for (const lane of laneGroups) {
      for (const runner of lane) {
        const eastWest = runner.kind === 'lineX';
        const green = eastWest ? phase < 7 : phase >= 9 && phase < 16;
        const loopLength = runner.maxPos - runner.minPos;
        let spaceAhead = Infinity;
        for (const other of lane) {
          if (other === runner) continue;
          const distance = THREE.MathUtils.euclideanModulo((other.pos - runner.pos) * runner.dir, loopLength);
          const gap = distance - runner.halfLength - other.halfLength - MIN_BUMPER_GAP;
          spaceAhead = Math.min(spaceAhead, gap);
        }
        for (let x = 0; x < crossXs.length; x++) {
          for (let z = 0; z < crossZs.length; z++) {
            const perpendicular = crossingOwners[x * crossZs.length + z] & (eastWest ? 2 : 1);
            if (green && !perpendicular) continue;
            const fixedCross = eastWest ? crossZs[z] : crossXs[x];
            if (Math.abs(runner.fixedCoord - fixedCross) >= intersectionBoxHalf) continue;
            const cross = eastWest ? crossXs[x] : crossZs[z];
            const distance = (cross - runner.pos) * runner.dir - intersectionBoxHalf - runner.halfLength;
            if (distance >= 0) spaceAhead = Math.min(spaceAhead, distance - 0.45);
          }
        }
        const targetSpeed = Math.min(runner.maxSpeed, Math.sqrt(16 * Math.max(0, spaceAhead)));
        runner.curSpeed += THREE.MathUtils.clamp(targetSpeed - runner.curSpeed, -18 * dt, 7.5 * dt);
        runner.step = Math.min(runner.curSpeed * dt, Math.max(0, spaceAhead));
      }

      for (const runner of lane) {
        const length = runner.maxPos - runner.minPos;
        runner.pos = runner.minPos + THREE.MathUtils.euclideanModulo(
          runner.pos - runner.minPos + runner.dir * runner.step, length
        );
      }
    }
  };

  const sampleRunner = (runner: LaneRunner): void => {
    const eastWest = runner.kind === 'lineX';
    sampleOut.x = eastWest ? runner.pos : runner.fixedCoord;
    sampleOut.z = eastWest ? runner.fixedCoord : runner.pos;
    sampleOut.y = 0.08;
    sampleOut.yaw = eastWest
      ? runner.dir * Math.PI / 2
      : runner.dir === 1 ? 0 : Math.PI;
  };

  // Posiciona todos os veículos imediatamente no frame 0
  const updateAll = (elapsedSeconds: number, deltaSeconds: number) => {
    const duration = Math.min(deltaSeconds, 0.12);
    const steps = Math.ceil(duration / 0.04);
    if (steps > 0) {
      const dt = duration / steps;
      for (let i = 1; i <= steps; i++) {
        stepPhysics(elapsedSeconds - duration + i * dt, dt);
      }
    }

    // 1. Carros civis (InstancedMesh)
    for (let i = 0; i < carRunners.length; i++) {
      sampleRunner(carRunners[i]);
      const { x, y, z, yaw } = sampleOut;

      dummy.position.set(x, y + 0.28, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carBodiesMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 0.81, z);
      dummy.updateMatrix();
      carCabinsMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 0.002, z);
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

        dummy.position.set(x, y + 1.375, z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        busBodiesMesh.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, y + 0.002, z);
        dummy.updateMatrix();
        busShadowsMesh.setMatrixAt(i, dummy.matrix);
      }
      busBodiesMesh.instanceMatrix.needsUpdate = true;
      busShadowsMesh.instanceMatrix.needsUpdate = true;
    }

  };

  updateAll(0, 0);
  return {
    group: root,
    update: updateAll,
    dispose() {
      carBodiesMesh.dispose();
      carCabinsMesh.dispose();
      carShadowsMesh.dispose();
      busBodiesMesh?.dispose();
      busShadowsMesh?.dispose();
      disposables.forEach((item) => item.dispose());
    },
  };
}
