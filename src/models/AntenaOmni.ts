import * as THREE from 'three';
import { PBRLibrary, createCable, createStrut } from '../materials/pbrLibrary';
import { SiteTier } from '../presets/siteConfig';
import {
  TOWER_OMNI_MOUNT_Y,
  TOWER_TRAY_X,
  getTowerHalfWidthAtY,
} from './TorreTransmissao';

/** Comprimento real do braço afastador (outrigger) da Antena Omni a partir da face da torre */
export const TOWER_OMNI_ARM_LENGTH = 3.2;

/**
 * [01] ANTENA OMNI (SCLLC356-HTBLDF — 380–430 MHz)
 * Fiel às fotos reais e ao Memorial RISP Mato Grosso:
 * - Braço afastador metálico longo (~3,2 m) com treliça/mão-francesa reforçada afastando a antena do aço da torre
 * - Haste omnidirecional esguia em fibra de vidro branca (~4,6 m de comprimento, diâmetro fino realista)
 * - BT: 1 antena Omni (TX/RX) | MT: 3 antenas (2 RX opostas + 1 TX escalonada abaixo) | AT: 4 antenas
 */
export function buildAntenaOmni(pbr: PBRLibrary, tier: SiteTier = 'BT'): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Equipment_01_AntenaOmni';

  const baseMountY = TOWER_OMNI_MOUNT_Y;

  const antennas: Array<{ angle: number; yOffset: number; radius: number; height: number }> =
    tier === 'AT'
      ? [
          { angle: 0, yOffset: 0, radius: 0.046, height: 4.7 },
          { angle: Math.PI, yOffset: 0, radius: 0.046, height: 4.7 },
          { angle: Math.PI / 2, yOffset: -2.8, radius: 0.044, height: 4.5 },
          { angle: (3 * Math.PI) / 2, yOffset: -2.8, radius: 0.044, height: 4.5 },
        ]
      : tier === 'MT'
        ? [
            // 2 antenas RX em lados opostos no módulo branco + 1 antena TX escalonada logo abaixo (fiel à foto real)
            { angle: 0, yOffset: 0, radius: 0.046, height: 4.7 },
            { angle: Math.PI, yOffset: 0, radius: 0.046, height: 4.7 },
            { angle: Math.PI / 2, yOffset: -3.2, radius: 0.046, height: 4.6 },
          ]
        : [
            // ERB-BT (Memorial RISP): 1 antena Omni TX/RX em braço afastador longo
            { angle: 0, yOffset: 0, radius: 0.046, height: 4.6 },
          ];

  antennas.forEach(({ angle, yOffset, radius, height }) => {
    const mountY = baseMountY + yOffset;
    const legHalf = getTowerHalfWidthAtY(mountY);
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const perpX = -dirZ;
    const perpZ = dirX;

    const innerX = dirX * legHalf;
    const innerZ = dirZ * legHalf;
    const outerX = dirX * (legHalf + TOWER_OMNI_ARM_LENGTH);
    const outerZ = dirZ * (legHalf + TOWER_OMNI_ARM_LENGTH);

    // Braço afastador longo treliçado (2 longarinas horizontais + mão-francesa diagonal + travamentos)
    const armH = 0.42;
    group.add(
      createStrut(
        new THREE.Vector3(innerX, mountY, innerZ),
        new THREE.Vector3(outerX, mountY, outerZ),
        0.028,
        pbr.galvanized,
        7
      )
    );
    group.add(
      createStrut(
        new THREE.Vector3(innerX, mountY + armH, innerZ),
        new THREE.Vector3(outerX, mountY + armH, outerZ),
        0.024,
        pbr.galvanized,
        7
      )
    );

    // Mão-francesa diagonal dupla saindo dos montantes da torre até 72% do braço longo
    const braceDist = TOWER_OMNI_ARM_LENGTH * 0.72;
    const braceOutX = innerX + dirX * braceDist;
    const braceOutZ = innerZ + dirZ * braceDist;
    [-0.38, 0.38].forEach((sideOff) => {
      group.add(
        createStrut(
          new THREE.Vector3(innerX + perpX * sideOff, mountY - 1.05, innerZ + perpZ * sideOff),
          new THREE.Vector3(braceOutX, mountY, braceOutZ),
          0.02,
          pbr.galvanized,
          6
        )
      );
    });

    // Travamentos verticais e diagonais leves ao longo do braço afastador
    [0.32, 0.64, 0.96].forEach((frac) => {
      const px = innerX + dirX * (TOWER_OMNI_ARM_LENGTH * frac);
      const pz = innerZ + dirZ * (TOWER_OMNI_ARM_LENGTH * frac);
      group.add(
        createStrut(
          new THREE.Vector3(px, mountY, pz),
          new THREE.Vector3(px, mountY + armH, pz),
          0.015,
          pbr.galvanized,
          5
        )
      );
    });

    // Tubo vertical curto (suporte da base) na ponta do braço longo
    const mastPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.95, 8),
      pbr.galvanized
    );
    mastPole.position.set(outerX, mountY + 0.32, outerZ);
    mastPole.castShadow = true;
    group.add(mastPole);

    // Abraçadeiras na torre e na ponta do braço
    [mountY, mountY + armH].forEach((cy) => {
      const towerClamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.16), pbr.darkSteel);
      towerClamp.position.set(innerX, cy, innerZ);
      towerClamp.rotation.y = -angle;
      group.add(towerClamp);

      const antennaClamp = new THREE.Mesh(
        new THREE.CylinderGeometry(radius + 0.022, radius + 0.022, 0.08, 10),
        pbr.galvanized
      );
      antennaClamp.position.set(outerX, cy + 0.08, outerZ);
      group.add(antennaClamp);
    });

    // Base metálica usinada da Antena Omni
    const baseSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.15, radius * 1.22, 0.44, 12),
      pbr.galvanized
    );
    baseSleeve.position.set(outerX, mountY + 0.34, outerZ);
    baseSleeve.castShadow = true;
    group.add(baseSleeve);

    // Haste cilíndrica esguia em fibra de vidro branca (proporção fiel à SCLLC356-HTBLDF nas fotos)
    const radome = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.78, radius, height, 14),
      pbr.radomeWhite
    );
    radome.position.set(outerX, mountY + 0.56 + height * 0.5, outerZ);
    radome.castShadow = true;
    radome.receiveShadow = true;
    group.add(radome);

    // Ponteira superior fina
    const tipCap = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.78, 10, 8),
      pbr.radomeWhite
    );
    tipCap.position.set(outerX, mountY + 0.56 + height, outerZ);
    if (angle === 0) group.userData.rfAnchor = tipCap;
    group.add(tipCap);

    // Conector coaxial 7-16 DIN + bota de vedação preta + cabo jumper seguindo pelo braço até o esteiramento
    const weatherBoot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.02, 0.18, 8),
      pbr.blackCable
    );
    weatherBoot.position.set(outerX, mountY - 0.04, outerZ);
    group.add(weatherBoot);

    group.add(
      createCable(
        [
          new THREE.Vector3(outerX, mountY - 0.12, outerZ),
          new THREE.Vector3(outerX - dirX * 0.25, mountY - 0.38, outerZ - dirZ * 0.25),
          new THREE.Vector3(innerX + dirX * 1.2, mountY - 0.12, innerZ + dirZ * 1.2),
          new THREE.Vector3(innerX, mountY - 0.18, innerZ),
          new THREE.Vector3(TOWER_TRAY_X, mountY - 0.48, 0.1),
        ],
        0.024,
        pbr.blackCable,
        18,
        6
      )
    );
  });

  // Hitbox invisível confortável cobrindo os braços afastadores longos e as hastes Omni
  const hitProxy = new THREE.Mesh(new THREE.BoxGeometry(9.6, 8.2, 8.6), pbr.hitProxyMaterial);
  hitProxy.position.set(0, baseMountY + 1.4, 0);
  hitProxy.userData.isHitProxy = true;
  group.add(hitProxy);

  return group;
}
