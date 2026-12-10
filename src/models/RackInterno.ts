import * as THREE from 'three';
import { PBRLibrary, createCable } from '../materials/pbrLibrary';
import { SiteTier } from '../presets/siteConfig';
import { MT_CABINET_ORIGIN } from './variants/mt/Gabinete41UMT';
import { BT_CABINET_ORIGIN, BT_CABINET_ROT_Y } from './variants/bt/GabineteOutdoorBT';
import { createBTRackTextures } from './variants/bt/btTextures';

export interface RackBuildResult {
  group: THREE.Group;
  leds: Array<{ mesh: THREE.Mesh; speed: number; phase: number }>;
  dispose?: () => void;
}

/**
 * [02] RACK INTERNO — VARIANTE BT (fiel à foto real "Parte da ERB"):
 * - Interior em chapa cinza-claro industrial + manta térmica aluminizada na baia inferior
 * - Topo: Grade de ventilação com ranhuras verticais nítidas
 * - Nível superior: Módulo Retificador/Controlador com 2 puxadores metálicos em U, visor LCD escuro e etiqueta
 * - Nível intermediário: Painel DISJUNTORES com janela DIN e 10 mini-disjuntores proporcionais (alavancas azuis)
 * - Base: Equipamento de LINK compacto preto-fosco (esquerda) + Banco robusto de BATERIA com tampas vermelhas (centro-direita)
 */
