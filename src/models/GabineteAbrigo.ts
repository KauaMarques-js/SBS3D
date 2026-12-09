import * as THREE from 'three';
import gsap from 'gsap';
import { SBS_EASES } from '../core/gsapSetup';
import { PBRLibrary, createCable, createStrut } from '../materials/pbrLibrary';

export const SHELTER_ORIGIN = new THREE.Vector3(-7.25, 0.5, 0.0);
export const SHELTER_DIMS = { w: 5.4, h: 3.05, d: 3.2 };

export interface ShelterController {
  group: THREE.Group;
  isOpen(): boolean;
  setOpen(open: boolean, instant?: boolean): void;
  dispose(): void;
}

/**
 * [04] GABINETE / ABRIGO TÉCNICO (Container Corrugado)
 * - Container metálico corrugado bege-oliva com relevo geométrico real e intemperismo
 * - Grade de segurança metálica articulada + porta de aço levemente entreabertas (affordance silenciosa)
 * - Luminária blindada acima da porta + iluminação técnica interna suave vazando pela fresta
 * - Degrau de concreto, janela de passagem (boot) recebendo o feixe coaxial, condensadora de AC e ramal elétrico
 * - Cutaway fluido via GSAP timeline que revela o Rack (02) e Rádio/ERB BT (03) totalmente clicáveis
 */
