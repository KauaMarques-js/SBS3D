import * as THREE from 'three';
import { PBRLibrary, createCable } from '../materials/pbrLibrary';
import { SiteTier } from '../presets/siteConfig';
import { SHELTER_ORIGIN } from './GabineteAbrigo';
import { BT_CABINET_ORIGIN } from './variants/bt/GabineteOutdoorBT';

export interface RackBuildResult {
  group: THREE.Group;
  leds: Array<{ mesh: THREE.Mesh; speed: number; phase: number }>;
}

/**
 * [02] RACK INTERNO (19" dentro do Gabinete / Abrigo)
 * - Adapta escala e posicionamento automaticamente para BT (dentro do Gabinete Outdoor Compacto)
 *   ou MT/AT (dentro do Container Abrigo).
 * - Topo: Quadro de DISJUNTORES com trilho DIN, 8 disjuntores (alavancas azuis/pretas) e controlador
 * - Meio: Equipamento de LINK de rede (switch/roteador + patch panel, patch cords e LEDs discretos)
 * - Base: Banco de BATERIAS estacionárias com bornes, barramentos de cobre/chumbo e cabos vermelho/preto
 */
export function buildRackInterno(pbr: PBRLibrary, tier: SiteTier = 'BT'): RackBuildResult {
  const group = new THREE.Group();
  group.name = 'Equipment_02_RackInterno';

  if (tier === 'BT') {
    // Encaixe exato no interior do Gabinete Outdoor Compacto (1.08 x 1.88 x 0.88m)
    group.position.set(BT_CABINET_ORIGIN.x, BT_CABINET_ORIGIN.y + 0.12, BT_CABINET_ORIGIN.z - 0.04);
    group.scale.set(0.64, 0.74, 0.74);
  } else {
    group.position.set(SHELTER_ORIGIN.x - 1.12, SHELTER_ORIGIN.y + 0.1, SHELTER_ORIGIN.z - 0.34);
  }

  const leds: Array<{ mesh: THREE.Mesh; speed: number; phase: number }> = [];

  const rackW = 1.44;
  const rackH = 2.26;
  const rackD = 0.86;

  // ---------------------------------------------------------------------------
  // 1. Estrutura Metálica 19" com Perfis Perfurados
  // ---------------------------------------------------------------------------
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.1, rackD), pbr.darkSteel);
  plinth.position.y = 0.05;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const topFrame = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.08, rackD), pbr.darkSteel);
  topFrame.position.y = rackH - 0.04;
  topFrame.castShadow = true;
  group.add(topFrame);

  // Painel traseiro e laterais fechadas com fendas de ventilação
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(rackW - 0.06, rackH - 0.14, 0.04), pbr.darkSteel);
  backPanel.position.set(0, rackH * 0.5, -rackD * 0.5 + 0.02);
  group.add(backPanel);

  [-1, 1].forEach((side) => {
    const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.04, rackH - 0.14, rackD - 0.08), pbr.darkSteel);
    sidePanel.position.set(side * (rackW * 0.5 - 0.02), rackH * 0.5, 0);
    group.add(sidePanel);

    // Perfis frontais perfurados 19" com furação para porcas-gaiola
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.075, rackH - 0.18, 0.04), pbr.perforatedRail);
    rail.position.set(side * (rackW * 0.5 - 0.08), rackH * 0.5, rackD * 0.5 - 0.04);
    group.add(rail);
  });

  // Barramento vertical de aterramento em cobre na lateral interna direita
  const groundBar = new THREE.Mesh(new THREE.BoxGeometry(0.022, rackH - 0.35, 0.04), pbr.copperBusbar);
  groundBar.position.set(rackW * 0.5 - 0.06, rackH * 0.5, 0.1);
  group.add(groundBar);

  // ---------------------------------------------------------------------------
  // 2. SEÇÃO SUPERIOR — DISJUNTORES (Caixa QDC, Trilho DIN, 8 Disjuntores, Etiquetas)
  // ---------------------------------------------------------------------------
  const qdcY = 1.82;
  const qdcBox = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.54, 0.54), pbr.cabinetGray);
  qdcBox.position.set(0, qdcY, 0.1);
  qdcBox.castShadow = true;
  group.add(qdcBox);

  // Recesso escuro frontal onde fica o trilho DIN
  const dinCavity = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.3, 0.05), pbr.darkSteel);
  dinCavity.position.set(0, qdcY + 0.02, 0.36);
  group.add(dinCavity);

  // Trilho DIN metálico
  const dinRail = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 0.025), pbr.galvanized);
  dinRail.position.set(0, qdcY + 0.02, 0.38);
  group.add(dinRail);

  // 8 Disjuntores detalhados (corpos brancos + alavancas azuis/pretas + terminais)
  for (let i = 0; i < 8; i++) {
    const bx = -0.42 + i * 0.12;
    const isMain = i < 2;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.21, 0.08), pbr.breakerBody);
    body.position.set(bx, qdcY + 0.02, 0.4);
    group.add(body);

    // Alavanca de acionamento (preta nos gerais, azul nos circuitos)
    const toggle = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.045, 0.05),
      isMain ? pbr.breakerBlack : pbr.breakerBlue
    );
    toggle.position.set(bx, qdcY + 0.04, 0.45);
    toggle.rotation.x = -0.25;
    group.add(toggle);

    // Parafusos de borne superior/inferior
    const screwTop = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 6), pbr.chromeFastener);
    screwTop.rotation.x = Math.PI / 2;
    screwTop.position.set(bx, qdcY + 0.09, 0.435);
    group.add(screwTop);
  }

  // Faixa de etiquetagem de circuitos abaixo dos disjuntores
  const labelStrip = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.045, 0.012), pbr.yellowFiber);
  labelStrip.position.set(0, qdcY - 0.17, 0.375);
  group.add(labelStrip);

  // ---------------------------------------------------------------------------
  // 3. SEÇÃO INTERMEDIÁRIA — LINK DE REDE (Switch/Roteador + Patch Panel + Patch Cords + LEDs)
  // ---------------------------------------------------------------------------
  const linkY = 1.24;
  // Prateleira de suporte
  const shelfMid = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.03, 0.72), pbr.darkSteel);
  shelfMid.position.set(0, linkY - 0.18, 0.04);
  group.add(shelfMid);

  // Patch Panel 1U acima do roteador
  const patchPanel = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.11, 0.24), pbr.darkSteel);
  patchPanel.position.set(0, linkY + 0.16, 0.26);
  group.add(patchPanel);

  // Unidade principal de Link / Switch Telecom 2U
  const linkUnit = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.24, 0.62), pbr.galvanized);
  linkUnit.position.set(0, linkY - 0.04, 0.07);
  linkUnit.castShadow = true;
  group.add(linkUnit);

  // Painel frontal escuro com portas RJ45/SFP
  const linkFace = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.18, 0.02), pbr.darkSteel);
  linkFace.position.set(0, linkY - 0.04, 0.385);
  group.add(linkFace);

  // Portas ethernet/SFP
  for (let p = 0; p < 8; p++) {
    const port = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.015), pbr.chromeFastener);
    port.position.set(-0.08 + p * 0.075, linkY - 0.04, 0.395);
    group.add(port);
  }

  // LEDs discretos de atividade (verde/ciano/âmbar)
  const ledColors = [0x22c55e, 0x22c55e, 0x38bdf8, 0x38bdf8, 0xf59e0b];
  ledColors.forEach((col, i) => {
    const ledMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), ledMat);
    led.position.set(-0.48 + i * 0.06, linkY - 0.01, 0.4);
    group.add(led);
    leds.push({ mesh: led, speed: 2.8 + i * 1.1, phase: i * 0.9 });
  });

  // Patch cords curvados conectando patch panel -> switch
  const cordConfigs = [
    { x1: -0.05, x2: -0.08, mat: pbr.blueWire },
    { x1: 0.09, x2: 0.07, mat: pbr.blueWire },
    { x1: 0.24, x2: 0.22, mat: pbr.yellowFiber },
    { x1: 0.38, x2: 0.37, mat: pbr.yellowFiber },
  ];
  cordConfigs.forEach((cfg) => {
    group.add(
      createCable(
        [
          new THREE.Vector3(cfg.x1, linkY + 0.15, 0.39),
          new THREE.Vector3(cfg.x1 + 0.04, linkY + 0.08, 0.49),
          new THREE.Vector3(cfg.x2, linkY - 0.04, 0.41),
        ],
        0.011,
        cfg.mat,
        10,
        6
      )
    );
  });

  // ---------------------------------------------------------------------------
  // 4. SEÇÃO INFERIOR — BANCO DE BATERIAS ESTACIONÁRIAS + BARRAMENTOS + CABOS DC
  // ---------------------------------------------------------------------------
  const batShelf = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.045, 0.76), pbr.darkSteel);
  batShelf.position.set(0, 0.14, 0.02);
  group.add(batShelf);

  const batXs = [-0.43, -0.145, 0.145, 0.43];
  batXs.forEach((bx) => {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.54, 0.64), pbr.batteryBody);
    body.position.set(bx, 0.43, 0.04);
    body.castShadow = true;
    group.add(body);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.258, 0.065, 0.65), pbr.batteryTop);
    lid.position.set(bx, 0.72, 0.04);
    group.add(lid);

    // Bornes positivo (+) e negativo (-) em latão/cobre
    [-0.07, 0.07].forEach((tx, tIdx) => {
      const term = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.022, 0.055, 8),
        tIdx === 0 ? pbr.copperBusbar : pbr.chromeFastener
      );
      term.position.set(bx + tx, 0.77, 0.24);
      group.add(term);
    });
  });

  // Barramentos de interligação em cobre/chumbo entre as baterias em série
  for (let i = 0; i < batXs.length - 1; i++) {
    const midX = (batXs[i] + batXs[i + 1]) * 0.5;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.036), pbr.copperBusbar);
    bar.position.set(midX, 0.79, 0.24);
    group.add(bar);
  }

  // Cabos DC grossos Vermelho (+) e Preto (-) subindo das baterias ao quadro de disjuntores
  group.add(
    createCable(
      [
        new THREE.Vector3(batXs[0] - 0.07, 0.79, 0.24),
        new THREE.Vector3(-0.56, 0.92, 0.28),
        new THREE.Vector3(-0.58, 1.42, 0.22),
        new THREE.Vector3(-0.42, qdcY - 0.12, 0.3),
      ],
      0.018,
      pbr.redWire,
      14,
      6
    )
  );
  group.add(
    createCable(
      [
        new THREE.Vector3(batXs[3] + 0.07, 0.79, 0.24),
        new THREE.Vector3(0.56, 0.92, 0.28),
        new THREE.Vector3(0.58, 1.42, 0.22),
        new THREE.Vector3(0.42, qdcY - 0.12, 0.3),
      ],
      0.018,
      pbr.blackCable,
      14,
      6
    )
  );

  // Hitbox confortável do Rack para toque preciso dentro do abrigo
  const hitProxy = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.34, 1.05), pbr.hitProxyMaterial);
  hitProxy.position.set(0, 1.17, 0.04);
  hitProxy.userData.isHitProxy = true;
  group.add(hitProxy);

  return { group, leds };
}