function buildRackInternoBT(pbr: PBRLibrary): RackBuildResult {
  const group = new THREE.Group();
  group.name = 'Equipment_02_RackInterno';
  // Encaixe em escala real 1:1 dentro da cavidade do Gabinete Outdoor BT (y = piso interno 0.12)
  group.position.set(BT_CABINET_ORIGIN.x, BT_CABINET_ORIGIN.y + 0.12, BT_CABINET_ORIGIN.z);
  group.rotation.y = BT_CABINET_ROT_Y;
  group.userData.snapshotResetRotY = 0;

  const leds: Array<{ mesh: THREE.Mesh; speed: number; phase: number }> = [];
  const disposables: Array<{ dispose(): void }> = [];

  const maxAniso = Math.max(8, pbr.terrain.map?.anisotropy ?? 8);
  const tex = createBTRackTextures(maxAniso);
  disposables.push(tex);

  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materiais industriais claros e foscos fiéis à foto real
  const lightSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd5dade,
      roughness: 0.56,
      metalness: 0.22,
      envMapIntensity: 0.55,
    })
  );

  const zincRailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xbac2ca,
      roughness: 0.44,
      metalness: 0.55,
      envMapIntensity: 0.65,
    })
  );

  const louverFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.louverMap,
      bumpMap: tex.louverBump,
      bumpScale: 0.012,
      roughness: 0.55,
      metalness: 0.24,
    })
  );

  const rectifierFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.rectifierMap,
      bumpMap: tex.rectifierBump,
      bumpScale: 0.008,
      roughnessMap: tex.rectifierRough,
      roughness: 1.0,
      metalness: 0.18,
    })
  );

  const breakerFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.breakerMap,
      bumpMap: tex.breakerBump,
      bumpScale: 0.01,
      roughness: 0.56,
      metalness: 0.2,
    })
  );

  const thermalLiningMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.thermalMap,
      bumpMap: tex.thermalBump,
      bumpScale: 0.014,
      roughness: 0.48,
      metalness: 0.42,
      envMapIntensity: 0.65,
    })
  );

  const linkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d2126,
      roughness: 0.72,
      metalness: 0.18,
    })
  );

  const batteryFrontMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.batteryLabelMap,
      roughness: 0.74,
      metalness: 0.06,
    })
  );

  const batterySideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f2328,
      roughness: 0.78,
      metalness: 0.06,
    })
  );

  const batteryRedLidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb53328,
      roughness: 0.52,
      metalness: 0.08,
    })
  );

  const miniBreakerBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe7ecf0,
      roughness: 0.42,
      metalness: 0.04,
    })
  );

  const miniBreakerMainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd2d9,
      roughness: 0.46,
      metalness: 0.05,
    })
  );

  const miniBreakerBlueLeverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d64b8,
      roughness: 0.36,
      metalness: 0.05,
    })
  );

  const miniBreakerDarkLeverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262d36,
      roughness: 0.42,
      metalness: 0.08,
    })
  );

  const rackW = 0.88;
  const rackH = 1.68;
  const rackD = 0.7;

  // ---------------------------------------------------------------------------
  // 1. Estrutura Interna Clara (perfis 19" zincados + manta térmica na baia inferior)
  // ---------------------------------------------------------------------------
  // Prateleira/piso metálico claro inferior
  const bottomShelf = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.024, rackD), lightSteelMat);
  bottomShelf.position.set(0, 0.012, 0);
  bottomShelf.receiveShadow = true;
  group.add(bottomShelf);

  // Revestimento térmico aluminizado no compartimento inferior (fundo e laterais baixas)
  const lowerBackThermal = new THREE.Mesh(new THREE.PlaneGeometry(rackW - 0.02, 0.84), thermalLiningMat);
  lowerBackThermal.position.set(0, 0.44, -rackD * 0.5 + 0.012);
  group.add(lowerBackThermal);

  [-1, 1].forEach((side) => {
    const lowerSideThermal = new THREE.Mesh(
      new THREE.PlaneGeometry(rackD - 0.04, 0.84),
      thermalLiningMat
    );
    lowerSideThermal.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    lowerSideThermal.position.set(side * (rackW * 0.5 - 0.01), 0.44, 0);
    group.add(lowerSideThermal);

    // Perfis verticais 19" furados em aço zincado claro
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.036, rackH - 0.04, 0.03), zincRailMat);
    rail.position.set(side * (rackW * 0.5 - 0.024), rackH * 0.5, 0.31);
    group.add(rail);
  });

  // Prateleira intermediária dividindo a parte de força (topo) da baia inferior (Link + Bateria)
  const midDivider = new THREE.Mesh(new THREE.BoxGeometry(rackW - 0.04, 0.022, rackD - 0.06), lightSteelMat);
  midDivider.position.set(0, 0.835, 0.01);
  midDivider.receiveShadow = true;
  group.add(midDivider);

  // ---------------------------------------------------------------------------
  // 2. TOPO (y = 1.49..1.65) — GRADE DE VENTILAÇÃO COM RANHURAS VERTICAIS
  // ---------------------------------------------------------------------------
  const louverMats: THREE.Material[] = [
    lightSteelMat,
    lightSteelMat,
    lightSteelMat,
    lightSteelMat,
    louverFaceMat,
    lightSteelMat,
  ];
  const louverPanel = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.16, 0.03), louverMats);
  louverPanel.position.set(0, 1.57, 0.325);
  group.add(louverPanel);

  // ---------------------------------------------------------------------------
  // 3. NÍVEL SUPERIOR (y = 1.13..1.47) — MÓDULO RETIFICADOR / CONTROLE DE ENERGIA
  // ---------------------------------------------------------------------------
  const rectMats: THREE.Material[] = [
    lightSteelMat,
    lightSteelMat,
    lightSteelMat,
    lightSteelMat,
    rectifierFaceMat,
    lightSteelMat,
  ];
  const rectifierBox = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.34, 0.44), rectMats);
  rectifierBox.position.set(0, 1.305, 0.12);
  rectifierBox.castShadow = true;
  rectifierBox.receiveShadow = true;
  group.add(rectifierBox);

  // Dois puxadores metálicos finos (alças verticais em U na esquerda e direita, alinhados aos parafusos)
  [-0.275, 0.275].forEach((hx) => {
    const handleGroup = new THREE.Group();
    handleGroup.position.set(hx, 1.305, 0.34);

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.175, 8), pbr.chromeFastener);
    bar.position.set(0, 0, 0.032);
    handleGroup.add(bar);

    [-0.087, 0.087].forEach((sy) => {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.034, 8), pbr.chromeFastener);
      stand.rotation.x = Math.PI / 2;
      stand.position.set(0, sy, 0.016);
      handleGroup.add(stand);
    });

    group.add(handleGroup);
  });

  // LED discreto de operação normal no controlador do retificador
  const rectLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.25,
      roughness: 0.25,
    })
  );
  const rectLed = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 8), rectLedMat);
  rectLed.position.set(-0.04, 1.24, 0.342);
  group.add(rectLed);
  leds.push({ mesh: rectLed, speed: 1.8, phase: 0.2 });

  // Cabo de serviço/telemetria saindo do conector preto inferior direito do retificador (como na foto)
  group.add(
    createCable(
      [
        new THREE.Vector3(0.166, 1.22, 0.342),
        new THREE.Vector3(0.24, 1.18, 0.365),
        new THREE.Vector3(0.35, 1.11, 0.355),
        new THREE.Vector3(0.415, 1.01, 0.29),
        new THREE.Vector3(0.415, 0.85, 0.2),
      ],
      0.0065,
      pbr.blackCable,
      12,
      6
    )
  );

  // ---------------------------------------------------------------------------
  // 4. NÍVEL INTERMEDIÁRIO (y = 0.85..1.12) — PAINEL DE DISJUNTORES (TRILHO DIN)
  // ---------------------------------------------------------------------------
  const breakerMats: THREE.Material[] = [
    lightSteelMat,
    lightSteelMat,
    lightSteelMat,
    lightSteelMat,
    breakerFaceMat,
    lightSteelMat,
  ];
  const breakerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.27, 0.4), breakerMats);
  breakerPanel.position.set(0, 0.985, 0.14);
  breakerPanel.castShadow = true;
  breakerPanel.receiveShadow = true;
  group.add(breakerPanel);

  // Trilho DIN metálico dentro da janela retangular embutida (centro-direita)
  const dinRail = new THREE.Mesh(new THREE.BoxGeometry(0.385, 0.022, 0.008), pbr.galvanized);
  dinRail.position.set(0.123, 0.998, 0.342);
  group.add(dinRail);

  // 10 mini-disjuntores proporcionais (18mm em escala real: 2 gerais cinza/preto + 8 circuitos alavanca azul)
  const breakerCount = 10;
  const breakerPitch = 0.038;
  const firstBx = -0.048;

  for (let i = 0; i < breakerCount; i++) {
    const bx = firstBx + i * breakerPitch;
    const isMain = i < 2;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.094, 0.034),
      isMain ? miniBreakerMainMat : miniBreakerBodyMat
    );
    body.position.set(bx, 0.998, 0.355);
    group.add(body);

    // Alavanca estreita e proporcional (preta nos 2 gerais, azul industrial nos 8 circuitos)
    const lever = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.019, 0.022),
      isMain ? miniBreakerDarkLeverMat : miniBreakerBlueLeverMat
    );
    lever.position.set(bx, 1.006, 0.376);
    lever.rotation.x = -0.28;
    group.add(lever);

    // Pequeno parafuso de borne metálico no topo do disjuntor
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.008, 6), pbr.chromeFastener);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(bx, 1.034, 0.371);
    group.add(screw);
  }

  // LED de energia AC no canto esquerdo do painel de disjuntores
  const acLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.3,
      roughness: 0.25,
    })
  );
  const acLed = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), acLedMat);
  acLed.position.set(-0.293, 1.06, 0.342);
  group.add(acLed);
  leds.push({ mesh: acLed, speed: 1.2, phase: 1.1 });

  // ---------------------------------------------------------------------------
  // 5. COMPARTIMENTO INFERIOR — LINK (ESQUERDA) + BATERIA ESTACIONÁRIA (CENTRO-DIREITA)
  // ---------------------------------------------------------------------------
  // 5A. Equipamento compacto de LINK (preto-fosco apoiado na prateleira inferior esquerda)
  const linkUnit = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.33, 0.28), linkMat);
  linkUnit.position.set(-0.295, 0.19, 0.1);
  linkUnit.castShadow = true;
  linkUnit.receiveShadow = true;
  group.add(linkUnit);

  // Painel frontal discreto de portas no equipamento LINK
  const linkBezel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.042, 0.012), pbr.darkSteel);
  linkBezel.position.set(-0.295, 0.305, 0.242);
  group.add(linkBezel);

  // 2 LEDs de atividade do Link (verde + âmbar discreto)
  [
    { x: -0.35, col: 0x22c55e, spd: 3.6, ph: 0.4 },
    { x: -0.325, col: 0xf59e0b, spd: 5.1, ph: 1.8 },
  ].forEach((cfg) => {
    const lMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: cfg.col,
        emissive: cfg.col,
        emissiveIntensity: 1.35,
        roughness: 0.25,
      })
    );
    const lMesh = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 6), lMat);
    lMesh.position.set(cfg.x, 0.305, 0.249);
    group.add(lMesh);
    leds.push({ mesh: lMesh, speed: cfg.spd, phase: cfg.ph });
  });

  // 3 cabos finos organizados saindo do equipamento LINK (sem arcos flutuantes)
  const linkCables = [
    {
      pts: [
        new THREE.Vector3(-0.295, 0.29, 0.244),
        new THREE.Vector3(-0.34, 0.22, 0.265),
        new THREE.Vector3(-0.395, 0.14, 0.21),
        new THREE.Vector3(-0.41, 0.42, 0.12),
        new THREE.Vector3(-0.39, 0.83, 0.06),
      ],
      mat: pbr.blueWire,
    },
    {
      pts: [
        new THREE.Vector3(-0.265, 0.29, 0.244),
        new THREE.Vector3(-0.305, 0.19, 0.26),
        new THREE.Vector3(-0.38, 0.11, 0.19),
        new THREE.Vector3(-0.4, 0.44, 0.08),
        new THREE.Vector3(-0.37, 0.83, 0.02),
      ],
      mat: pbr.blackCable,
    },
    {
      pts: [
        new THREE.Vector3(-0.235, 0.29, 0.244),
        new THREE.Vector3(-0.26, 0.16, 0.255),
        new THREE.Vector3(-0.355, 0.08, 0.18),
        new THREE.Vector3(-0.385, 0.38, 0.04),
      ],
      mat: pbr.yellowFiber,
    },
  ];
  linkCables.forEach((lc) => {
    group.add(createCable(lc.pts, 0.0055, lc.mat, 12, 6));
  });

  // 5B. Banco de Baterias Estacionárias Robustas (Centro-Direita — corpo preto-grafite + tampa vermelha #b53328)
  const batW = 0.51;
  const batH = 0.43;
  const batD = 0.235;
  const batX = 0.115;

  const batBodyMats: THREE.Material[] = [
    batterySideMat,
    batterySideMat,
    batterySideMat,
    batterySideMat,
    batteryFrontMat, // frente com selo técnico VRLA 12V 105Ah
    batterySideMat,
  ];

  // Dois monoblocos largos e robustos (frontal + traseiro) preenchendo a baia centro-direita
  [0.145, -0.115].forEach((bz, idx) => {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(batW, batH, batD),
      idx === 0 ? batBodyMats : batterySideMat
    );
    body.position.set(batX, 0.024 + batH * 0.5, bz);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Tampa superior vermelha industrial (#b53328) com leve sobressaliência
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(batW + 0.012, 0.056, batD + 0.01),
      batteryRedLidMat
    );
    lid.position.set(batX, 0.024 + batH + 0.028, bz);
    lid.castShadow = true;
    group.add(lid);

    // Régua de tampas de válvulas VRLA sobre a tampa vermelha
    const ventStrip = new THREE.Mesh(
      new THREE.BoxGeometry(batW * 0.66, 0.014, 0.055),
      batteryRedLidMat
    );
    ventStrip.position.set(batX, 0.024 + batH + 0.062, bz);
    group.add(ventStrip);

    // Bornes metálicos (+) e (-) + parafusos
    [-0.175, 0.175].forEach((tx, tIdx) => {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.016, 0.036, 8),
        tIdx === 0 ? pbr.copperBusbar : pbr.chromeFastener
      );
      post.position.set(batX + tx, 0.024 + batH + 0.072, bz + 0.06);
      group.add(post);

      // Capa protetora de borne (vermelha no +, preta no -)
      const boot = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, 0.024, 0.048),
        tIdx === 0 ? batteryRedLidMat : linkMat
      );
      boot.position.set(batX + tx, 0.024 + batH + 0.088, bz + 0.06);
      group.add(boot);
    });
  });

  // Ponte metálica de interligação entre os dois bancos (série)
  const bridgeBar = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, 0.28), pbr.copperBusbar);
  bridgeBar.position.set(batX - 0.175, 0.024 + batH + 0.084, 0.075);
  group.add(bridgeBar);

  // Cabos DC Vermelho (+) e Preto (-) subindo discretamente das baterias ao painel de disjuntores (como na foto)
  const termTopY = 0.024 + batH + 0.088;
  group.add(
    createCable(
      [
        new THREE.Vector3(batX - 0.175, termTopY, 0.205),
        new THREE.Vector3(batX - 0.15, termTopY + 0.11, 0.15),
        new THREE.Vector3(batX - 0.08, 0.72, 0.08),
        new THREE.Vector3(batX - 0.04, 0.85, 0.06),
      ],
      0.011,
      pbr.redWire,
      12,
      6
    )
  );
  group.add(
    createCable(
      [
        new THREE.Vector3(batX + 0.175, termTopY, 0.205),
        new THREE.Vector3(batX + 0.16, termTopY + 0.12, 0.16),
        new THREE.Vector3(batX + 0.09, 0.72, 0.1),
        new THREE.Vector3(batX + 0.06, 0.85, 0.08),
      ],
      0.011,
      pbr.blackCable,
      12,
      6
    )
  );

  // Hitbox confortável do Rack para toque preciso dentro do gabinete aberto
  const hitProxy = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.7, 0.76), pbr.hitProxyMaterial);
  hitProxy.position.set(0, 0.85, 0.02);
  hitProxy.userData.isHitProxy = true;
  group.add(hitProxy);

  return {
    group,
    leds,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * [02] RACK INTERNO (19" dentro do Gabinete / Abrigo)
 * - BT: versão fotorrealista dedicada fiel à foto real "Parte da ERB"
 * - MT/AT: bastidor 19" preservado para o Container Abrigo de médio/alto tráfego
 */
export function buildRackInterno(pbr: PBRLibrary, tier: SiteTier = 'BT'): RackBuildResult {
  if (tier === 'BT') {
    return buildRackInternoBT(pbr);
  }

  const group = new THREE.Group();
  group.name = 'Equipment_02_RackInterno';
  group.position.set(MT_CABINET_ORIGIN.x, MT_CABINET_ORIGIN.y + 0.1, MT_CABINET_ORIGIN.z - 0.04);

  const leds: Array<{ mesh: THREE.Mesh; speed: number; phase: number }> = [];

  const rackW = 0.84;
  const rackH = 2.08;
  const rackD = 0.68;

  // Estrutura Metálica 19" 41U dentro do Gabinete de Intempérie MT/AT
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.06, rackD), pbr.darkSteel);
  plinth.position.y = 0.03;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const topFrame = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.06, rackD), pbr.darkSteel);
  topFrame.position.y = rackH - 0.03;
  topFrame.castShadow = true;
  group.add(topFrame);

  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(rackW - 0.05, rackH - 0.12, 0.03), pbr.darkSteel);
  backPanel.position.set(0, rackH * 0.5, -rackD * 0.5 + 0.015);
  group.add(backPanel);

  [-1, 1].forEach((side) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, rackH - 0.12, 0.035), pbr.perforatedRail);
    rail.position.set(side * (rackW * 0.5 - 0.05), rackH * 0.5, rackD * 0.5 - 0.03);
    group.add(rail);
  });

  const groundBar = new THREE.Mesh(new THREE.BoxGeometry(0.018, rackH - 0.24, 0.03), pbr.copperBusbar);
  groundBar.position.set(rackW * 0.5 - 0.04, rackH * 0.5, 0.08);
  group.add(groundBar);

  // 1. Topo: Combinador de Cavidades / Multiacoplador RF (1.9 / 1.10)
  const rfShelf = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.025, 0.54), pbr.darkSteel);
  rfShelf.position.set(0, 1.68, 0.02);
  group.add(rfShelf);

  const combinerUnit = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.24, 0.46), pbr.darkSteel);
  combinerUnit.position.set(0, 1.82, 0.05);
  combinerUnit.castShadow = true;
  group.add(combinerUnit);

  for (let c = 0; c < 4; c++) {
    const cavity = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.18, 10),
      pbr.galvanized
    );
    cavity.rotation.x = Math.PI / 2;
    cavity.position.set(-0.21 + c * 0.14, 1.82, 0.29);
    group.add(cavity);
  }

  // 2. Meio-inferior (y = 0.78..1.14): Rack MNI + Switch MNI + MSYNC + SNI Ethernet (1.4 - 1.7)
  const mniShelf = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.025, 0.54), pbr.darkSteel);
  mniShelf.position.set(0, 0.74, 0.02);
  group.add(mniShelf);

  const mniChassis = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.3, 0.48), pbr.galvanized);
  mniChassis.position.set(0, 0.91, 0.04);
  mniChassis.castShadow = true;
  group.add(mniChassis);

  const ledGreenMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.3,
  });
  const ledAmberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.25,
  });

  // Cartões Eurocard verticais no Rack MNI (MSYNC, Switch MNI, SNI Ethernet)
  for (let slot = 0; slot < 6; slot++) {
    const sx = -0.25 + slot * 0.1;
    const cardFace = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.24, 0.02), pbr.darkSteel);
    cardFace.position.set(sx, 0.91, 0.285);
    group.add(cardFace);

    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.009, 6, 6),
      slot % 2 === 0 ? ledGreenMat : ledAmberMat
    );
    led.position.set(sx, 0.98, 0.298);
    group.add(led);
    leds.push({ mesh: led, speed: 2.0 + slot * 0.45, phase: slot * 0.9 });
  }

  // 3. Base (y = 0.20..0.64): Sistema de Alimentação PSI AC 3000 EM / PSIM 2000 (1.2) + Disjuntores
  const psiShelf = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.028, 0.56), pbr.darkSteel);
  psiShelf.position.set(0, 0.16, 0.02);
  group.add(psiShelf);

  const psiRack = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.4, 0.48), pbr.cabinetGray);
  psiRack.position.set(0, 0.38, 0.04);
  psiRack.castShadow = true;
  group.add(psiRack);

  // 4 módulos retificadores PSIM 2000 + módulo de controle
  for (let m = 0; m < 4; m++) {
    const mx = -0.24 + m * 0.13;
    const psim = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.22, 0.03), pbr.darkSteel);
    psim.position.set(mx, 0.42, 0.285);
    group.add(psim);

    const psimLed = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), ledGreenMat);
    psimLed.position.set(mx + 0.03, 0.49, 0.302);
    group.add(psimLed);
    leds.push({ mesh: psimLed, speed: 1.4, phase: m * 0.6 });
  }

  // Disjuntores de proteção AC/Bateria abaixo dos retificadores
  for (let b = 0; b < 5; b++) {
    const bx = -0.22 + b * 0.11;
    const breaker = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.04), pbr.breakerBody);
    breaker.position.set(bx, 0.24, 0.29);
    group.add(breaker);
  }

  // Hitboxes separados (superior = Combinador RF, inferior = MNI + PSI) deixando o vão da BSR TETRA (03) 100% livre para clique!
  const hitProxyLower = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.1, 0.72), pbr.hitProxyMaterial);
  hitProxyLower.position.set(0, 0.58, 0.02);
  hitProxyLower.userData.isHitProxy = true;
  group.add(hitProxyLower);

  const hitProxyUpper = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.42, 0.72), pbr.hitProxyMaterial);
  hitProxyUpper.position.set(0, 1.88, 0.02);
  hitProxyUpper.userData.isHitProxy = true;
  group.add(hitProxyUpper);

  return { group, leds };
}