export function buildGabineteAbrigo(
  pbr: PBRLibrary,
  acUnitCount: 1 | 2 = 1
): ShelterController {
  const group = new THREE.Group();
  group.name = 'Equipment_04_GabineteAbrigo';
  group.position.copy(SHELTER_ORIGIN);

  const { w, h, d } = SHELTER_DIMS;
  const halfW = w * 0.5;
  const halfD = d * 0.5;

  // ---------------------------------------------------------------------------
  // 1. Base de Concreto Elevada + Degrau de Entrada
  // ---------------------------------------------------------------------------
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.65, 0.46, d + 0.65), pbr.concrete);
  slab.position.y = -0.23;
  slab.castShadow = true;
  slab.receiveShadow = true;
  group.add(slab);

  const stepLower = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.2, 0.82), pbr.concrete);
  stepLower.position.set(0.05, -0.34, halfD + 0.48);
  stepLower.castShadow = true;
  stepLower.receiveShadow = true;
  group.add(stepLower);

  const stepUpper = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.22, 0.46), pbr.concreteDark);
  stepUpper.position.set(0.05, -0.14, halfD + 0.3);
  stepUpper.castShadow = true;
  stepUpper.receiveShadow = true;
  group.add(stepUpper);

  // ---------------------------------------------------------------------------
  // 2. Estrutura Fixa do Container (Piso, Paredes Traseira/Laterais, Teto, Cantoneiras ISO)
  // ---------------------------------------------------------------------------
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.1, d - 0.08), pbr.shelterFloor);
  floor.position.y = 0.05;
  floor.receiveShadow = true;
  group.add(floor);

  // Helper para adicionar costelas corrugadas reais nas faces externas (evita caixas lisas)
  const addCorrugatedRibs = (
    parent: THREE.Object3D,
    spanLength: number,
    ribH: number,
    offsetZ: number,
    alongX: boolean,
    mat: THREE.Material,
    skipCenterGap?: { min: number; max: number }
  ) => {
    const pitch = 0.24;
    const count = Math.floor((spanLength - 0.36) / pitch);
    const ribGeo = new THREE.BoxGeometry(alongX ? 0.09 : 0.045, ribH, alongX ? 0.045 : 0.09);
    for (let i = 0; i <= count; i++) {
      const pos = -spanLength * 0.5 + 0.18 + i * pitch;
      if (skipCenterGap && pos > skipCenterGap.min && pos < skipCenterGap.max) continue;
      const rib = new THREE.Mesh(ribGeo, mat);
      if (alongX) {
        rib.position.set(pos, ribH * 0.5 + 0.12, offsetZ);
      } else {
        rib.position.set(offsetZ, ribH * 0.5 + 0.12, pos);
      }
      rib.castShadow = true;
      rib.receiveShadow = true;
      parent.add(rib);
    }
  };

  // Parede Traseira
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), pbr.corrugatedShelter);
  backWall.position.set(0, h * 0.5, -halfD + 0.06);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);
  addCorrugatedRibs(group, w, h - 0.26, -halfD - 0.015, true, pbr.corrugatedShelter);

  // Revestimento interno claro (reflete iluminação técnica)
  const innerBack = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.26, h - 0.22), pbr.shelterInteriorWall);
  innerBack.position.set(0, h * 0.5 + 0.02, -halfD + 0.13);
  group.add(innerBack);

  // Parede Esquerda (-X)
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, d), pbr.corrugatedShelter);
  leftWall.position.set(-halfW + 0.06, h * 0.5, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  group.add(leftWall);
  addCorrugatedRibs(group, d, h - 0.26, -halfW - 0.015, false, pbr.corrugatedShelter);

  const innerLeft = new THREE.Mesh(new THREE.PlaneGeometry(d - 0.26, h - 0.22), pbr.shelterInteriorWall);
  innerLeft.rotation.y = Math.PI / 2;
  innerLeft.position.set(-halfW + 0.13, h * 0.5 + 0.02, 0);
  group.add(innerLeft);

  // Parede Direita (+X, voltada para a torre)
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, d), pbr.corrugatedShelter);
  rightWall.position.set(halfW - 0.06, h * 0.5, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  group.add(rightWall);
  addCorrugatedRibs(group, d, h - 0.26, halfW + 0.015, false, pbr.corrugatedShelter);

  const innerRight = new THREE.Mesh(new THREE.PlaneGeometry(d - 0.26, h - 0.22), pbr.shelterInteriorWall);
  innerRight.rotation.y = -Math.PI / 2;
  innerRight.position.set(halfW - 0.13, h * 0.5 + 0.02, 0);
  group.add(innerRight);

  // Pilares de canto ISO + blocos de içamento (corner castings)
  for (const cx of [-halfW + 0.04, halfW - 0.04]) {
    for (const cz of [-halfD + 0.04, halfD - 0.04]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.15, h + 0.04, 0.15), pbr.corrugatedShelter);
      col.position.set(cx, h * 0.5, cz);
      col.castShadow = true;
      group.add(col);

      const topCast = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.2), pbr.darkSteel);
      topCast.position.set(cx, h + 0.04, cz);
      group.add(topCast);
    }
  }

  // Teto corrugado (opaco quando fechado para zero artefato de transparência; só habilita alpha no cutaway)
  const roofMat = pbr.corrugatedShelter.clone();
  roofMat.transparent = false;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.14, d + 0.14), roofMat);
  roof.position.set(0, h + 0.06, 0);
  roof.castShadow = true;
  roof.receiveShadow = true;
  roof.userData.preserveMaterialInstance = true;
  group.add(roof);

  // ---------------------------------------------------------------------------
  // 3. Janela de Passagem (Waveguide Boot) na parede +X (alinhada à ponte y = 2.58 global -> 2.08 local)
  // ---------------------------------------------------------------------------
  const bootPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.68, 0.96), pbr.galvanized);
  bootPlate.position.set(halfW + 0.06, 2.08, 0);
  bootPlate.castShadow = true;
  group.add(bootPlate);

  // Coifa de proteção contra chuva acima da janela de passagem
  const bootHood = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 1.04), pbr.galvanized);
  bootHood.position.set(halfW + 0.14, 2.44, 0);
  bootHood.rotation.z = -0.18;
  group.add(bootHood);

  // 6 borrachas de vedação (boots) alinhadas aos 6 cabos coaxiais
  for (let i = 0; i < 6; i++) {
    const zOff = (i - 2.5) * 0.105;
    const grommet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.072, 0.14, 10),
      pbr.blackCable
    );
    grommet.rotation.z = Math.PI / 2;
    grommet.position.set(halfW + 0.15, 2.15, zOff);
    group.add(grommet);
  }

  // ---------------------------------------------------------------------------
  // 4. Condensadora(s) de Ar-Condicionado + Ramal Elétrico na parede -X
  //    (MT: 1 unidade externa; AT: 2 unidades redundantes climatizadas)
  // ---------------------------------------------------------------------------
  const acZs = acUnitCount === 2 ? [-0.88, 0.22] : [-0.35];
  acZs.forEach((acZ) => {
    const acGroup = new THREE.Group();
    acGroup.position.set(-halfW - 0.3, 1.52, acZ);
    const acBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, 0.9), pbr.cabinetGray);
    acBox.castShadow = true;
    acGroup.add(acBox);

    const fanCavity = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.04, 14),
      pbr.darkSteel
    );
    fanCavity.rotation.z = Math.PI / 2;
    fanCavity.position.set(-0.23, 0, 0.12);
    acGroup.add(fanCavity);

    const fanRing = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.015, 6, 14), pbr.galvanized);
    fanRing.rotation.y = Math.PI / 2;
    fanRing.position.set(-0.25, 0, 0.12);
    acGroup.add(fanRing);

    // Suportes em L sob a condensadora
    [-0.3, 0.3].forEach((sz) => {
      acGroup.add(createStrut(new THREE.Vector3(0.24, -0.42, sz), new THREE.Vector3(-0.24, -0.42, sz), 0.025, pbr.galvanized, 6));
      acGroup.add(createStrut(new THREE.Vector3(0.24, -0.78, sz), new THREE.Vector3(-0.18, -0.42, sz), 0.02, pbr.galvanized, 6));
    });
    group.add(acGroup);
  });

  // Mastro elétrico de entrada (weatherhead) recebendo os cabos aéreos do poste
  const elecMast = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.85, 8), pbr.galvanized);
  elecMast.position.set(-halfW - 0.1, 2.55, 0.92);
  group.add(elecMast);

  const elecArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.62), pbr.galvanized);
  elecArm.position.set(-halfW - 0.1, 3.38, 0.92);
  group.add(elecArm);

  [0.72, 0.92, 1.12].forEach((iz) => {
    const ins = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.036, 0.09, 8),
      pbr.ceramicInsulator
    );
    ins.position.set(-halfW - 0.1, 3.43, iz);
    group.add(ins);
  });

  // Eletroduto de aterramento descendo para o solo
  group.add(
    createCable(
      [
        new THREE.Vector3(-halfW - 0.1, 1.65, 0.92),
        new THREE.Vector3(-halfW - 0.12, 0.75, 0.92),
        new THREE.Vector3(-halfW - 0.12, -0.42, 0.92),
      ],
      0.028,
      pbr.darkSteel,
      10,
      6
    )
  );

  // ---------------------------------------------------------------------------
  // 5. Frente Cutaway Animada: Parede Frontal com Vão de Porta + Porta + Grade Articulada
  //    + Luminária Blindada acima da porta
  // ---------------------------------------------------------------------------
  const cutawayFront = new THREE.Group();
  cutawayFront.userData.snapshotResetPos = [0, 0, 0];
  const frontMat = pbr.corrugatedShelter.clone();
  frontMat.transparent = true;

  const doorW = 1.12;
  const doorH = 2.26;
  const doorCenterX = 0.05;
  const doorLeftX = doorCenterX - doorW * 0.5;
  const doorRightX = doorCenterX + doorW * 0.5;

  // Segmento esquerdo da parede frontal
  const leftSpan = doorLeftX - -halfW;
  const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(leftSpan, h, 0.12), frontMat);
  frontLeft.position.set(-halfW + leftSpan * 0.5, h * 0.5, halfD - 0.06);
  frontLeft.castShadow = true;
  frontLeft.receiveShadow = true;
  cutawayFront.add(frontLeft);

  // Segmento direito da parede frontal
  const rightSpan = halfW - doorRightX;
  const frontRight = new THREE.Mesh(new THREE.BoxGeometry(rightSpan, h, 0.12), frontMat);
  frontRight.position.set(doorRightX + rightSpan * 0.5, h * 0.5, halfD - 0.06);
  frontRight.castShadow = true;
  frontRight.receiveShadow = true;
  cutawayFront.add(frontRight);

  // Bandeira superior acima da porta
  const transomH = h - doorH - 0.08;
  const frontTop = new THREE.Mesh(new THREE.BoxGeometry(doorW, transomH, 0.12), frontMat);
  frontTop.position.set(doorCenterX, doorH + 0.08 + transomH * 0.5, halfD - 0.06);
  frontTop.castShadow = true;
  cutawayFront.add(frontTop);

  // Costelas corrugadas na parede frontal (pulando o vão da porta)
  addCorrugatedRibs(cutawayFront, w, h - 0.26, halfD + 0.015, true, frontMat, {
    min: doorLeftX - 0.08,
    max: doorRightX + 0.08,
  });

  // Batente metálico da porta
  const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, doorH + 0.06, 0.18), pbr.darkSteel);
  frameLeft.position.set(doorLeftX, doorH * 0.5 + 0.08, halfD - 0.02);
  cutawayFront.add(frameLeft);
  const frameRight = new THREE.Mesh(new THREE.BoxGeometry(0.08, doorH + 0.06, 0.18), pbr.darkSteel);
  frameRight.position.set(doorRightX, doorH * 0.5 + 0.08, halfD - 0.02);
  cutawayFront.add(frameRight);
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.12, 0.08, 0.18), pbr.darkSteel);
  frameTop.position.set(doorCenterX, doorH + 0.1, halfD - 0.02);
  cutawayFront.add(frameTop);

  // Luminária blindada industrial acima da porta (com grade protetora e brilho quente)
  const sconceGroup = new THREE.Group();
  sconceGroup.position.set(doorCenterX, doorH + 0.44, halfD + 0.08);
  const sconceBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.08, 12), pbr.darkSteel);
  sconceBase.rotation.x = Math.PI / 2;
  sconceGroup.add(sconceBase);
  const sconceBulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), pbr.lampGlassWarm);
  sconceBulb.scale.set(1.0, 1.35, 0.85);
  sconceBulb.position.z = 0.05;
  sconceGroup.add(sconceBulb);
  const sconceCage = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.01, 5, 12), pbr.galvanized);
  sconceCage.position.z = 0.06;
  sconceGroup.add(sconceCage);
  cutawayFront.add(sconceGroup);

  // Porta metálica interna (pivô na esquerda — levemente entreaberta em repouso para sinalizar interior!)
  const AJAR_DOOR_ANGLE = -0.24; // ~14° entreaberta
  const AJAR_GRILLE_ANGLE = -0.34; // ~19° entreaberta

  const doorPivot = new THREE.Group();
  doorPivot.position.set(doorLeftX + 0.02, 0.1, halfD - 0.04);
  doorPivot.rotation.y = AJAR_DOOR_ANGLE;
  doorPivot.userData.snapshotResetRotY = AJAR_DOOR_ANGLE;

  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.04, doorH - 0.04, 0.06), frontMat);
  doorLeaf.position.set((doorW - 0.04) * 0.5, (doorH - 0.04) * 0.5, 0);
  doorLeaf.castShadow = true;
  doorPivot.add(doorLeaf);

  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.09), pbr.chromeFastener);
  doorHandle.position.set(doorW - 0.15, 1.05, 0.05);
  doorPivot.add(doorHandle);
  cutawayFront.add(doorPivot);

  // Grade de segurança metálica articulada na entrada (fiel às fotos reais de abrigo SBS)
  const grillePivot = new THREE.Group();
  grillePivot.position.set(doorLeftX - 0.02, 0.1, halfD + 0.08);
  grillePivot.rotation.y = AJAR_GRILLE_ANGLE;
  grillePivot.userData.snapshotResetRotY = AJAR_GRILLE_ANGLE;

  const grilleMat = pbr.galvanized.clone();
  grilleMat.transparent = true;
  const gW = doorW + 0.04;
  const gH = doorH - 0.02;

  // Moldura externa da grade
  grillePivot.add(createStrut(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, gH, 0), 0.024, grilleMat, 6));
  grillePivot.add(createStrut(new THREE.Vector3(gW, 0, 0), new THREE.Vector3(gW, gH, 0), 0.024, grilleMat, 6));
  grillePivot.add(createStrut(new THREE.Vector3(0, 0, 0), new THREE.Vector3(gW, 0, 0), 0.024, grilleMat, 6));
  grillePivot.add(createStrut(new THREE.Vector3(0, gH, 0), new THREE.Vector3(gW, gH, 0), 0.024, grilleMat, 6));
  grillePivot.add(createStrut(new THREE.Vector3(0, gH * 0.48, 0), new THREE.Vector3(gW, gH * 0.48, 0), 0.02, grilleMat, 6));

  // 7 barras verticais da grade de segurança
  for (let b = 1; b <= 7; b++) {
    const bx = (b / 8) * gW;
    grillePivot.add(createStrut(new THREE.Vector3(bx, 0, 0), new THREE.Vector3(bx, gH, 0), 0.013, grilleMat, 6));
  }
  cutawayFront.add(grillePivot);

  // Preserva instâncias de material animadas pelo cutaway GSAP (frontMat / grilleMat)
  cutawayFront.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && (m.material === frontMat || m.material === grilleMat)) {
      m.userData.preserveMaterialInstance = true;
    }
  });

  group.add(cutawayFront);

  // ---------------------------------------------------------------------------
  // 6. Iluminação Técnica Interna (vazamento sutil quando fechado; plena ao abrir)
  // ---------------------------------------------------------------------------
  const ceilingStrip = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.05, 0.18),
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe0f2fe,
      emissiveIntensity: 2.2,
      roughness: 0.3,
    })
  );
  ceilingStrip.position.set(0, h - 0.06, 0.1);
  group.add(ceilingStrip);

  const interiorLight = new THREE.PointLight(0xe6f4ff, 1.85, 8.8, 1.5);
  interiorLight.position.set(0, h - 0.32, 0.25);
  group.add(interiorLight);

  // Luz quente discreta da luminária blindada externa sobre o degrau
  const porchLight = new THREE.PointLight(0xffcf87, 0.65, 4.2, 2.0);
  porchLight.position.set(doorCenterX, doorH + 0.35, halfD + 0.42);
  group.add(porchLight);

  // ---------------------------------------------------------------------------
  // 7. Controle de Cutaway Animado via GSAP Timeline (clean kill & zero leaks)
  // ---------------------------------------------------------------------------
  let opened = false;
  let cutawayTl: gsap.core.Timeline | null = null;

  const setCutawayRaycasting = (enabled: boolean) => {
    cutawayFront.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.userData.ignoreRaycast = !enabled;
      }
    });
  };

  const setOpen = (nextOpen: boolean, instant = false) => {
    if (opened === nextOpen && !instant) return;
    opened = nextOpen;

    if (cutawayTl) {
      cutawayTl.kill();
      cutawayTl = null;
    }

    const dur = instant ? 0 : 0.72;

    if (nextOpen) {
      roofMat.transparent = true;
      roofMat.needsUpdate = true;
      setCutawayRaycasting(false);
      cutawayTl = gsap.timeline({ defaults: { ease: SBS_EASES.camera } });
      cutawayTl
        .addLabel('doorOpen', 0)
        .to(grillePivot.rotation, { y: -1.95, duration: dur * 0.72, ease: SBS_EASES.door }, 'doorOpen')
        .to(doorPivot.rotation, { y: -1.65, duration: dur * 0.72, ease: SBS_EASES.door }, 'doorOpen+=0.05')
        .addLabel('cutaway', 'doorOpen+=0.14')
        .to(frontMat, { opacity: 0.0, duration: dur * 0.72 }, 'cutaway')
        .to(grilleMat, { opacity: 0.0, duration: dur * 0.68 }, 'cutaway')
        .to(
          cutawayFront.position,
          {
            z: 0.75,
            duration: dur * 0.76,
            onComplete: () => {
              cutawayFront.visible = false;
            },
          },
          'cutaway'
        )
        .to(roofMat, { opacity: 0.24, duration: dur * 0.72 }, 'cutaway')
        .to(interiorLight, { intensity: 4.8, duration: dur * 0.8 }, 'doorOpen+=0.08');
    } else {
      cutawayFront.visible = true;
      setCutawayRaycasting(true);
      cutawayTl = gsap.timeline({ defaults: { ease: SBS_EASES.camera } });
      cutawayTl
        .addLabel('restore', 0)
        .to(cutawayFront.position, { z: 0, duration: dur * 0.7 }, 'restore')
        .to(frontMat, { opacity: 1.0, duration: dur * 0.64 }, 'restore')
        .to(grilleMat, { opacity: 1.0, duration: dur * 0.64 }, 'restore')
        .to(
          roofMat,
          {
            opacity: 1.0,
            duration: dur * 0.64,
            onComplete: () => {
              roofMat.transparent = false;
              roofMat.needsUpdate = true;
            },
          },
          'restore'
        )
        .to(doorPivot.rotation, { y: AJAR_DOOR_ANGLE, duration: dur * 0.7, ease: SBS_EASES.door }, 'restore+=0.12')
        .to(grillePivot.rotation, { y: AJAR_GRILLE_ANGLE, duration: dur * 0.72, ease: SBS_EASES.door }, 'restore+=0.16')
        .to(interiorLight, { intensity: 1.85, duration: dur * 0.7 }, 'restore');
    }
  };

  return {
    group,
    isOpen: () => opened,
    setOpen,
    dispose() {
      cutawayTl?.kill();
      frontMat.dispose();
      roofMat.dispose();
      grilleMat.dispose();
    },
  };
}
