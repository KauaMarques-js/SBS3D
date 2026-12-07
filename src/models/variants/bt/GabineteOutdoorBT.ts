import * as THREE from 'three';
import gsap from 'gsap';
import { SBS_EASES } from '../../../core/gsapSetup';
import { PBRLibrary } from '../../../materials/pbrLibrary';
import type { ShelterController } from '../../GabineteAbrigo';
import { createBTCabinetTextures } from './btTextures';

export const BT_PEDESTAL_ORIGIN = new THREE.Vector3(-5.6, 0.08, 0.0);
export const BT_CABINET_ORIGIN = new THREE.Vector3(-6.35, 0.36, 0.0);
export const BT_CABINET_DIMS = { w: 1.08, h: 1.88, d: 0.88 };

/**
 * [04] GABINETE OUTDOOR COMPACTO — PADRÃO BT (Baixo Tráfego)
 * - Pintura eletrostática cinza-claro fosca (roughness 0.58–0.62) com poeira sutil na base e teto inclinado com pingadeira
 * - Pedestal de concreto real (textura 1024px com porosidade, junta de fôrma e AO de contato sob o gabinete e ERB)
 * - Face interna da porta detalhada: dobra perimetral, borracha preta de vedação, varão vertical de 3 pontos,
 *   trinco central e porta-documentos com esquema elétrico legível
 * - Batente com vedação em borracha preta + 3 dobradiças metálicas industriais alinhadas no eixo real de abertura
 * - Iluminação interna equilibrada que revela o Rack Interno (02) sem estourar o teto
 */
