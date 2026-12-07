import * as THREE from 'three';
import { PBRLibrary, createCable } from '../materials/pbrLibrary';
import { SHELTER_ORIGIN } from './GabineteAbrigo';

/**
 * [03] RÁDIO / ERB BT (TELTRONIC)
 * Instalado no interior do Gabinete / Abrigo Técnico à direita:
 * - Chassi metálico industrial cinza-claro sobre pedestal estrutural
 * - Aletas laterais de dissipação térmica (aletas extrudadas verticais)
 * - Fechos laterais de pressão (cam latches) e alça frontal discreta
 * - Serigrafia fiel "teltronic" com ícone azul
 * - Prensa-cabos e conectores inferiores (DC energia, RF coaxiais e fibra óptica)
 */
export function buildRadioErbTeltronic(pbr: PBRLibrary): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Equipment_03_RadioErbTeltronic';
  group.position.set(SHELTER_ORIGIN.x + 1.28, SHELTER_ORIGIN.y + 0.1, SHELTER_ORIGIN.z - 0.3);

  // Pedestal metálico chumbado no piso do abrigo
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.64), pbr.darkSteel);
  plinth.position.y = 0.17;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Corpo principal do chassi Teltronic (face frontal +Z com serigrafia fiel)
  const bodyW = 1.14;
  const bodyH = 1.54;
  const bodyD = 0.68;
  const bodyCenterY = 0.34 + bodyH * 0.5;

  const chassisMaterials: THREE.Material[] = [
    pbr.cabinetGray, // +X
    pbr.cabinetGray, // -X
    pbr.cabinetGray, // +Y
    pbr.darkSteel, // -Y (placa inferior de prensa-cabos)
    pbr.teltronicFront, // +Z (frente Teltronic)
    pbr.cabinetGray, // -Z
  ];
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), chassisMaterials);
  chassis.position.y = bodyCenterY;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Capô superior chanfrado de proteção (dripshade industrial)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.08, 0.06, bodyD + 0.08), pbr.cabinetGray);
  hood.position.set(0, bodyCenterY + bodyH * 0.5 + 0.03, 0.02);
  hood.castShadow = true;
  group.add(hood);

  // Olhais de içamento superiores
  [-0.44, 0.44].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 12), pbr.galvanized);
    eye.position.set(ex, bodyCenterY + bodyH * 0.5 + 0.09, 0);
    group.add(eye);
  });

  // Aletas verticais de dissipação térmica nas laterais (-X e +X)
  const finGeo = new THREE.BoxGeometry(0.055, bodyH - 0.16, 0.022);
  const finsPerSide = 9;
  const finMesh = new THREE.InstancedMesh(finGeo, pbr.darkSteel, finsPerSide * 2);
  const fDummy = new THREE.Object3D();
  let fIdx = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < finsPerSide; i++) {
      const fz = -bodyD * 0.42 + (i / (finsPerSide - 1)) * (bodyD * 0.84);
      fDummy.position.set(side * (bodyW * 0.5 + 0.025), bodyCenterY, fz);
      fDummy.rotation.set(0, 0, 0);
      fDummy.updateMatrix();
      finMesh.setMatrixAt(fIdx++, fDummy.matrix);
    }
  }
  finMesh.castShadow = true;
  group.add(finMesh);

  // Fechos laterais de pressão (cam latches) na borda direita da porta frontal
  [bodyCenterY - 0.42, bodyCenterY + 0.42].forEach((ly) => {
    const latchBase = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.09), pbr.darkSteel);
    latchBase.position.set(bodyW * 0.5 + 0.02, ly, bodyD * 0.5 - 0.02);
    group.add(latchBase);

    const latchLever = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.11, 0.035), pbr.chromeFastener);
    latchLever.position.set(bodyW * 0.5 + 0.045, ly, bodyD * 0.5 + 0.02);
    group.add(latchLever);
  });

  // Dobradiças industriais na borda esquerda
  [bodyCenterY - 0.52, bodyCenterY, bodyCenterY + 0.52].forEach((hy) => {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.1, 8), pbr.darkSteel);
    hinge.position.set(-bodyW * 0.5 - 0.015, hy, bodyD * 0.5 - 0.01);
    group.add(hinge);
  });

  // ---------------------------------------------------------------------------
  // Prensa-cabos e conectores inferiores (Energia DC, 2x RF Coax e Fibra Óptica)
  // ---------------------------------------------------------------------------
  const bottomY = 0.34;
  const glandSpecs = [
    { x: -0.34, mat: pbr.darkSteel, r: 0.032 }, // DC Power
    { x: -0.11, mat: pbr.chromeFastener, r: 0.034 }, // RF Ant 1
    { x: 0.12, mat: pbr.chromeFastener, r: 0.034 }, // RF Ant 2
    { x: 0.35, mat: pbr.galvanized, r: 0.026 }, // Fiber / Eth
  ];

  glandSpecs.forEach((g) => {
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(g.r, g.r * 0.85, 0.09, 6), g.mat);
    nut.position.set(g.x, bottomY - 0.045, 0.16);
    group.add(nut);
  });

  // Cabos RF coaxiais saindo dos conectores inferiores e subindo à janela de passagem (+X do abrigo)
  // Janela de passagem em coordenadas locais do ERB: x ≈ 1.42, y ≈ 2.02, z ≈ 0.30
  [-0.11, 0.12].forEach((rx, idx) => {
    group.add(
      createCable(
        [
          new THREE.Vector3(rx, bottomY - 0.08, 0.16),
          new THREE.Vector3(rx + 0.12, 0.1, 0.24),
          new THREE.Vector3(0.82, 0.26 + idx * 0.14, 0.22),
          new THREE.Vector3(1.18, 1.35, 0.26 - idx * 0.12),
          new THREE.Vector3(1.36, 2.02, 0.26 - idx * 0.12),
        ],
        0.028,
        pbr.blackCable,
        18,
        7
      )
    );
  });

  // Cabo de alimentação DC (vermelho) ligando ao Rack Interno (-X)
  group.add(
    createCable(
      [
        new THREE.Vector3(-0.34, bottomY - 0.08, 0.16),
        new THREE.Vector3(-0.48, 0.12, 0.18),
        new THREE.Vector3(-1.08, 0.14, 0.12),
        new THREE.Vector3(-1.68, 0.32, 0.08),
      ],
      0.02,
      pbr.redWire,
      14,
      6
    )
  );

  // Cordão óptico amarelo conectando ao Link do Rack Interno (-X)
  group.add(
    createCable(
      [
        new THREE.Vector3(0.35, bottomY - 0.08, 0.16),
        new THREE.Vector3(0.25, 0.08, 0.28),
        new THREE.Vector3(-0.85, 0.12, 0.22),
        new THREE.Vector3(-1.68, 1.18, 0.22),
      ],
      0.013,
      pbr.yellowFiber,
      16,
      6
    )
  );

  // Hitbox invisível confortável para clique/toque dentro do abrigo
  const hitProxy = new THREE.Mesh(new THREE.BoxGeometry(1.34, 2.02, 0.92), pbr.hitProxyMaterial);
  hitProxy.position.set(0, 1.02, 0.04);
  hitProxy.userData.isHitProxy = true;
  group.add(hitProxy);

  return group;
}
