import * as THREE from 'three';
import { PBRLibrary, createCable, createStrut } from '../materials/pbrLibrary';
import { SiteTier } from '../presets/siteConfig';
import { MT_CABINET_ORIGIN } from './variants/mt/Gabinete41UMT';

export const BT_ERB_ORIGIN = new THREE.Vector3(2.52, 33.05, 0.28);

/**
 * [03] RÁDIO / ERB BT (TELTRONIC) ou BSR TETRA (MT / AT)
 * - Variante BT: módulo outdoor MBS montado de lado no alto da torre (06), abaixo do Enlace (05).
 * - Variante MT/AT: unidade BSR — Base Station Repeater TETRA (cód. D138P01) em bastidor 19"
 *   instalada no interior do Gabinete de Intempérie 41U (04).
 */
function buildBsrTetraMT(pbr: PBRLibrary): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Equipment_03_RadioErbTeltronic';
  // Encaixado no vão 3U livre do Rack 19" dentro do Gabinete 41U (y = 1.48 acima da base)
  group.position.set(MT_CABINET_ORIGIN.x, MT_CABINET_ORIGIN.y + 1.48, MT_CABINET_ORIGIN.z + 0.01);

  const bsrW = 0.72;
  const bsrH = 0.36;
  const bsrD = 0.48;

  // Prateleira de apoio 19" + chassi principal BSR
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.024, 0.54), pbr.darkSteel);
  shelf.position.set(0, -bsrH * 0.5 - 0.012, -0.02);
  group.add(shelf);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(bsrW, bsrH, bsrD), pbr.cabinetGray);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Painel frontal com identidade Teltronic
  const frontBezel = new THREE.Mesh(
    new THREE.BoxGeometry(bsrW - 0.04, bsrH - 0.04, 0.024),
    pbr.teltronicFront
  );
  frontBezel.position.set(0, 0, bsrD * 0.5 + 0.01);
  group.add(frontBezel);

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

  // 5 módulos extraíveis da BSR TETRA: RPS, RPA, RTX, RRX, RCPU
  for (let m = 0; m < 5; m++) {
    const mx = -0.24 + m * 0.12;
    const modFace = new THREE.Mesh(new THREE.BoxGeometry(0.105, bsrH - 0.14, 0.018), pbr.galvanized);
    modFace.position.set(mx, -0.025, bsrD * 0.5 + 0.02);
    group.add(modFace);

    const modLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.008, 6, 6),
      m === 1 ? ledAmberMat : ledGreenMat
    );
    modLed.position.set(mx + 0.03, 0.04, bsrD * 0.5 + 0.032);
    group.add(modLed);
  }

  // Conectores N / 7-16 frontais e 2 jumpers curtos subindo ao Combinador RF (02)
  [-0.14, 0.14].forEach((jx) => {
    const conn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.04, 8),
      pbr.chromeFastener
    );
    conn.rotation.x = Math.PI / 2;
    conn.position.set(jx, -0.1, bsrD * 0.5 + 0.03);
    group.add(conn);

    group.add(
      createCable(
        [
          new THREE.Vector3(jx, -0.1, bsrD * 0.5 + 0.05),
          new THREE.Vector3(jx * 1.15, 0.05, bsrD * 0.5 + 0.11),
          new THREE.Vector3(jx, 0.34, bsrD * 0.5 + 0.06),
        ],
        0.013,
        pbr.blackCable,
        12,
        6
      )
    );
  });

  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(bsrW + 0.12, bsrH + 0.12, bsrD + 0.18),
    pbr.hitProxyMaterial
  );
  hitProxy.position.set(0, 0, 0.04);
  hitProxy.userData.isHitProxy = true;
  group.add(hitProxy);

  return group;
}

