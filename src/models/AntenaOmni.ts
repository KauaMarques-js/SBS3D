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

  // Conjunto principal (+X) e secundário simétrico (-X) para silhueta fiel de ERB real
  const sides: Array<{ sign: 1 | -1; radius: number; height: number }> = [
    { sign: 1, radius: 0.064, height: 3.8 },
    { sign: -1, radius: 0.058, height: 3.45 },
  ];

  sides.forEach(({ sign, radius, height }) => {
    const innerX = sign * legHalf;
    const outerX = sign * (legHalf + 1.08);

    // Dois braços afastadores galvanizados + mão-francesa diagonal
    group.add(
      createStrut(
        new THREE.Vector3(innerX, mountY, 0),
        new THREE.Vector3(outerX, mountY, 0),
        0.034,
        pbr.galvanized,
        8
      )
    );
    group.add(
      createStrut(
        new THREE.Vector3(innerX, mountY + 0.92, 0),
        new THREE.Vector3(outerX, mountY + 0.92, 0),
        0.034,
        pbr.galvanized,
        8
      )
    );
    group.add(
      createStrut(
        new THREE.Vector3(innerX, mountY - 0.55, 0),
        new THREE.Vector3(outerX - sign * 0.15, mountY, 0),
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
    mastPole.position.set(outerX, mountY + 0.45, 0);
    mastPole.castShadow = true;
    group.add(mastPole);

    // Abraçadeiras duplas galvanizadas (na torre e no suporte da antena)
    [mountY, mountY + 0.92].forEach((cy) => {
      const towerClamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.18), pbr.darkSteel);
      towerClamp.position.set(innerX, cy, 0);
      group.add(towerClamp);

      const antennaClamp = new THREE.Mesh(
        new THREE.CylinderGeometry(radius + 0.028, radius + 0.028, 0.1, 12),
        pbr.galvanized
      );
      antennaClamp.position.set(outerX, cy + 0.14, 0);
      group.add(antennaClamp);

      // Parafuso de aperto da abraçadeira
      const bolt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.16, 6),
        pbr.chromeFastener
      );
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(outerX - sign * 0.07, cy + 0.14, 0.05);
      group.add(bolt);
    });

    // Base metálica usinada da Antena Omni
    const baseSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.12, radius * 1.18, 0.56, 14),
      pbr.galvanized
    );
    baseSleeve.position.set(outerX, mountY + 0.45, 0);
    baseSleeve.castShadow = true;
    group.add(baseSleeve);

    // Haste cilíndrica em fibra de vidro branca levemente desgastada
    const radome = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.84, radius, height, 18),
      pbr.whiteFiberglass
    );
    radome.position.set(outerX, mountY + 0.72 + height * 0.5, 0);
    radome.castShadow = true;
    radome.receiveShadow = true;
    group.add(radome);

    // Ponteira aerodinâmica superior + anel de vedação
    const tipCap = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.84, 14, 10),
      pbr.whiteFiberglass
    );
    tipCap.position.set(outerX, mountY + 0.72 + height, 0);
    group.add(tipCap);

    // Conector coaxial metálico 7-16 DIN + bota de vedação preta na base
    const coaxConn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.028, 0.14, 10),
      pbr.chromeFastener
    );
    coaxConn.position.set(outerX, mountY + 0.1, 0);
    group.add(coaxConn);

    const weatherBoot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.026, 0.18, 10),
      pbr.blackCable
    );
    weatherBoot.position.set(outerX, mountY - 0.06, 0);
    group.add(weatherBoot);

    // Cabo jumper coaxial RF fazendo loop de gotejamento e entrando no esteiramento vertical
    group.add(
      createCable(
        [
          new THREE.Vector3(outerX, mountY - 0.14, 0),
          new THREE.Vector3(outerX - sign * 0.14, mountY - 0.56, 0.14),
          new THREE.Vector3(sign * (legHalf + 0.1), mountY - 0.65, 0.18),
          new THREE.Vector3(TOWER_TRAY_X, mountY - 0.85, 0.12),
        ],
        0.03,
        pbr.blackCable,
        16,
        7
      )
    );
  });

  // Acessórios extras na variante AT: 3 antenas setoriais painel (120°) no topo da mesma torre base
  if (tier === 'AT') {
    const sectorY = mountY - 1.65;
    const sectorR = getTowerHalfWidthAtY(sectorY) + 0.56;
    const panelGeo = new THREE.BoxGeometry(0.32, 1.85, 0.16);
    for (let s = 0; s < 3; s++) {
      const ang = (s / 3) * Math.PI * 2 + Math.PI / 6;
      const sx = Math.cos(ang) * sectorR;
      const sz = Math.sin(ang) * sectorR;
      const ix = Math.cos(ang) * (sectorR - 0.52);
      const iz = Math.sin(ang) * (sectorR - 0.52);

      group.add(
        createStrut(
          new THREE.Vector3(ix, sectorY + 0.45, iz),
          new THREE.Vector3(sx, sectorY + 0.45, sz),
          0.024,
          pbr.galvanized,
          6
        )
      );
      group.add(
        createStrut(
          new THREE.Vector3(ix, sectorY - 0.45, iz),
          new THREE.Vector3(sx, sectorY - 0.45, sz),
          0.024,
          pbr.galvanized,
          6
        )
      );

      const panel = new THREE.Mesh(panelGeo, pbr.whiteFiberglass);
      panel.position.set(sx, sectorY, sz);
      panel.rotation.y = -ang + Math.PI / 2;
      panel.castShadow = true;
      panel.receiveShadow = true;
      group.add(panel);
    }
  }

  // Hitbox invisível confortável no topo da torre para seleção limpa de 01 mesmo na visão geral
  const hitProxy = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.4, 2.2), pbr.hitProxyMaterial);
  hitProxy.position.set(0, mountY + 2.15, 0);
  hitProxy.userData.isHitProxy = true;
  group.add(hitProxy);

  return group;
}
