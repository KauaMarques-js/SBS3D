import * as THREE from 'three';
import gsap from 'gsap';
import { SBS_EASES } from '../../../core/gsapSetup';
import { PBRLibrary, createCable } from '../../../materials/pbrLibrary';
import type { ShelterController } from '../../GabineteAbrigo';

export const MT_CABINET_ORIGIN = new THREE.Vector3(-5.65, 0.28, 0.0);
export const MT_CABINET_DIMS = { w: 1.12, h: 2.32, d: 0.96 };
export const MT_BATTERY_BOX_OFFSET_X = -1.6; // Centro da caixa de baterias em x = -7.25

/**
 * [04] GABINETE DE INTEMPÉRIE 41U 19" + CAIXA DE INTEMPÉRIE COM BATERIAS — PADRÃO MT / AT
 * Baseado no Memorial Descritivo RISP Mato Grosso:
 * - Gabinete de intempérie 41U 19" (cód. D480001, IP65, RAL 7047) com ar-condicionado integrado
 *   STULZ acoplado à porta frontal e fechadura de 3 pontos.
 * - Caixa de intempérie com baterias ao lado (cód. 276879) sobre a mesma betonilha de concreto,
 *   abrigando 6 baterias 12V 180Ah e interligação inferior ao gabinete 41U.
 */
export interface Gabinete41UMTController extends ShelterController {
  batteryBoxGroup: THREE.Group;
}

