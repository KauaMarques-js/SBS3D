import * as THREE from 'three';
import { PBRLibrary, createCable, createStrut } from '../materials/pbrLibrary';
import { ACTIVE_SITE_TIER, SiteTier, getActiveSiteConfig } from '../presets/siteConfig';

export interface TowerBuildResult {
  group: THREE.Group;
  beacon: THREE.Mesh;
}

// Dimensões estruturais compartilhadas entre Torre (06), Antena Omni (01) e Rádio Enlace (05)
export const TOWER_BASE_Y = 0.9;
export const TOWER_TOTAL_H = 54.0; // Ápice da treliça em y = 54.9m (~+40% mais alta)
export const TOWER_APEX_Y = TOWER_BASE_Y + TOWER_TOTAL_H; // 54.9m
export const TOWER_TIERS = 12;
export const TOWER_BASE_HALF = 2.35; // Base esbelta de 4.70m fiel às fotos reais
export const TOWER_TOP_HALF = 0.92;  // Topo esbelto de 1.84m (escada + gaiola 100% internas!)
export const TOWER_TRAY_X = -0.44;
export const TOWER_LADDER_X = 0.1;

export const TOWER_LINK_MOUNT_Y = 40.2; // Acima do guarda-corpo da plataforma de nível 7 (y = 36.9 + 1.04)
export const TOWER_OMNI_MOUNT_Y = 43.65; // Módulo branco (seção 9: 41.4m–45.9m), acima do Enlace (40.2m)

/**
 * Meia-largura exata da seção quadrada da torre em qualquer altura `y`.
 */
export function getTowerHalfWidthAtY(y: number): number {
  const t = THREE.MathUtils.clamp((y - TOWER_BASE_Y) / TOWER_TOTAL_H, 0, 1);
  return THREE.MathUtils.lerp(TOWER_BASE_HALF, TOWER_TOP_HALF, Math.pow(t, 0.88));
}

/**
 * [06] TORRE DE TRANSMISSÃO
 * Torre autoportante treliçada em aço mais larga e alta (39m de treliça / ~44.4m até o para-raios):
 * - 12 seções alternadas laranja-sinalização e branco fosco com chapas de ligação
 * - Plataformas intermediárias e de topo com VÃO REAL DE PASSAGEM (alçapão) para a escada + gaiola
 * - Escada marinheiro com gaiola 100% contida no interior da treliça do chão ao topo
 * - Esteiramento vertical + horizontal proporcional ao porte (BT enxuto ou MT/AT)
 * - Para-raios Franklin claramente acima das Antenas Omni (01) e do balizador aeronáutico
 */