export function buildRadioErbTeltronic(pbr: PBRLibrary, tier: SiteTier = 'BT'): THREE.Group {
  if (tier !== 'BT') {
    return buildBsrTetraMT(pbr);
  }

  const group = new THREE.Group();
  group.name = 'Equipment_03_RadioErbTeltronic';

  const isBT = true;
  group.position.copy(BT_ERB_ORIGIN);
  group.rotation.y = Math.PI / 2;
  group.userData.snapshotResetRotY = 0;

  const bodyW = isBT ? 0.84 : 1.14;
  const bodyH = isBT ? 1.16 : 1.54;
  const bodyD = isBT ? 0.48 : 0.68;
  const bottomY = isBT ? 0.14 : 0.34;
  const bodyCenterY = bottomY + bodyH * 0.5;

  // ---------------------------------------------------------------------------
  // 1. Suporte Estrutural (Fixação lateral na torre para BT / Plinto interno para MT)
  // ---------------------------------------------------------------------------
  if (isBT) {
    const postHalfX = 0.28;
    const armBackZ = -0.46;
    const topMountY = bottomY + bodyH - 0.24;
    const botMountY = bottomY + 0.24;

    [-postHalfX, postHalfX].forEach((px) => {
      const postH = topMountY - botMountY + 0.24;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, postH, 8),
        pbr.galvanized
      );
      post.position.set(px, (botMountY + topMountY) * 0.5, -0.14);
      post.castShadow = true;
      post.receiveShadow = true;
      group.add(post);

      // Braços horizontais e abraçadeiras presas diretamente à treliça leste (+X) abaixo do Rádio Enlace (05)
      [botMountY, topMountY].forEach((cy) => {
        group.add(
          createStrut(
            new THREE.Vector3(px, cy, -0.14),
            new THREE.Vector3(px, cy, armBackZ),
            0.024,
            pbr.galvanized,
            6
          )
        );
        const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.12), pbr.darkSteel);
        clamp.position.set(px, cy, armBackZ);
        group.add(clamp);
      });
    });

    // Travessas horizontais do suporte fixando o chassi Teltronic
    [botMountY, topMountY].forEach((cy) => {
      group.add(
        createStrut(
          new THREE.Vector3(-postHalfX - 0.06, cy, -0.14),
          new THREE.Vector3(postHalfX + 0.06, cy, -0.14),
          0.024,
          pbr.galvanized,
          6
        )
      );
    });
  } else {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.64), pbr.darkSteel);
    plinth.position.y = 0.17;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);
  }

  // ---------------------------------------------------------------------------
  // 2. Chassi Industrial Teltronic (serigrafia fiel + aletas + fechos)
  // ---------------------------------------------------------------------------
  const chassisMaterials: THREE.Material[] = [
    pbr.cabinetGray, // +X
    pbr.cabinetGray, // -X
    pbr.cabinetGray, // +Y
    pbr.darkSteel, // -Y (placa inferior de prensa-cabos)
    pbr.teltronicFront, // +Z (frente Teltronic)
    pbr.cabinetGray, // -Z
  ];
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), chassisMaterials);
  chassis.position.set(0, bodyCenterY, isBT ? 0.04 : 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  const zOff = isBT ? 0.04 : 0;

  // Capô superior chanfrado de proteção (dripshade industrial)
  const hood = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW + 0.06, 0.05, bodyD + 0.06),
    pbr.cabinetGray
  );
  hood.position.set(0, bodyCenterY + bodyH * 0.5 + 0.025, zOff + 0.015);
  hood.castShadow = true;
  group.add(hood);

  // Olhais de içamento superiores
  [-bodyW * 0.36, bodyW * 0.36].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.01, 6, 10), pbr.galvanized);
    eye.position.set(ex, bodyCenterY + bodyH * 0.5 + 0.075, zOff);
    group.add(eye);
  });

  // Aletas verticais de dissipação térmica nas laterais (-X e +X)
  const finGeo = new THREE.BoxGeometry(0.042, bodyH - 0.14, 0.018);
  const finsPerSide = isBT ? 7 : 9;
  const finMesh = new THREE.InstancedMesh(finGeo, pbr.darkSteel, finsPerSide * 2);
  const fDummy = new THREE.Object3D();
  let fIdx = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < finsPerSide; i++) {
      const fz = zOff - bodyD * 0.4 + (i / (finsPerSide - 1)) * (bodyD * 0.8);
      fDummy.position.set(side * (bodyW * 0.5 + 0.02), bodyCenterY, fz);
      fDummy.rotation.set(0, 0, 0);
      fDummy.updateMatrix();
      finMesh.setMatrixAt(fIdx++, fDummy.matrix);
    }
  }
  finMesh.castShadow = true;
  group.add(finMesh);

  // Fechos laterais de pressão (cam latches) na borda direita da porta frontal
  [bodyCenterY - bodyH * 0.27, bodyCenterY + bodyH * 0.27].forEach((ly) => {
    const latchBase = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.11, 0.07), pbr.darkSteel);
    latchBase.position.set(bodyW * 0.5 + 0.015, ly, zOff + bodyD * 0.5 - 0.015);
    group.add(latchBase);

    const latchLever = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.085, 0.028),
      pbr.chromeFastener
    );
    latchLever.position.set(bodyW * 0.5 + 0.036, ly, zOff + bodyD * 0.5 + 0.018);
    group.add(latchLever);
  });

  // Dobradiças industriais na borda esquerda
  [bodyCenterY - bodyH * 0.34, bodyCenterY, bodyCenterY + bodyH * 0.34].forEach((hy) => {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.08, 8), pbr.darkSteel);
    hinge.position.set(-bodyW * 0.5 - 0.012, hy, zOff + bodyD * 0.5 - 0.01);
    group.add(hinge);
  });

  // ---------------------------------------------------------------------------
  // 3. Prensa-cabos e Conectores Inferiores (Energia DC, 2x RF Coax e Fibra)
  // ---------------------------------------------------------------------------
  const glandSpread = bodyW * 0.31;
  const glandSpecs = [
    { x: -glandSpread, mat: pbr.darkSteel, r: 0.026 }, // DC Power
    { x: -glandSpread * 0.34, mat: pbr.chromeFastener, r: 0.028 }, // RF Ant 1
    { x: glandSpread * 0.34, mat: pbr.chromeFastener, r: 0.028 }, // RF Ant 2
    { x: glandSpread, mat: pbr.galvanized, r: 0.022 }, // Fiber / Eth
  ];

  glandSpecs.forEach((g) => {
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(g.r, g.r * 0.85, 0.08, 6), g.mat);
    nut.position.set(g.x, bottomY - 0.04, zOff + 0.09);
    group.add(nut);
  });

  if (isBT) {
    // No padrão BT, 2 jumpers coaxiais saem da base do Teltronic e seguem para trás até o esteiramento interno superior da torre
    [-glandSpread * 0.34, glandSpread * 0.34].forEach((rx) => {
      group.add(
        createCable(
          [
            new THREE.Vector3(rx, bottomY - 0.07, zOff + 0.09),
            new THREE.Vector3(rx, bottomY - 0.18, 0.02),
            new THREE.Vector3(rx, -0.07, -0.26),
            new THREE.Vector3(rx, -0.09, -0.55),
          ],
          0.024,
          pbr.blackCable,
          14,
          6
        )
      );
    });
  } else {
    // Variante MT/AT preservada: cabos internos do abrigo subindo à janela de passagem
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
  }

  // Hitbox invisível confortável para clique/toque direto
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW + 0.24, bottomY + bodyH + 0.16, bodyD + 0.28),
    pbr.hitProxyMaterial
  );
  hitProxy.position.set(0, (bottomY + bodyH) * 0.5, zOff);
  hitProxy.userData.isHitProxy = true;
  group.add(hitProxy);

  return group;
}