export function buildGabineteOutdoorBT(pbr: PBRLibrary): ShelterController {
  const group = new THREE.Group();
  group.name = 'Equipment_04_GabineteOutdoorBT';
  group.position.copy(BT_CABINET_ORIGIN);

  const { w, h, d } = BT_CABINET_DIMS;
  const hw = w * 0.5;
  const hd = d * 0.5;
  const wallT = 0.052;

  const maxAniso = Math.max(8, pbr.terrain.map?.anisotropy ?? 8);
  const tex = createBTCabinetTextures(maxAniso);
  const disposables: Array<{ dispose(): void }> = [tex];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materiais calibrados (fosco industrial realista — zero plástico brilhante)
  const bodyExtMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.sideBodyMap,
      roughness: 0.6,
      metalness: 0.16,
      envMapIntensity: 0.52,
    })
  );

  const bodyPlainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd1d7dd,
      roughness: 0.6,
      metalness: 0.16,
      envMapIntensity: 0.52,
    })
  );

  const innerWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4d9de,
      roughness: 0.64,
      metalness: 0.14,
      envMapIntensity: 0.45,
    })
  );

  const rubberGasketMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1f24,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.15,
    })
  );

  const doorFrontMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.doorExtMap,
      bumpMap: tex.doorExtBump,
      bumpScale: 0.01,
      roughness: 0.58,
      metalness: 0.16,
      envMapIntensity: 0.5,
    })
  );

  const doorInnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.doorIntMap,
      bumpMap: tex.doorIntBump,
      bumpScale: 0.012,
      roughness: 0.62,
      metalness: 0.14,
      envMapIntensity: 0.44,
    })
  );

  const pedestalTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.pedestalTopMap,
      bumpMap: tex.pedestalTopBump,
      bumpScale: 0.026,
      roughness: 0.91,
      metalness: 0.0,
      envMapIntensity: 0.18,
    })
  );

  const pedestalSideMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.pedestalSideMap,
      bumpMap: tex.pedestalSideBump,
      bumpScale: 0.024,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.16,
    })
  );

  const hingeSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b424c,
      roughness: 0.44,
      metalness: 0.72,
      envMapIntensity: 0.7,
    })
  );

  // ---------------------------------------------------------------------------
  // 1. Pedestal Elevado de Concreto Real (com porosidade, junta e AO de contato)
  // ---------------------------------------------------------------------------
  const pedestalMats: THREE.Material[] = [
    pedestalSideMat, // +X
    pedestalSideMat, // -X
    pedestalTopMat, // +Y (com AO pintado sob o Gabinete 04 e ERB 03)
    pedestalSideMat, // -Y
    pedestalSideMat, // +Z
    pedestalSideMat, // -Z
  ];
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.28, 1.56), pedestalMats);
  pedestal.position.set(0.75, -0.14, 0);
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  group.add(pedestal);

  // Fresta de sombra + rodapé metálico estrutural (plinth) sob o gabinete
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.016, 0.085, d + 0.016), pbr.darkSteel);
  plinth.position.y = 0.0425;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Pequena junta de vedação preta no encontro plinth <-> carcaça
  const plinthSeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, 0.01, d + 0.004), rubberGasketMat);
  plinthSeam.position.y = 0.088;
  group.add(plinthSeam);

  // ---------------------------------------------------------------------------
  // 2. Carcaça Metálica Outdoor (interior claro + laterais foscas + teto com pingadeira)
  // ---------------------------------------------------------------------------
  const bodyH = h - 0.092;
  const bodyMidY = 0.092 + bodyH * 0.5;

  // Piso interno metálico claro
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.032, d - 0.04), innerWallMat);
  floor.position.y = 0.106;
  floor.receiveShadow = true;
  group.add(floor);

  // Teto interno claro sob a cobertura externa
  const innerCeiling = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.02, d - 0.06), innerWallMat);
  innerCeiling.position.set(0, h - 0.014, 0);
  group.add(innerCeiling);

  // Parede traseira (cinza fosco fora / chapa clara dentro)
  const backWallMats: THREE.Material[] = [
    bodyPlainMat,
    bodyPlainMat,
    bodyPlainMat,
    bodyPlainMat,
    innerWallMat, // +Z voltado para o interior
    bodyExtMat, // -Z exterior
  ];
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, wallT), backWallMats);
  backWall.position.set(0, bodyMidY, -hd + wallT * 0.5);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Paredes laterais esquerda e direita (face externa com desgaste/poeira; face interna cinza-claro)
  [-1, 1].forEach((side) => {
    const sideMats: THREE.Material[] = [
      side === 1 ? bodyExtMat : innerWallMat, // +X
      side === -1 ? bodyExtMat : innerWallMat, // -X
      bodyPlainMat,
      bodyPlainMat,
      bodyPlainMat,
      bodyPlainMat,
    ];
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, d), sideMats);
    sideWall.position.set(side * (hw - wallT * 0.5), bodyMidY, 0);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    group.add(sideWall);

    // Veneziana lateral compacta com moldura chanfrada e sombra
    const louverFrame = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.34, 0.42), bodyPlainMat);
    louverFrame.position.set(side * (hw + 0.01), h - 0.42, -0.04);
    louverFrame.castShadow = true;
    group.add(louverFrame);

    const louverCore = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.28, 0.36), pbr.darkSteel);
    louverCore.position.set(side * (hw + 0.011), h - 0.42, -0.04);
    group.add(louverCore);
  });

  // Fresta de sombra sob a aba do teto
  const roofReveal = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.018, d + 0.02), rubberGasketMat);
  roofReveal.position.set(0, h + 0.004, 0.005);
  group.add(roofReveal);

  // Teto com leve inclinação e aba de pingadeira contra chuva
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.11, 0.056, d + 0.13), bodyPlainMat);
  roof.position.set(0, h + 0.036, 0.015);
  roof.rotation.x = -0.032; // Leve caimento para trás para escoar água da chuva
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Aba frontal de pingadeira (drip lip)
  const dripLip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.11, 0.024, 0.018), bodyPlainMat);
  dripLip.position.set(0, h + 0.016, hd + 0.072);
  group.add(dripLip);

  // ---------------------------------------------------------------------------
  // 3. Batente Frontal com Borracha Preta de Vedação Perimetral (4 lados)
  // ---------------------------------------------------------------------------
  const gasketThick = 0.022;
  const gasketDepth = 0.02;
  const gasketZ = hd - 0.006;

  const gasketTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, gasketThick, gasketDepth), rubberGasketMat);
  gasketTop.position.set(0, h - 0.014, gasketZ);
  group.add(gasketTop);

  const gasketBot = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, gasketThick, gasketDepth), rubberGasketMat);
  gasketBot.position.set(0, 0.104, gasketZ);
  group.add(gasketBot);

  [-1, 1].forEach((side) => {
    const gasketSide = new THREE.Mesh(
      new THREE.BoxGeometry(gasketThick, bodyH - 0.01, gasketDepth),
      rubberGasketMat
    );
    gasketSide.position.set(side * (hw - wallT + 0.012), bodyMidY, gasketZ);
    group.add(gasketSide);
  });

  // ---------------------------------------------------------------------------
  // 4. Porta Frontal Articulada com Dobradiças Alinhadas e Face Interna Detalhada
  // ---------------------------------------------------------------------------
  const AJAR_ANGLE = -0.22; // ~13° entreaberta como convite sutil de inspeção
  const OPEN_ANGLE = -2.08; // ~-119° aberta para fora à esquerda, deixando o Rack (02) 100% livre

  const pivotX = -hw + 0.018;
  const pivotY = 0.095;
  const pivotZ = hd + 0.004;

  const doorPivot = new THREE.Group();
  doorPivot.position.set(pivotX, pivotY, pivotZ);
  doorPivot.rotation.y = AJAR_ANGLE;
  doorPivot.userData.snapshotResetRotY = -0.14;

  const doorW = w - 0.036;
  const doorH = h - 0.115;
  const doorT = 0.038;

  const doorMaterials: THREE.Material[] = [
    bodyPlainMat, // +X
    bodyPlainMat, // -X
    bodyPlainMat, // +Y
    bodyPlainMat, // -Y
    doorFrontMat, // +Z face externa com venezianas e placa
    doorInnerMat, // -Z face interna com dobra, vedação e esquema elétrico
  ];
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, doorT), doorMaterials);
  doorLeaf.position.set(doorW * 0.5, doorH * 0.5, doorT * 0.5);
  doorLeaf.castShadow = true;
  doorLeaf.receiveShadow = true;
  doorPivot.add(doorLeaf);

  // Dobra perimetral em relevo + cordão 3D de borracha preta de vedação na face interna (-Z) da porta
  const lipD = 0.012;
  const lipT = 0.026;
  const topLip = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.02, lipT, lipD), bodyPlainMat);
  topLip.position.set(doorW * 0.5, doorH - lipT * 0.5, -lipD * 0.5);
  doorPivot.add(topLip);

  const botLip = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.02, lipT, lipD), bodyPlainMat);
  botLip.position.set(doorW * 0.5, lipT * 0.5, -lipD * 0.5);
  doorPivot.add(botLip);

  [lipT * 0.5, doorW - lipT * 0.5].forEach((lx) => {
    const sideLip = new THREE.Mesh(new THREE.BoxGeometry(lipT, doorH - lipT * 2, lipD), bodyPlainMat);
    sideLip.position.set(lx, doorH * 0.5, -lipD * 0.5);
    doorPivot.add(sideLip);
  });

  // Cordão de vedação preto EPDM interno contornando a borda
  const gPad = 0.044;
  const gW = 0.016;
  const gD = 0.008;
  const doorGasketTop = new THREE.Mesh(new THREE.BoxGeometry(doorW - gPad * 2, gW, gD), rubberGasketMat);
  doorGasketTop.position.set(doorW * 0.5, doorH - gPad, -gD * 0.5);
  doorPivot.add(doorGasketTop);

  const doorGasketBot = new THREE.Mesh(new THREE.BoxGeometry(doorW - gPad * 2, gW, gD), rubberGasketMat);
  doorGasketBot.position.set(doorW * 0.5, gPad, -gD * 0.5);
  doorPivot.add(doorGasketBot);

  [gPad, doorW - gPad].forEach((gx) => {
    const doorGasketSide = new THREE.Mesh(
      new THREE.BoxGeometry(gW, doorH - gPad * 2, gD),
      rubberGasketMat
    );
    doorGasketSide.position.set(gx, doorH * 0.5, -gD * 0.5);
    doorPivot.add(doorGasketSide);
  });

  // Varão vertical metálico da fechadura de 3 pontos (lado direito interno da porta)
  const rodX = doorW - 0.088;
  const rodZ = -0.016;
  const lockRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0055, 0.0055, doorH - 0.06, 8),
    pbr.galvanized
  );
  lockRod.position.set(rodX, doorH * 0.5, rodZ);
  doorPivot.add(lockRod);

  // 3 guias do varão (topo, meio-baixo e base)
  [0.18, doorH * 0.52 + 0.36, doorH - 0.18].forEach((gy) => {
    const guide = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.024), pbr.darkSteel);
    guide.position.set(rodX, gy, rodZ + 0.004);
    doorPivot.add(guide);
  });

  // Mecanismo interno do trinco / caixa de engrenagem da cremona (alinhado com a maçaneta externa)
  const lockBox = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.125, 0.028), pbr.darkSteel);
  lockBox.position.set(rodX, doorH * 0.52, rodZ + 0.004);
  doorPivot.add(lockBox);

  // Lingueta metálica central de travamento
  const latchTongue = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.018, 0.008), pbr.chromeFastener);
  latchTongue.position.set(doorW - 0.036, doorH * 0.52, rodZ - 0.004);
  doorPivot.add(latchTongue);

  // Maçaneta escamoteável / fechadura industrial na face externa direita da porta
  const handleBase = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.21, 0.022), pbr.darkSteel);
  handleBase.position.set(doorW - 0.088, doorH * 0.52, doorT + 0.01);
  doorPivot.add(handleBase);

  const handleLever = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.135, 0.026), pbr.chromeFastener);
  handleLever.position.set(doorW - 0.088, doorH * 0.51, doorT + 0.025);
  doorPivot.add(handleLever);

  // 3 dobradiças metálicas industriais alinhadas exatamente no eixo (0, y, 0) de rotação da porta
  [0.24, doorH * 0.5, doorH - 0.24].forEach((hy) => {
    // Pino central da dobradiça no eixo exato de rotação
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.095, 10), hingeSteelMat);
    pin.position.set(0, hy, 0.012);
    doorPivot.add(pin);

    // Aba da dobradiça presa na folha da porta
    const leafTab = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.068, 0.01), hingeSteelMat);
    leafTab.position.set(0.018, hy, 0.022);
    doorPivot.add(leafTab);

    // Aba fixa presa na lateral da carcaça (alinhada ao mesmo Y)
    const frameTab = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.068, 0.036), hingeSteelMat);
    frameTab.position.set(-hw - 0.004, pivotY + hy, hd - 0.012);
    group.add(frameTab);
  });

  group.add(doorPivot);

  // ---------------------------------------------------------------------------
  // 5. Iluminação Interna Suave e Equilibrada (sem estourar o teto)
  // ---------------------------------------------------------------------------
  const ledFixtureMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f2ec,
      emissive: 0xf8f5ec,
      emissiveIntensity: 0.72,
      roughness: 0.35,
    })
  );
  const ledHousing = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.022, 0.044), pbr.galvanized);
  ledHousing.position.set(0, h - 0.032, 0.26);
  group.add(ledHousing);

  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.008, 0.026), ledFixtureMat);
  ledStrip.position.set(0, h - 0.045, 0.26);
  group.add(ledStrip);

  // Luz neutra balanceada posicionada para iluminar LCD, disjuntores, link e bateria sem fundo preto
  const interiorLight = new THREE.PointLight(0xfff9f0, 0.55, 3.1, 1.7);
  interiorLight.position.set(0, h - 0.44, 0.36);
  group.add(interiorLight);

  // ---------------------------------------------------------------------------
  // 6. Controle de Abertura da Porta via GSAP Timeline
  // ---------------------------------------------------------------------------
  let opened = false;
  let doorTl: gsap.core.Timeline | null = null;

  const setOpen = (nextOpen: boolean, instant = false) => {
    if (opened === nextOpen && !instant) return;
    opened = nextOpen;

    doorTl?.kill();
    doorTl = null;

    const dur = instant ? 0 : 0.68;

    doorTl = gsap.timeline();
    doorTl
      .to(
        doorPivot.rotation,
        {
          y: nextOpen ? OPEN_ANGLE : AJAR_ANGLE,
          duration: dur,
          ease: SBS_EASES.door,
        },
        0
      )
      .to(
        interiorLight,
        {
          intensity: nextOpen ? 1.85 : 0.55,
          duration: dur * 0.85,
          ease: 'power2.out',
        },
        0.04
      );
  };

  return {
    group,
    isOpen: () => opened,
    setOpen,
    dispose() {
      doorTl?.kill();
      disposables.forEach((d) => d.dispose());
    },
  };
}