export function buildTorreTransmissao(
  pbr: PBRLibrary,
  tier: SiteTier = ACTIVE_SITE_TIER
): TowerBuildResult {
  const cfg = getActiveSiteConfig(tier);
  const isBT = tier === 'BT';
  const group = new THREE.Group();
  group.name = 'Equipment_06_TorreTransmissao';

  // ---------------------------------------------------------------------------
  // 1. Bloco de fundação em concreto + 4 sapatas estruturais + chumbadores
  // ---------------------------------------------------------------------------
  const mainSlab = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.56, 6.4), pbr.concrete);
  mainSlab.position.y = 0.28;
  mainSlab.castShadow = true;
  mainSlab.receiveShadow = true;
  group.add(mainSlab);

  const slabRim = new THREE.Mesh(new THREE.BoxGeometry(6.56, 0.08, 6.56), pbr.concreteDark);
  slabRim.position.y = 0.08;
  slabRim.receiveShadow = true;
  group.add(slabRim);

  const baseY = TOWER_BASE_Y;
  const totalH = TOWER_TOTAL_H;
  const tiers = TOWER_TIERS;

  const getHalf = (t: number) =>
    THREE.MathUtils.lerp(TOWER_BASE_HALF, TOWER_TOP_HALF, Math.pow(t, 0.88));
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
  const boltGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.14, 6);
  const bolts = new THREE.InstancedMesh(boltGeo, pbr.chromeFastener, 16);
  const boltDummy = new THREE.Object3D();
  let boltIdx = 0;

  getCorners(0).forEach((c) => {
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.42, 1.12), pbr.concrete);
    pedestal.position.set(c.x, 0.72, c.z);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    group.add(pedestal);

    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.055, 0.64), pbr.galvanized);
    basePlate.position.set(c.x, 0.94, c.z);
    basePlate.castShadow = true;
    group.add(basePlate);

    for (const bx of [-0.22, 0.22]) {
      for (const bz of [-0.22, 0.22]) {
        boltDummy.position.set(c.x + bx, 0.99, c.z + bz);
        boltDummy.rotation.set(0, 0, 0);
        boltDummy.updateMatrix();
        bolts.setMatrixAt(boltIdx++, boltDummy.matrix);
      }
    }
  });
  group.add(bolts);

  // Vão retangular de passagem (alçapão) alinhado à escada + gaiola em TODAS as plataformas
  const ladderX = TOWER_LADDER_X; // +0.10
  const cageRadius = 0.28;
  const cageCenterX = ladderX + 0.22; // +0.32 -> gaiola ocupa x = [0.04 .. 0.60], z = [-0.28 .. 0.28]
  const hatchXMin = ladderX - 0.08;   // +0.02
  const hatchXMax = cageCenterX + cageRadius + 0.06; // +0.66
  const hatchZMin = -(cageRadius + 0.06); // -0.34
  const hatchZMax = cageRadius + 0.06;    // +0.34

  const addPlatformWithLadderHatch = (py: number, platSize: number) => {
    const rh = platSize * 0.5;
    const deckT = 0.075;

    const addDeckRect = (x0: number, x1: number, z0: number, z1: number) => {
      const w = x1 - x0;
      const d = z1 - z0;
      if (w <= 0.02 || d <= 0.02) return;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, deckT, d), pbr.platformGrating);
      mesh.position.set((x0 + x1) * 0.5, py, (z0 + z1) * 0.5);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    };

    // 4 trechos de piso gradeado emoldurando o vão aberto da escada (alçapão real)
    addDeckRect(-rh, hatchXMin, -rh, rh);              // Trecho esquerdo (-X)
    addDeckRect(hatchXMax, rh, -rh, rh);               // Trecho direito (+X)
    addDeckRect(hatchXMin, hatchXMax, -rh, hatchZMin); // Trecho posterior (-Z)
    addDeckRect(hatchXMin, hatchXMax, hatchZMax, rh);  // Trecho frontal (+Z)

    // Moldura metálica estrutural em volta do vão de passagem da escada
    const framePts = [
      new THREE.Vector3(hatchXMin, py + 0.032, hatchZMin),
      new THREE.Vector3(hatchXMax, py + 0.032, hatchZMin),
      new THREE.Vector3(hatchXMax, py + 0.032, hatchZMax),
      new THREE.Vector3(hatchXMin, py + 0.032, hatchZMax),
    ];
    for (let f = 0; f < 4; f++) {
      group.add(createStrut(framePts[f], framePts[(f + 1) % 4], 0.024, pbr.galvanized, 6));
    }

    // Guarda-corpo perimetral (altura 1.04m)
    const railH = 1.04;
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

      group.add(createStrut(pBot, pTop, 0.024, pbr.galvanized, 6));
      group.add(createStrut(pTop, pNextTop, 0.024, pbr.galvanized, 6));
      group.add(createStrut(pMid, pNextMid, 0.018, pbr.galvanized, 6));
    }
  };

  // ---------------------------------------------------------------------------
  // 2. Estrutura Treliçada Autoportante (12 seções alternadas Laranja / Branco)
  //    + Chapas de ligação (gusset plates) nos nós
  // ---------------------------------------------------------------------------
  const gussetGeo = new THREE.BoxGeometry(0.32, 0.32, 0.068);
  const gussetMatrices: THREE.Matrix4[] = [];
  const gDummy = new THREE.Object3D();

  for (let s = 0; s < tiers; s++) {
    const t0 = s / tiers;
    const t1 = (s + 1) / tiers;
    const c0 = getCorners(t0);
    const c1 = getCorners(t1);
    const mat = s % 2 === 0 ? pbr.towerOrange : pbr.towerWhite;
    const legRadius = THREE.MathUtils.lerp(0.132, 0.072, t0);
    const braceRadius = THREE.MathUtils.lerp(0.058, 0.036, t0);

    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      // Montante principal (cantoneira)
      group.add(createStrut(c0[i], c1[i], legRadius, mat, 8));
      // Travessa horizontal superior
      group.add(createStrut(c1[i], c1[next], braceRadius * 1.15, mat, 6));
      // Contraventamento em X
      group.add(createStrut(c0[i], c1[next], braceRadius, mat, 6));
      group.add(createStrut(c0[next], c1[i], braceRadius, mat, 6));

      // Sub-travessa horizontal intermediária nos 5 primeiros módulos (reforço estrutural)
      if (s < 5) {
        const midA = c0[i].clone().lerp(c1[i], 0.5);
        const midB = c0[next].clone().lerp(c1[next], 0.5);
        group.add(createStrut(midA, midB, braceRadius * 0.85, mat, 6));
      }

      // Chapa de ligação (gusset plate) no nó superior
      const faceAng = Math.atan2(c1[next].z - c1[i].z, c1[next].x - c1[i].x);
      gDummy.position.copy(c1[i]);
      gDummy.rotation.set(0, -faceAng, 0);
      gDummy.scale.setScalar(1 - t1 * 0.3);
      gDummy.updateMatrix();
      gussetMatrices.push(gDummy.matrix.clone());
    }

    // Plataformas de descanso com abertura da escada nos níveis 3 (13.6m), 7 (26.3m) e 11 (39.0m)
    if (s === 3 || s === 7 || s === 11) {
      const half = getHalf(t1);
      const py = baseY + t1 * totalH;
      const platSize = half * 2.16;
      addPlatformWithLadderHatch(py, platSize);
    }
  }

  const gussetMesh = new THREE.InstancedMesh(gussetGeo, pbr.galvanized, gussetMatrices.length);
  gussetMatrices.forEach((m, i) => gussetMesh.setMatrixAt(i, m));
  group.add(gussetMesh);

  // ---------------------------------------------------------------------------
  // 3. Escada Marinheiro Central + Gaiola Guarda-Corpo (100% INTERNA à treliça!)
  // ---------------------------------------------------------------------------
  const ladderTopY = TOWER_APEX_Y;
  // Montantes sobem até a altura do guarda-corpo da plataforma de topo (1.0m acima do piso, sem extrapolar a torre)
  const railTopY = ladderTopY + 0.98;
  group.add(
    createStrut(
      new THREE.Vector3(ladderX, 0.56, -0.2),
      new THREE.Vector3(ladderX, railTopY, -0.2),
      0.022,
      pbr.galvanized,
      6
    )
  );
  group.add(
    createStrut(
      new THREE.Vector3(ladderX, 0.56, 0.2),
      new THREE.Vector3(ladderX, railTopY, 0.2),
      0.022,
      pbr.galvanized,
      6
    )
  );

  // Degraus espaçados a cada 0.36m até o piso da plataforma de topo
  const rungCount = Math.floor((ladderTopY - 0.85) / 0.36);
  const rungGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.4, 6);
  rungGeo.rotateX(Math.PI / 2);
  const rungs = new THREE.InstancedMesh(rungGeo, pbr.galvanized, rungCount);
  const rDummy = new THREE.Object3D();
  for (let i = 0; i < rungCount; i++) {
    rDummy.position.set(ladderX, 0.92 + i * 0.36, 0);
    rDummy.rotation.set(0, 0, 0);
    rDummy.updateMatrix();
    rungs.setMatrixAt(i, rDummy.matrix);
  }
  group.add(rungs);

  // Arcos da gaiola de proteção (de y = 3.2m até logo abaixo da plataforma de topo, 100% dentro dos montantes)
  const cageTopY = ladderTopY - 0.2;
  const hoopCount = Math.floor((cageTopY - 3.2) / 1.18);
  const hoopGeo = new THREE.TorusGeometry(cageRadius, 0.013, 5, 16, Math.PI * 1.35);
  hoopGeo.rotateX(Math.PI / 2);
  hoopGeo.rotateY(-Math.PI * 0.67);
  const hoops = new THREE.InstancedMesh(hoopGeo, pbr.galvanized, hoopCount);
  for (let i = 0; i < hoopCount; i++) {
    rDummy.position.set(cageCenterX, 3.2 + i * 1.18, 0);
    rDummy.rotation.set(0, 0, 0);
    rDummy.updateMatrix();
    hoops.setMatrixAt(i, rDummy.matrix);
  }
  group.add(hoops);

  // Longarinas verticais da gaiola (alinhadas ao arco interno)
  for (const ang of [-0.9, 0, 0.9]) {
    const sx = cageCenterX + Math.cos(ang) * cageRadius;
    const sz = Math.sin(ang) * cageRadius;
    group.add(
      createStrut(
        new THREE.Vector3(sx, 3.2, sz),
        new THREE.Vector3(sx, cageTopY, sz),
        0.011,
        pbr.galvanized,
        5
      )
    );
  }

  // ---------------------------------------------------------------------------
  // 4. Esteiramento Vertical + Feixe Coaxial Proporcional (BT: 2 cabos enxutos / MT: 6 cabos)
  // ---------------------------------------------------------------------------
  const trayX = TOWER_TRAY_X;
  const trayHalfW = isBT ? 0.17 : 0.34;
  group.add(
    createStrut(
      new THREE.Vector3(trayX, 0.56, -trayHalfW),
      new THREE.Vector3(trayX, ladderTopY - 0.3, -trayHalfW),
      isBT ? 0.022 : 0.028,
      pbr.darkSteel,
      6
    )
  );
  group.add(
    createStrut(
      new THREE.Vector3(trayX, 0.56, trayHalfW),
      new THREE.Vector3(trayX, ladderTopY - 0.3, trayHalfW),
      isBT ? 0.022 : 0.028,
      pbr.darkSteel,
      6
    )
  );

  // Travessas da esteira vertical + abraçadeiras de fixação dos cabos (InstancedMesh)
  const clampCount = Math.floor((ladderTopY - 3.0) / 1.2);
  const clampGeo = new THREE.BoxGeometry(0.09, 0.04, trayHalfW * 2.15);
  const clamps = new THREE.InstancedMesh(clampGeo, pbr.galvanized, clampCount);
  for (let i = 0; i < clampCount; i++) {
    rDummy.position.set(trayX - 0.04, 3.2 + i * 1.2, 0);
    rDummy.rotation.set(0, 0, 0);
    rDummy.updateMatrix();
    clamps.setMatrixAt(i, rDummy.matrix);
  }
  group.add(clamps);

  const cableCount = cfg.coaxCableCount;
  const cableRadius = isBT ? 0.028 : 0.042;
  const cableSpacing = isBT ? 0.12 : 0.105;

  if (isBT) {
    // No padrão BT, os 2 cabos coaxiais descem pelo esteiramento vertical até y=34.1 e
    // curvam internamente até os jumpers do Rádio / ERB BT (03) abaixo do Rádio Enlace (05)
    for (let c = 0; c < cableCount; c++) {
      const zOff = (c - (cableCount - 1) * 0.5) * cableSpacing;
      const curveStartY = 34.1;
      const vLen = ladderTopY - curveStartY - 0.35;
      const vCable = new THREE.Mesh(
        new THREE.CylinderGeometry(cableRadius, cableRadius, vLen, 7),
        pbr.blackCable
      );
      vCable.position.set(trayX - 0.06, curveStartY + vLen * 0.5, zOff);
      vCable.castShadow = true;
      group.add(vCable);

      const targetZ = c === 0 ? 0.3685 : 0.1915;
      group.add(
        createCable(
          [
            new THREE.Vector3(trayX - 0.06, curveStartY + 0.05, zOff),
            new THREE.Vector3(0.22, 33.48, targetZ * 0.5),
            new THREE.Vector3(1.22, 33.08, targetZ),
            new THREE.Vector3(1.97, 32.96, targetZ),
          ],
          cableRadius,
          pbr.blackCable,
          20,
          7
        )
      );
    }

    // Pequena esteira horizontal interna ligando o esteiramento vertical (trayX) à face +X abaixo do Enlace (05)
    const railStartL = new THREE.Vector3(trayX, 33.02, 0.28 - 0.16);
    const railEndL = new THREE.Vector3(2.0, 32.96, 0.28 - 0.16);
    const railStartR = new THREE.Vector3(trayX, 33.02, 0.28 + 0.16);
    const railEndR = new THREE.Vector3(2.0, 32.96, 0.28 + 0.16);
    group.add(createStrut(railStartL, railEndL, 0.022, pbr.galvanized, 6));
    group.add(createStrut(railStartR, railEndR, 0.022, pbr.galvanized, 6));
    for (let k = 0; k <= 5; k++) {
      const t = k / 5;
      const pL = railStartL.clone().lerp(railEndL, t);
      const pR = railStartR.clone().lerp(railEndR, t);
      group.add(createStrut(pL, pR, 0.013, pbr.galvanized, 5));
    }
  } else {
    const yBridge = cfg.bridgeHeight;
    const bridgeEndX = cfg.bridgeEndX;

    for (let c = 0; c < cableCount; c++) {
      const zOff = (c - (cableCount - 1) * 0.5) * cableSpacing;
      const curveStartY = yBridge + 1.55;
      const vLen = ladderTopY - curveStartY - 0.35;
      const vCable = new THREE.Mesh(
        new THREE.CylinderGeometry(cableRadius, cableRadius, vLen, 7),
        pbr.blackCable
      );
      vCable.position.set(trayX - 0.06, curveStartY + vLen * 0.5, zOff);
      vCable.castShadow = true;
      group.add(vCable);

      // Curva natural até o esteiramento horizontal -> boot do container (MT/AT)
      group.add(
        createCable(
          [
            new THREE.Vector3(trayX - 0.06, curveStartY + 0.1, zOff),
            new THREE.Vector3(trayX - 0.14, yBridge + 0.52, zOff),
            new THREE.Vector3(trayX - 0.62, yBridge + 0.08, zOff),
            new THREE.Vector3((trayX + bridgeEndX) * 0.5, yBridge + 0.06, zOff),
            new THREE.Vector3(bridgeEndX, yBridge + 0.02, zOff),
          ],
          cableRadius,
          pbr.blackCable,
          20,
          7
        )
      );
    }

    // Esteiramento Horizontal (Ponte de Cabos Torre -> Abrigo MT/AT)
    const bridgeHalfW = 0.42;
    const bridgeStanchions = [-2.1, -3.45];
    bridgeStanchions.forEach((sx) => {
      group.add(createStrut(new THREE.Vector3(sx, 0.08, -bridgeHalfW), new THREE.Vector3(sx, yBridge, -bridgeHalfW), 0.036, pbr.galvanized, 7));
      group.add(createStrut(new THREE.Vector3(sx, 0.08, bridgeHalfW), new THREE.Vector3(sx, yBridge, bridgeHalfW), 0.036, pbr.galvanized, 7));
      group.add(createStrut(new THREE.Vector3(sx, yBridge - 0.05, -bridgeHalfW - 0.04), new THREE.Vector3(sx, yBridge - 0.05, bridgeHalfW + 0.04), 0.028, pbr.galvanized, 6));
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, bridgeHalfW * 2.4), pbr.concrete);
      foot.position.set(sx, 0.09, 0);
      foot.receiveShadow = true;
      group.add(foot);
    });

    group.add(createStrut(new THREE.Vector3(trayX, yBridge, -bridgeHalfW), new THREE.Vector3(bridgeEndX, yBridge, -bridgeHalfW), 0.03, pbr.galvanized, 6));
    group.add(createStrut(new THREE.Vector3(trayX, yBridge, bridgeHalfW), new THREE.Vector3(bridgeEndX, yBridge, bridgeHalfW), 0.03, pbr.galvanized, 6));
    for (let bx = -1.0; bx >= bridgeEndX + 0.2; bx -= 0.45) {
      group.add(createStrut(new THREE.Vector3(bx, yBridge, -bridgeHalfW), new THREE.Vector3(bx, yBridge, bridgeHalfW), 0.014, pbr.galvanized, 5));
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Para-raios Franklin claramente ACIMA das Antenas Omni e do Balizador
  // ---------------------------------------------------------------------------
  const apexY = TOWER_APEX_Y; // 54.9m
  const mastH = 6.6; // Topo do mastro em 61.5m (captor chega a ~62.0m)
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.072, mastH, 10), pbr.galvanized);
  mast.position.y = apexY + mastH * 0.5;
  mast.castShadow = true;
  group.add(mast);

  // Captor Franklin com 3 pontas em cobre no ponto mais alto de toda a estação (y = ~62.0m)
  const franklinY = apexY + mastH;
  const franklinBase = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.14, 8), pbr.copperBusbar);
  franklinBase.position.y = franklinY;
  group.add(franklinBase);
  for (let f = 0; f < 3; f++) {
    const a = (f / 3) * Math.PI * 2;
    const tipStart = new THREE.Vector3(0, franklinY + 0.04, 0);
    const tipEnd = new THREE.Vector3(Math.cos(a) * 0.2, franklinY + 0.52, Math.sin(a) * 0.2);
    group.add(createStrut(tipStart, tipEnd, 0.013, pbr.copperBusbar, 5));
  }

  // Luz balizadora aeronáutica protegida dentro do cone do para-raios (y = 59.5m)
  const beaconY = apexY + 4.6;
  group.add(createStrut(new THREE.Vector3(0, beaconY, 0), new THREE.Vector3(0.52, beaconY, 0), 0.025, pbr.galvanized, 6));
  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.14, 12), pbr.darkSteel);
  beaconBase.position.set(0.52, beaconY + 0.03, 0);
  group.add(beaconBase);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), pbr.beaconRed.clone());
  beacon.position.set(0.52, beaconY + 0.22, 0);
  group.add(beacon);

  // Halo suave ao redor da luz balizadora para dar presença imediata à torre à distância
  const beaconHaloMat = new THREE.MeshBasicMaterial({
    color: 0xff3b2f,
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beaconHalo = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 12), beaconHaloMat);
  beaconHalo.position.copy(beacon.position);
  beaconHalo.userData.ignoreRaycast = true;
  group.add(beaconHalo);

  // Hitbox estrutural limpa cobrindo a torre esbelta
  const towerHitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 2.45, 50.0, 4),
    pbr.hitProxyMaterial
  );
  towerHitProxy.rotation.y = Math.PI / 4;
  towerHitProxy.position.y = 26.2;
  towerHitProxy.userData.isHitProxy = true;
  group.add(towerHitProxy);

  return { group, beacon };
}
