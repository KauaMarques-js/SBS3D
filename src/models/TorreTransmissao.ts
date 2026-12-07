import * as THREE from 'three';
import { PBRLibrary, createCable, createStrut } from '../materials/pbrLibrary';

export interface TowerBuildResult {
  group: THREE.Group;
  beacon: THREE.Mesh;
}

/**
 * [06] TORRE DE TRANSMISSÃO
 * Torre autoportante treliçada em aço (seções alternadas laranja-sinalização e branco desgastado),
 * chapas de ligação, plataformas intermediárias com guarda-corpo, escada marinheiro com gaiola,
 * esteiramento vertical + horizontal de cabos coaxiais com abraçadeiras, para-raios e balizamento.
 */
export function buildTorreTransmissao(pbr: PBRLibrary): TowerBuildResult {
  const group = new THREE.Group();
  group.name = 'Equipment_06_TorreTransmissao';

  // ---------------------------------------------------------------------------
  // 1. Bloco de fundação em concreto + 4 sapatas estruturais + chumbadores
  // ---------------------------------------------------------------------------
  const mainSlab = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.56, 6.9), pbr.concrete);
  mainSlab.position.y = 0.28;
  mainSlab.castShadow = true;
  mainSlab.receiveShadow = true;
  group.add(mainSlab);

  const slabRim = new THREE.Mesh(new THREE.BoxGeometry(7.05, 0.08, 7.05), pbr.concreteDark);
  slabRim.position.y = 0.08;
  slabRim.receiveShadow = true;
  group.add(slabRim);

  const baseY = 0.9;
  const totalH = 30.9;
  const tiers = 10;
  const baseHalf = 2.35;
  const topHalf = 0.56;

  const getHalf = (t: number) => THREE.MathUtils.lerp(baseHalf, topHalf, Math.pow(t, 0.86));
  const getCorners = (t: number): THREE.Vector3[] => {
    const h = getHalf(t);
    const y = baseY + t * totalH;
    return [
      new THREE.Vector3(-h, y, -h),
      new THREE.Vector3(h, y, -h),
      new THREE.Vector3(h, y, h),
      new THREE.Vector3(-h, y, h),
    ];
  };

  // Sapatas, chapas de base e chumbadores (InstancedMesh para parafusos)
  const boltGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.14, 6);
  const bolts = new THREE.InstancedMesh(boltGeo, pbr.chromeFastener, 16);
  const boltDummy = new THREE.Object3D();
  let boltIdx = 0;

  getCorners(0).forEach((c) => {
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.92), pbr.concrete);
    pedestal.position.set(c.x, 0.72, c.z);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    group.add(pedestal);

    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.56), pbr.galvanized);
    basePlate.position.set(c.x, 0.94, c.z);
    basePlate.castShadow = true;
    group.add(basePlate);

    for (const bx of [-0.19, 0.19]) {
      for (const bz of [-0.19, 0.19]) {
        boltDummy.position.set(c.x + bx, 0.99, c.z + bz);
        boltDummy.rotation.set(0, 0, 0);
        boltDummy.updateMatrix();
        bolts.setMatrixAt(boltIdx++, boltDummy.matrix);
      }
    }
  });
  group.add(bolts);

  // ---------------------------------------------------------------------------
  // 2. Estrutura Treliçada Autoportante (10 seções alternadas Laranja / Branco)
  //    + Chapas de ligação (gusset plates) nos nós
  // ---------------------------------------------------------------------------
  const gussetGeo = new THREE.BoxGeometry(0.24, 0.24, 0.05);
  const gussetMatrices: THREE.Matrix4[] = [];
  const gDummy = new THREE.Object3D();

  for (let s = 0; s < tiers; s++) {
    const t0 = s / tiers;
    const t1 = (s + 1) / tiers;
    const c0 = getCorners(t0);
    const c1 = getCorners(t1);
    const mat = s % 2 === 0 ? pbr.towerOrange : pbr.towerWhite;
    const legRadius = THREE.MathUtils.lerp(0.095, 0.048, t0);
    const braceRadius = THREE.MathUtils.lerp(0.042, 0.026, t0);

    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      // Montante principal (cantoneira)
      group.add(createStrut(c0[i], c1[i], legRadius, mat, 8));
      // Travessa horizontal superior
      group.add(createStrut(c1[i], c1[next], braceRadius * 1.15, mat, 6));
      // Contraventamento em X
      group.add(createStrut(c0[i], c1[next], braceRadius, mat, 6));
      group.add(createStrut(c0[next], c1[i], braceRadius, mat, 6));

      // Sub-travessa horizontal intermediária nos 4 primeiros módulos (reforço real de base)
      if (s < 4) {
        const midA = c0[i].clone().lerp(c1[i], 0.5);
        const midB = c0[next].clone().lerp(c1[next], 0.5);
        group.add(createStrut(midA, midB, braceRadius * 0.85, mat, 6));
      }

      // Chapa de ligação (gusset plate) no nó superior
      const faceAng = Math.atan2(c1[next].z - c1[i].z, c1[next].x - c1[i].x);
      gDummy.position.copy(c1[i]);
      gDummy.rotation.set(0, -faceAng, 0);
      gDummy.scale.setScalar(1 - t1 * 0.35);
      gDummy.updateMatrix();
      gussetMatrices.push(gDummy.matrix.clone());
    }

    // Plataformas de descanso metálicas com guarda-corpo nos níveis 3, 6 e 9
    if (s === 3 || s === 6 || s === 9) {
      const half = getHalf(t1);
      const py = baseY + t1 * totalH;
      const platSize = half * 2.18;

      // Grade de piso metálico industrial (grating) sem brilho espelhado
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(platSize, 0.08, platSize),
        pbr.platformGrating
      );
      deck.position.y = py;
      deck.castShadow = true;
      deck.receiveShadow = true;
      group.add(deck);

      // Rodapé de segurança (toe-board) + guarda-corpo perimetral (altura 1.05m)
      const railH = 1.02;
      const rh = platSize * 0.5;
      const railPts = [
        new THREE.Vector3(-rh, py, -rh),
        new THREE.Vector3(rh, py, -rh),
        new THREE.Vector3(rh, py, rh),
        new THREE.Vector3(-rh, py, rh),
      ];
      for (let r = 0; r < 4; r++) {
        const rn = (r + 1) % 4;
        const pBot = railPts[r];
        const pTop = pBot.clone().setY(py + railH);
        const pNextTop = railPts[rn].clone().setY(py + railH);
        const pMid = pBot.clone().setY(py + railH * 0.52);
        const pNextMid = railPts[rn].clone().setY(py + railH * 0.52);

        group.add(createStrut(pBot, pTop, 0.022, pbr.galvanized, 6));
        group.add(createStrut(pTop, pNextTop, 0.022, pbr.galvanized, 6));
        group.add(createStrut(pMid, pNextMid, 0.018, pbr.galvanized, 6));
      }
    }
  }

  const gussetMesh = new THREE.InstancedMesh(gussetGeo, pbr.galvanized, gussetMatrices.length);
  gussetMatrices.forEach((m, i) => gussetMesh.setMatrixAt(i, m));
  group.add(gussetMesh);

  // ---------------------------------------------------------------------------
  // 3. Escada Marinheiro Central com Degraus e Gaiola Guarda-Corpo (InstancedMesh)
  // ---------------------------------------------------------------------------
  const ladderX = 0.26;
  const ladderTopY = baseY + totalH;
  group.add(
    createStrut(
      new THREE.Vector3(ladderX, 0.56, -0.22),
      new THREE.Vector3(ladderX, ladderTopY + 0.6, -0.22),
      0.024,
      pbr.galvanized,
      6
    )
  );
  group.add(
    createStrut(
      new THREE.Vector3(ladderX, 0.56, 0.22),
      new THREE.Vector3(ladderX, ladderTopY + 0.6, 0.22),
      0.024,
      pbr.galvanized,
      6
    )
  );

  // Degraus espaçados a cada 0.36m
  const rungCount = Math.floor((ladderTopY - 0.9) / 0.36);
  const rungGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.44, 6);
  rungGeo.rotateX(Math.PI / 2);
  const rungs = new THREE.InstancedMesh(rungGeo, pbr.galvanized, rungCount);
  const rDummy = new THREE.Object3D();
  for (let i = 0; i < rungCount; i++) {
    rDummy.position.set(ladderX, 0.95 + i * 0.36, 0);
    rDummy.rotation.set(0, 0, 0);
    rDummy.updateMatrix();
    rungs.setMatrixAt(i, rDummy.matrix);
  }
  group.add(rungs);

  // Arcos do guarda-corpo (gaiola de proteção) de y = 3.2m até o topo
  const hoopCount = Math.floor((ladderTopY - 3.2) / 1.15);
  const hoopGeo = new THREE.TorusGeometry(0.36, 0.014, 5, 16, Math.PI * 1.35);
  hoopGeo.rotateX(Math.PI / 2);
  hoopGeo.rotateY(-Math.PI * 0.67);
  const hoops = new THREE.InstancedMesh(hoopGeo, pbr.galvanized, hoopCount);
  for (let i = 0; i < hoopCount; i++) {
    rDummy.position.set(ladderX + 0.24, 3.2 + i * 1.15, 0);
    rDummy.rotation.set(0, 0, 0);
    rDummy.updateMatrix();
    hoops.setMatrixAt(i, rDummy.matrix);
  }
  group.add(hoops);

  // Longarinas verticais da gaiola
  for (const ang of [-0.9, 0, 0.9]) {
    const sx = ladderX + 0.24 + Math.cos(ang) * 0.36;
    const sz = Math.sin(ang) * 0.36;
    group.add(
      createStrut(
        new THREE.Vector3(sx, 3.2, sz),
        new THREE.Vector3(sx, ladderTopY - 0.1, sz),
        0.012,
        pbr.galvanized,
        5
      )
    );
  }

  // ---------------------------------------------------------------------------
  // 4. Esteiramento Vertical + Feixe Denso de 6 Cabos Coaxiais + Abraçadeiras
  // ---------------------------------------------------------------------------
  const trayX = -0.34;
  group.add(
    createStrut(
      new THREE.Vector3(trayX, 0.56, -0.34),
      new THREE.Vector3(trayX, ladderTopY - 0.4, -0.34),
      0.028,
      pbr.darkSteel,
      6
    )
  );
  group.add(
    createStrut(
      new THREE.Vector3(trayX, 0.56, 0.34),
      new THREE.Vector3(trayX, ladderTopY - 0.4, 0.34),
      0.028,
      pbr.darkSteel,
      6
    )
  );

  // Travessas da esteira vertical + abraçadeiras de fixação dos cabos (InstancedMesh)
  const clampCount = Math.floor((ladderTopY - 3.0) / 1.1);
  const clampGeo = new THREE.BoxGeometry(0.11, 0.045, 0.72);
  const clamps = new THREE.InstancedMesh(clampGeo, pbr.galvanized, clampCount);
  for (let i = 0; i < clampCount; i++) {
    rDummy.position.set(trayX - 0.04, 3.2 + i * 1.1, 0);
    rDummy.rotation.set(0, 0, 0);
    rDummy.updateMatrix();
    clamps.setMatrixAt(i, rDummy.matrix);
  }
  group.add(clamps);

  // Feixe de 6 cabos coaxiais pretos (descem da torre e curvam suavemente até o abrigo)
  const yBridge = 2.58;
  const shelterRightWallX = -4.55;

  for (let c = 0; c < 6; c++) {
    const zOff = (c - 2.5) * 0.105;
    // Trecho vertical principal (do topo até a curva de transição y = 4.4)
    const vCable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, ladderTopY - 4.7, 8),
      pbr.blackCable
    );
    vCable.position.set(trayX - 0.07, 4.4 + (ladderTopY - 4.7) * 0.5, zOff);
    vCable.castShadow = true;
    group.add(vCable);

    // Curva realista de raio mínimo de curvatura -> esteiramento horizontal -> boot do abrigo
    group.add(
      createCable(
        [
          new THREE.Vector3(trayX - 0.07, 4.55, zOff),
          new THREE.Vector3(trayX - 0.16, 3.25, zOff),
          new THREE.Vector3(trayX - 0.65, yBridge + 0.14, zOff),
          new THREE.Vector3(-2.45, yBridge + 0.1, zOff),
          new THREE.Vector3(shelterRightWallX + 0.1, yBridge + 0.08, zOff),
        ],
        0.042,
        pbr.blackCable,
        22,
        7
      )
    );
  }

  // Esteiramento Horizontal (Ponte de Cabos Torre -> Abrigo)
  [-1.9, -3.45].forEach((sx) => {
    group.add(createStrut(new THREE.Vector3(sx, 0.08, -0.42), new THREE.Vector3(sx, yBridge, -0.42), 0.045, pbr.galvanized, 8));
    group.add(createStrut(new THREE.Vector3(sx, 0.08, 0.42), new THREE.Vector3(sx, yBridge, 0.42), 0.045, pbr.galvanized, 8));
    // Travessa de apoio
    group.add(createStrut(new THREE.Vector3(sx, yBridge - 0.06, -0.46), new THREE.Vector3(sx, yBridge - 0.06, 0.46), 0.036, pbr.galvanized, 6));
    // Pequenas sapatas de concreto da ponte
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 1.15), pbr.concrete);
    foot.position.set(sx, 0.12, 0);
    foot.receiveShadow = true;
    group.add(foot);
  });

  // Longarinas horizontais da esteira + travessas
  group.add(createStrut(new THREE.Vector3(trayX, yBridge, -0.42), new THREE.Vector3(shelterRightWallX, yBridge, -0.42), 0.04, pbr.galvanized, 6));
  group.add(createStrut(new THREE.Vector3(trayX, yBridge, 0.42), new THREE.Vector3(shelterRightWallX, yBridge, 0.42), 0.04, pbr.galvanized, 6));
  for (let bx = -0.8; bx >= -4.3; bx -= 0.45) {
    group.add(createStrut(new THREE.Vector3(bx, yBridge, -0.42), new THREE.Vector3(bx, yBridge, 0.42), 0.016, pbr.galvanized, 5));
  }

  // ---------------------------------------------------------------------------
  // 5. Para-raios Franklin + Balizamento Aeronáutico no Ápice
  // ---------------------------------------------------------------------------
  const apexY = baseY + totalH;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.055, 2.55, 10), pbr.galvanized);
  mast.position.y = apexY + 1.28;
  mast.castShadow = true;
  group.add(mast);

  // Captor Franklin com 3 pontas em cobre
  const franklinBase = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 8), pbr.copperBusbar);
  franklinBase.position.y = apexY + 2.55;
  group.add(franklinBase);
  for (let f = 0; f < 3; f++) {
    const a = (f / 3) * Math.PI * 2;
    const tipStart = new THREE.Vector3(0, apexY + 2.58, 0);
    const tipEnd = new THREE.Vector3(Math.cos(a) * 0.16, apexY + 2.95, Math.sin(a) * 0.16);
    group.add(createStrut(tipStart, tipEnd, 0.011, pbr.copperBusbar, 5));
  }

  // Braço lateral para luz balizadora aeronáutica dupla
  group.add(createStrut(new THREE.Vector3(0, apexY + 2.05, 0), new THREE.Vector3(0.42, apexY + 2.05, 0), 0.02, pbr.galvanized, 6));
  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.12, 12), pbr.darkSteel);
  beaconBase.position.set(0.42, apexY + 2.08, 0);
  group.add(beaconBase);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 14), pbr.beaconRed.clone());
  beacon.position.set(0.42, apexY + 2.24, 0);
  group.add(beacon);

  // Hitbox estrutural limpa no corpo da treliça (evita que o clique "passe" pelos vãos vazios da torre)
  const towerHitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 2.35, 28.0, 4),
    pbr.hitProxyMaterial
  );
  towerHitProxy.rotation.y = Math.PI / 4;
  towerHitProxy.position.y = 14.9;
  towerHitProxy.userData.isHitProxy = true;
  group.add(towerHitProxy);

  return { group, beacon };
}