export function buildGabinete41UMT(pbr: PBRLibrary): Gabinete41UMTController {
  const group = new THREE.Group();
  group.name = 'Equipment_04_Gabinete41UMT';
  group.position.copy(MT_CABINET_ORIGIN);

  const { w, h, d } = MT_CABINET_DIMS;
  const halfW = w * 0.5;
  const halfD = d * 0.5;
  const wallT = 0.045;

  // ---------------------------------------------------------------------------
  // 1. Betonilha (Base de Concreto Única para Gabinete 41U + Caixa de Baterias)
  // ---------------------------------------------------------------------------
  const padW = 3.2;
  const padH = 0.28;
  const padD = 1.48;
  const pad = new THREE.Mesh(new THREE.BoxGeometry(padW, padH, padD), pbr.concrete);
  pad.position.set(-0.78, -padH * 0.5, 0);
  pad.castShadow = true;
  pad.receiveShadow = true;
  group.add(pad);

  const padChamfer = new THREE.Mesh(
    new THREE.BoxGeometry(padW + 0.14, 0.08, padD + 0.14),
    pbr.concreteDark
  );
  padChamfer.position.set(-0.78, -padH + 0.04, 0);
  padChamfer.receiveShadow = true;
  group.add(padChamfer);

  // ---------------------------------------------------------------------------
  // 2. Gabinete de Intempérie 41U 19" (D480001) — Corpo Fixo
  // ---------------------------------------------------------------------------
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.08, d + 0.04), pbr.darkSteel);
  plinth.position.y = 0.04;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const innerFloor = new THREE.Mesh(
    new THREE.BoxGeometry(w - wallT * 2, 0.03, d - wallT * 2),
    pbr.shelterFloor
  );
  innerFloor.position.set(0, 0.095, 0);
  innerFloor.receiveShadow = true;
  group.add(innerFloor);

  // Parede traseira (-Z)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.08, wallT), pbr.cabinetGray);
  backWall.position.set(0, 0.08 + (h - 0.08) * 0.5, -halfD + wallT * 0.5);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Paredes laterais (-X / +X)
  [-1, 1].forEach((side) => {
    const sideWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallT, h - 0.08, d - wallT),
      pbr.cabinetGray
    );
    sideWall.position.set(side * (halfW - wallT * 0.5), 0.08 + (h - 0.08) * 0.5, 0);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    group.add(sideWall);
  });

  // Teto + pingadeira superior inclinada contra chuva
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.065, d + 0.08), pbr.cabinetGray);
  roof.position.set(0, h + 0.025, 0.01);
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  const dripCap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.03, 0.06), pbr.darkSteel);
  dripCap.position.set(0, h + 0.01, halfD + 0.045);
  dripCap.rotation.x = 0.25;
  group.add(dripCap);

  // Janela/boot de entrada RF na face leste (+X) alinhada ao esteiramento horizontal (y = 2.15m global -> 1.87m local)
  const rfBootFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.42), pbr.darkSteel);
  rfBootFrame.position.set(halfW + 0.03, 1.87, 0);
  rfBootFrame.castShadow = true;
  group.add(rfBootFrame);

  const rfBootSeal = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.32), pbr.blackCable);
  rfBootSeal.position.set(halfW + 0.06, 1.87, 0);
  group.add(rfBootSeal);

  // Iluminação técnica interna (ativada suavemente quando a porta abre)
  const interiorLight = new THREE.PointLight('#eef6ff', 0.0, 4.0, 2);
  interiorLight.position.set(0, h - 0.2, 0.14);
  group.add(interiorLight);

  // ---------------------------------------------------------------------------
  // 3. Porta Frontal Articulada do Gabinete 41U + Ar-Condicionado Integrado STULZ
  // Dobradiça na direita (+X) abrindo para fora/direita, deixando 02, 03 e a Caixa de Baterias (07 à esquerda) 100% livres para clique!
  // ---------------------------------------------------------------------------
  const doorPivot = new THREE.Group();
  doorPivot.position.set(halfW - 0.02, 0.08, halfD);
  group.add(doorPivot);

  const doorH = h - 0.1;
  const doorW = w - 0.04;
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.04), pbr.cabinetGray);
  doorPanel.position.set(-doorW * 0.5, doorH * 0.5, 0);
  doorPanel.castShadow = true;
  doorPanel.receiveShadow = true;
  doorPivot.add(doorPanel);

  // Borracha de vedação IP65 perimetral interna
  const gasket = new THREE.Mesh(
    new THREE.BoxGeometry(doorW - 0.06, doorH - 0.06, 0.015),
    pbr.blackCable
  );
  gasket.position.set(-doorW * 0.5, doorH * 0.5, -0.022);
  doorPivot.add(gasket);

  // Ar-condicionado integrado STULZ CVO20002208000 acoplado na porta frontal (999 x 409 x 286 mm)
  const acW = 0.52;
  const acH = 1.06;
  const acD = 0.28;
  const acBody = new THREE.Mesh(new THREE.BoxGeometry(acW, acH, acD), pbr.galvanized);
  acBody.position.set(-doorW * 0.48, doorH * 0.56, acD * 0.5 + 0.02);
  acBody.castShadow = true;
  acBody.receiveShadow = true;
  doorPivot.add(acBody);

  // Grelhas superior e inferior do ar-condicionado STULZ
  [0.34, -0.32].forEach((dy) => {
    const grille = new THREE.Mesh(new THREE.BoxGeometry(acW - 0.08, 0.24, 0.02), pbr.darkSteel);
    grille.position.set(-doorW * 0.48, doorH * 0.56 + dy, acD + 0.022);
    doorPivot.add(grille);

    for (let s = -2; s <= 2; s++) {
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(acW - 0.1, 0.014, 0.026),
        pbr.galvanized
      );
      slat.position.set(-doorW * 0.48, doorH * 0.56 + dy + s * 0.036, acD + 0.026);
      doorPivot.add(slat);
    }
  });

  // Visor digital de controle do AC
  const acDisplay = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.015), pbr.darkSteel);
  acDisplay.position.set(-doorW * 0.48, doorH * 0.56 + 0.06, acD + 0.022);
  doorPivot.add(acDisplay);

  // Maçaneta / fechadura de 3 pontos (lado esquerdo) + dobradiças reforçadas (lado direito)
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.04), pbr.darkSteel);
  handle.position.set(-doorW + 0.07, doorH * 0.46, 0.035);
  doorPivot.add(handle);

  [0.28, doorH * 0.5, doorH - 0.28].forEach((hy) => {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.07, 8), pbr.darkSteel);
    hinge.position.set(0.0, hy, 0.024);
    doorPivot.add(hinge);
  });

  // ---------------------------------------------------------------------------
  // 4. Caixa de Intempérie com Baterias (cód. 276879) ao lado (-X) — Equipamento 07
  // ---------------------------------------------------------------------------
  const batGroup = new THREE.Group();
  batGroup.name = 'Equipment_07_CaixaBaterias';
  batGroup.position.set(
    MT_CABINET_ORIGIN.x + MT_BATTERY_BOX_OFFSET_X,
    MT_CABINET_ORIGIN.y,
    MT_CABINET_ORIGIN.z
  );

  const batW = 1.24;
  const batH = 0.92;
  const batD = 0.86;

  const batPlinth = new THREE.Mesh(new THREE.BoxGeometry(batW + 0.04, 0.06, batD + 0.04), pbr.darkSteel);
  batPlinth.position.y = 0.03;
  batPlinth.castShadow = true;
  batPlinth.receiveShadow = true;
  batGroup.add(batPlinth);

  // Corpo oco da caixa de baterias (fundo + laterais + piso)
  const batWallT = 0.035;
  const batBack = new THREE.Mesh(
    new THREE.BoxGeometry(batW, batH - 0.06, batWallT),
    pbr.cabinetGray
  );
  batBack.position.set(0, 0.06 + (batH - 0.06) * 0.5, -batD * 0.5 + batWallT * 0.5);
  batBack.castShadow = true;
  batBack.receiveShadow = true;
  batGroup.add(batBack);

  [-1, 1].forEach((side) => {
    const sWall = new THREE.Mesh(
      new THREE.BoxGeometry(batWallT, batH - 0.06, batD - batWallT),
      pbr.cabinetGray
    );
    sWall.position.set(side * (batW * 0.5 - batWallT * 0.5), 0.06 + (batH - 0.06) * 0.5, 0);
    sWall.castShadow = true;
    sWall.receiveShadow = true;
    batGroup.add(sWall);
  });

  const batBottom = new THREE.Mesh(
    new THREE.BoxGeometry(batW - batWallT * 2, 0.03, batD - batWallT * 2),
    pbr.darkSteel
  );
  batBottom.position.set(0, 0.075, 0);
  batGroup.add(batBottom);

  // Teto / tampa superior fixa inclinada para drenagem
  const batRoof = new THREE.Mesh(
    new THREE.BoxGeometry(batW + 0.05, 0.05, batD + 0.06),
    pbr.cabinetGray
  );
  batRoof.position.set(0, batH + 0.015, 0.01);
  batRoof.castShadow = true;
  batGroup.add(batRoof);

  // 6 Baterias 12V 180Ah (2 fileiras x 3 unidades) visíveis ao abrir a porta da caixa
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const bx = (col - 1) * 0.34;
      const bz = (row - 0.5) * 0.32;
      const cell = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.22), pbr.batteryBody);
      cell.position.set(bx, 0.25, bz);
      cell.castShadow = true;
      batGroup.add(cell);

      const cellLid = new THREE.Mesh(
        new THREE.BoxGeometry(0.285, 0.04, 0.225),
        pbr.batteryTop
      );
      cellLid.position.set(bx, 0.42, bz);
      batGroup.add(cellLid);

      // Bornes positivo/negativo
      [-0.08, 0.08].forEach((tx, tIdx) => {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.016, 0.016, 0.03, 8),
          tIdx === 0 ? pbr.copperBusbar : pbr.chromeFastener
        );
        post.position.set(bx + tx, 0.45, bz);
        batGroup.add(post);
      });
    }
  }

  // Porta frontal articulada da caixa de baterias (com fecho para cadeado)
  const batDoorPivot = new THREE.Group();
  batDoorPivot.position.set(-batW * 0.5 + 0.02, 0.06, batD * 0.5);
  batGroup.add(batDoorPivot);

  const batDoorW = batW - 0.04;
  const batDoorH = batH - 0.08;
  const batDoor = new THREE.Mesh(new THREE.BoxGeometry(batDoorW, batDoorH, 0.035), pbr.cabinetGray);
  batDoor.position.set(batDoorW * 0.5, batDoorH * 0.5, 0);
  batDoor.castShadow = true;
  batDoor.receiveShadow = true;
  batDoorPivot.add(batDoor);

  const padlockLatch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.03), pbr.darkSteel);
  padlockLatch.position.set(batDoorW - 0.08, batDoorH * 0.58, 0.025);
  batDoorPivot.add(padlockLatch);
  batDoorPivot.userData.snapshotResetRotY = -0.38;

  // Hitbox invisível confortável para seleção direta da Caixa de Baterias (07)
  const batHitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(batW + 0.16, batH + 0.14, batD + 0.16),
    pbr.hitProxyMaterial
  );
  batHitProxy.position.set(0, batH * 0.5, 0);
  batHitProxy.userData.isHitProxy = true;
  batGroup.add(batHitProxy);

  // Eletroduto galvanizado inferior ligando a Caixa de Baterias ao Gabinete 41U (DC 24V)
  group.add(
    createCable(
      [
        new THREE.Vector3(MT_BATTERY_BOX_OFFSET_X + batW * 0.5 - 0.02, 0.18, -0.14),
        new THREE.Vector3(MT_BATTERY_BOX_OFFSET_X + batW * 0.5 + 0.14, 0.12, -0.14),
        new THREE.Vector3(-halfW - 0.14, 0.12, -0.14),
        new THREE.Vector3(-halfW + 0.02, 0.18, -0.14),
      ],
      0.026,
      pbr.galvanized,
      14,
      8
    )
  );

  // ---------------------------------------------------------------------------
  // 5. Animação GSAP de Abertura (Porta do Gabinete 41U + Porta da Caixa de Baterias)
  // ---------------------------------------------------------------------------
  let openState = false;
  const animState = { progress: 0 };

  const applyOpenProgress = (p: number) => {
    // Porta do gabinete 41U abre +115 graus para frente/direita (sem obstruir a Caixa de Baterias 07 à esquerda)
    doorPivot.rotation.y = THREE.MathUtils.lerp(0.0, Math.PI * 0.64, p);
    // Porta da caixa de baterias abre -98 graus para esquerda mostrando as 6 baterias
    batDoorPivot.rotation.y = THREE.MathUtils.lerp(0.0, -Math.PI * 0.54, p);
    interiorLight.intensity = p * 2.2;
  };

  const openTimeline = gsap.timeline({
    paused: true,
    onUpdate: () => applyOpenProgress(animState.progress),
  });

  openTimeline.to(animState, {
    progress: 1,
    duration: 0.9,
    ease: SBS_EASES.door,
  });

  return {
    group,
    batteryBoxGroup: batGroup,
    isOpen: () => openState,
    setOpen(open: boolean, instant = false) {
      openState = open;
      if (instant) {
        openTimeline.progress(open ? 1 : 0).pause();
        animState.progress = open ? 1 : 0;
        applyOpenProgress(animState.progress);
      } else if (open) {
        openTimeline.play();
      } else {
        openTimeline.reverse();
      }
    },
    dispose() {
      openTimeline.kill();
    },
  };
}
