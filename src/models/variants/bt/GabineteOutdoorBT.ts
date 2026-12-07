import * as THREE from 'three';
import gsap from 'gsap';
import { SBS_EASES } from '../../../core/gsapSetup';
import { PBRLibrary } from '../../../materials/pbrLibrary';
import type { ShelterController } from '../../GabineteAbrigo';

export const BT_PEDESTAL_ORIGIN = new THREE.Vector3(-5.6, 0.08, 0.0);
export const BT_CABINET_ORIGIN = new THREE.Vector3(-6.35, 0.36, 0.0);
export const BT_CABINET_DIMS = { w: 1.08, h: 1.88, d: 0.88 };

/**
 * Gera textura procedural da porta frontal do Gabinete Outdoor Compacto BT:
 * venezianas de ventilação superior/inferior, junta de borracha perimetral,
 * detalhe de fechadura industrial e leve poeira na base.
 */
function createOutdoorDoorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 896;
  const ctx = canvas.getContext('2d')!;

  // Pintura eletrostática industrial cinza-claro
  const grad = ctx.createLinearGradient(0, 0, 512, 896);
  grad.addColorStop(0, '#dbe2e9');
  grad.addColorStop(0.65, '#cad3dc');
  grad.addColorStop(1, '#bac4ce');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 896);

  // Borracha de vedação escura perimetral + chanfro interno
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 492, 876);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, 468, 852);

  // Venezianas superiores de exaustão térmica
  ctx.fillStyle = '#3b4754';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(68, 76 + i * 22, 376, 9);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(68, 85 + i * 22, 376, 2);
    ctx.fillStyle = '#3b4754';
  }

  // Placa técnica discreta no terço superior
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(68, 248, 178, 56);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 16px Inter, sans-serif';
  ctx.fillText('GABINETE OUTDOOR', 80, 272);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '600 13px Inter, sans-serif';
  ctx.fillText('SBS • ERB BT • IP55', 80, 293);

  // Venezianas inferiores de admissão de ar (com tela anti-poeira)
  ctx.fillStyle = '#3b4754';
  for (let i = 0; i < 7; i++) {
    ctx.fillRect(68, 636 + i * 22, 376, 9);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fillRect(68, 645 + i * 22, 376, 2);
    ctx.fillStyle = '#3b4754';
  }

  // Leve poeira/terra na base por exposição em campo aberto
  const dust = ctx.createLinearGradient(0, 760, 0, 896);
  dust.addColorStop(0, 'rgba(116, 96, 72, 0)');
  dust.addColorStop(1, 'rgba(116, 96, 72, 0.28)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, 760, 512, 136);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * [04] GABINETE OUTDOOR COMPACTO — PADRÃO BT (Baixo Tráfego)
 * - Armário metálico outdoor industrial cinza-claro (~1.88m) sobre base elevada de concreto
 * - Venezianas laterais/frontais, pingadeira superior, borracha de vedação e fechadura tipo cremona
 * - Porta frontal articulada em dobradiça que abre suavemente para fora via GSAP,
 *   revelando o Rack Interno (02) iluminado sem obstrução
 */
export function buildGabineteOutdoorBT(pbr: PBRLibrary): ShelterController {
  const group = new THREE.Group();
  group.name = 'Equipment_04_GabineteOutdoorBT';
  group.position.copy(BT_CABINET_ORIGIN);

  const { w, h, d } = BT_CABINET_DIMS;
  const hw = w * 0.5;
  const hd = d * 0.5;
  const wallT = 0.055;

  const doorTex = createOutdoorDoorTexture();
  const doorFrontMat = new THREE.MeshStandardMaterial({
    map: doorTex,
    roughness: 0.48,
    metalness: 0.34,
  });

  // ---------------------------------------------------------------------------
  // 1. Base Elevada de Concreto (pedestal compartilhado pelo Gabinete 04 e ERB BT 03)
  // ---------------------------------------------------------------------------
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.28, 1.56), pbr.concrete);
  pedestal.position.set(0.75, -0.14, 0);
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  group.add(pedestal);

  // Rodapé metálico escuro (plinth) sob o gabinete
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.09, d + 0.02), pbr.darkSteel);
  plinth.position.y = 0.045;
  plinth.castShadow = true;
  group.add(plinth);

  // ---------------------------------------------------------------------------
  // 2. Carcaça Metálica Outdoor (fundo, laterais, piso e teto com pingadeira)
  // ---------------------------------------------------------------------------
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.04, d - 0.04), pbr.darkSteel);
  floor.position.y = 0.1;
  group.add(floor);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.09, wallT), pbr.cabinetGray);
  backWall.position.set(0, 0.09 + (h - 0.09) * 0.5, -hd + wallT * 0.5);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Revestimento interno claro (reflete iluminação técnica)
  const innerBack = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.12, h - 0.16), pbr.shelterInteriorWall);
  innerBack.position.set(0, 0.09 + (h - 0.09) * 0.5, -hd + wallT + 0.005);
  group.add(innerBack);

  [-1, 1].forEach((side) => {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, h - 0.09, d), pbr.cabinetGray);
    sideWall.position.set(side * (hw - wallT * 0.5), 0.09 + (h - 0.09) * 0.5, 0);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    group.add(sideWall);

    // Veneziana lateral compacta de ventilação
    const louverBox = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.44), pbr.darkSteel);
    louverBox.position.set(side * (hw + 0.012), h - 0.42, -0.04);
    group.add(louverBox);
  });

  // Teto com aba de pingadeira inclinada contra chuva
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.07, d + 0.12), pbr.cabinetGray);
  roof.position.set(0, h + 0.025, 0.02);
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Borracha de vedação frontal na moldura da boca do gabinete
  const gasketTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.03, 0.03), pbr.darkSteel);
  gasketTop.position.set(0, h - 0.02, hd - 0.01);
  group.add(gasketTop);

  // ---------------------------------------------------------------------------
  // 3. Porta Frontal Articulada em Dobradiça (levemente entreaberta -> abre -118° via GSAP)
  // ---------------------------------------------------------------------------
  const AJAR_ANGLE = -0.22; // ~13° entreaberta como convite sutil de inspeção
  const OPEN_ANGLE = -2.08; // ~-119° aberta para fora à esquerda, deixando o Rack (02) 100% livre

  const doorPivot = new THREE.Group();
  doorPivot.position.set(-hw + 0.02, 0.09, hd - 0.01);
  doorPivot.rotation.y = AJAR_ANGLE;
  doorPivot.userData.snapshotResetRotY = -0.14;

  const doorW = w - 0.04;
  const doorH = h - 0.12;
  const doorMaterials: THREE.Material[] = [
    pbr.cabinetGray,
    pbr.cabinetGray,
    pbr.cabinetGray,
    pbr.cabinetGray,
    doorFrontMat, // +Z face frontal detalhada
    pbr.shelterInteriorWall, // -Z face interna limpa
  ];
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.045), doorMaterials);
  doorLeaf.position.set(doorW * 0.5, doorH * 0.5, 0.022);
  doorLeaf.castShadow = true;
  doorLeaf.receiveShadow = true;
  doorPivot.add(doorLeaf);

  // Maçaneta escamoteável / fechadura industrial à direita da porta
  const handleBase = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.03), pbr.darkSteel);
  handleBase.position.set(doorW - 0.09, doorH * 0.52, 0.055);
  doorPivot.add(handleBase);

  const handleLever = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.14, 0.035), pbr.chromeFastener);
  handleLever.position.set(doorW - 0.09, doorH * 0.51, 0.075);
  doorPivot.add(handleLever);

  // 3 dobradiças cilíndricas visíveis na borda esquerda
  [0.24, doorH * 0.5, doorH - 0.24].forEach((hy) => {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 8), pbr.darkSteel);
    hinge.position.set(-0.005, hy, 0.025);
    doorPivot.add(hinge);
  });

  group.add(doorPivot);

  // ---------------------------------------------------------------------------
  // 4. Iluminação Técnica Interna do Gabinete (vaza pela fresta e acende ao abrir)
  // ---------------------------------------------------------------------------
  const ledStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.028, 0.06),
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe0f2fe,
      emissiveIntensity: 2.0,
      roughness: 0.3,
    })
  );
  ledStrip.position.set(0, h - 0.04, 0.16);
  group.add(ledStrip);

  const interiorLight = new THREE.PointLight(0xe6f4ff, 1.4, 4.2, 1.8);
  interiorLight.position.set(0, h - 0.14, 0.22);
  group.add(interiorLight);

  // ---------------------------------------------------------------------------
  // 5. Controle de Abertura da Porta via GSAP Timeline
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
          intensity: nextOpen ? 3.8 : 1.4,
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
      doorTex.dispose();
      doorFrontMat.dispose();
    },
  };
}
