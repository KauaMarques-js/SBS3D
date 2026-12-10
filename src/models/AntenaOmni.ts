import * as THREE from 'three';
import { PBRLibrary, createCable, createStrut } from '../materials/pbrLibrary';
import { SiteTier } from '../presets/siteConfig';
import {
  TOWER_OMNI_MOUNT_Y,
  TOWER_TRAY_X,
  getTowerHalfWidthAtY,
} from './TorreTransmissao';

/**
 * [01] ANTENA OMNI
 * Posicionada no topo/braço lateral superior da torre:
 * - Haste cilíndrica em fibra de vidro branca levemente desgastada
 * - Suportes metálicos galvanizados afastadores com abraçadeiras e parafusos
 * - Conector coaxial inferior com vedação e cabo jumper RF descendo ao esteiramento
 */
export function buildAntenaOmni(pbr: PBRLibrary, tier: SiteTier = 'BT'): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Equipment_01_AntenaOmni';

  const mountY = TOWER_OMNI_MOUNT_Y;
  const legHalf = getTowerHalfWidthAtY(mountY);

  // Distribuição das antenas omnidirecionais por padrão:
  // - BT: 2 hastes simétricas (+X / -X)
  // - MT (Memorial RISP 4.2): 3 antenas (1 TX + 2 RX para diversidade) a 0°, 120°, 240°
  // - AT (MT expandido): 4 antenas omnidirecionais a 0°, 90°, 180°, 270°
  const antennas: Array<{ angle: number; radius: number; height: number }> =
    tier === 'AT'
      ? [
          { angle: 0, radius: 0.078, height: 4.6 },
          { angle: Math.PI / 2, radius: 0.074, height: 4.35 },
          { angle: Math.PI, radius: 0.074, height: 4.35 },
          { angle: (3 * Math.PI) / 2, radius: 0.074, height: 4.35 },
        ]
      : tier === 'MT'
        ? [
            { angle: 0, radius: 0.078, height: 4.6 },
            { angle: (2 * Math.PI) / 3, radius: 0.072, height: 4.25 },
            { angle: (4 * Math.PI) / 3, radius: 0.072, height: 4.25 },
          ]
        : [
            { angle: 0, radius: 0.078, height: 4.6 },
            { angle: Math.PI, radius: 0.07, height: 4.15 },
          ];

  antennas.forEach(({ angle, radius, height }) => {
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const innerX = dirX * legHalf;
    const innerZ = dirZ * legHalf;
    const outerX = dirX * (legHalf + 1.08);
    const outerZ = dirZ * (legHalf + 1.08);

    // Dois braços afastadores galvanizados + mão-francesa diagonal
    group.add(
      createStrut(
        new THREE.Vector3(innerX, mountY, innerZ),
        new THREE.Vector3(outerX, mountY, outerZ),
        0.034,
        pbr.galvanized,
        8
      )
    );
    group.add(
      createStrut(
        new THREE.Vector3(innerX, mountY + 0.92, innerZ),
        new THREE.Vector3(outerX, mountY + 0.92, outerZ),
        0.034,
        pbr.galvanized,
        8
      )
    );
    group.add(
      createStrut(
        new THREE.Vector3(innerX, mountY - 0.55, innerZ),
        new THREE.Vector3(outerX - dirX * 0.15, mountY, outerZ - dirZ * 0.15),
        0.024,
        pbr.galvanized,
        6
      )
    );

    // Tubo vertical de fixação (mastro) na ponta dos braços
    const mastPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 1.45, 10),
      pbr.galvanized
    );
    mastPole.position.set(outerX, mountY + 0.45, outerZ);
    mastPole.castShadow = true;
    group.add(mastPole);

    // Abraçadeiras duplas galvanizadas (na torre e no suporte da antena)
    [mountY, mountY + 0.92].forEach((cy) => {
      const towerClamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.18), pbr.darkSteel);
      towerClamp.position.set(innerX, cy, innerZ);
      towerClamp.rotation.y = -angle;
      group.add(towerClamp);

      const antennaClamp = new THREE.Mesh(
        new THREE.CylinderGeometry(radius + 0.028, radius + 0.028, 0.1, 12),
        pbr.galvanized
      );
      antennaClamp.position.set(outerX, cy + 0.14, outerZ);
      group.add(antennaClamp);

      // Parafuso de aperto da abraçadeira
      const bolt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.16, 6),
        pbr.chromeFastener
      );
      bolt.rotation.z = Math.PI / 2;
      bolt.rotation.y = -angle;
      bolt.position.set(
        outerX - dirX * 0.07 - dirZ * 0.05,
        cy + 0.14,
        outerZ - dirZ * 0.07 + dirX * 0.05
      );
      group.add(bolt);
    });

    // Base metálica usinada da Antena Omni
    const baseSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.12, radius * 1.18, 0.56, 14),
      pbr.galvanized
    );
    baseSleeve.position.set(outerX, mountY + 0.45, outerZ);
    baseSleeve.castShadow = true;
    group.add(baseSleeve);

    // Haste cilíndrica em fibra de vidro branca levemente desgastada
    const radome = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.84, radius, height, 18),
      pbr.whiteFiberglass
    );
    radome.position.set(outerX, mountY + 0.72 + height * 0.5, outerZ);
    radome.castShadow = true;
    radome.receiveShadow = true;
    group.add(radome);

    // Ponteira aerodinâmica superior + anel de vedação
    const tipCap = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.84, 14, 10),
      pbr.whiteFiberglass
    );
    tipCap.position.set(outerX, mountY + 0.72 + height, outerZ);
    group.add(tipCap);

    // Conector coaxial metálico 7-16 DIN + bota de vedação preta na base
    const coaxConn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.028, 0.14, 10),
      pbr.chromeFastener
    );
    coaxConn.position.set(outerX, mountY + 0.1, outerZ);
    group.add(coaxConn);

    const weatherBoot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.026, 0.18, 10),
      pbr.blackCable
    );
    weatherBoot.position.set(outerX, mountY - 0.06, outerZ);
    group.add(weatherBoot);

    // Cabo jumper coaxial RF fazendo loop de gotejamento e entrando no esteiramento vertical
    group.add(
      createCable(
        [
          new THREE.Vector3(outerX, mountY - 0.14, outerZ),
          new THREE.Vector3(outerX - dirX * 0.14, mountY - 0.56, outerZ - dirZ * 0.14 + 0.12),
          new THREE.Vector3(innerX + dirX * 0.1, mountY - 0.65, innerZ + 0.16),
          new THREE.Vector3(TOWER_TRAY_X, mountY - 0.85, 0.12),
        ],
        0.03,
        pbr.blackCable,
        16,
        7
      )
    );
  });

  // Hitbox invisível confortável no topo da torre para seleção limpa de 01 mesmo na visão geral
  const hitProxy = new THREE.Mesh(new THREE.BoxGeometry(6.4, 6.2, 2.4), pbr.hitProxyMaterial);
  hitProxy.position.set(0, mountY + 2.5, 0);
  hitProxy.userData.isHitProxy = true;
  group.add(hitProxy);

  return group;
}
