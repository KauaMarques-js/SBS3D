import * as THREE from 'three';
import { PBRLibrary, createCable, createStrut } from '../../../materials/pbrLibrary';
import { buildRackInterno } from '../../RackInterno';
import { buildRadioErbTeltronic } from '../../RadioErbTeltronic';
import { getTowerHalfWidthAtY, TOWER_TRAY_X } from '../../TorreTransmissao';
import type { GroundVariantAssembly } from '../mt';
import { buildGabineteOutdoorBT } from './GabineteOutdoorBT';

/**
 * Montagem ativa do conjunto padrão BT (Baixo Tráfego):
 * - Plataforma metálica elevada em balanço fixada no exterior lateral oeste (-X) da torre (06) em y = 7.66m
 * - 04: Gabinete Outdoor Compacto montado de lado (-X) com porta articulada via GSAP (abertura livre sem colisão)
 * - 02: Rack Interno fiel à foto real dentro do Gabinete Outdoor
 * - 03: Rádio / ERB BT Teltronic montado de lado no alto da face leste (+X) da torre (y = 33.05m), abaixo do Enlace (05)
 * - Eletrodutos galvanizados interligando 04 -> esteiramento vertical -> 03 e entrada AC descendo rente à face oeste da torre
 */
export function buildGroundVariantBT(pbr: PBRLibrary): GroundVariantAssembly {
  const shelter = buildGabineteOutdoorBT(pbr);
  const rack = buildRackInterno(pbr, 'BT');
  const erb = buildRadioErbTeltronic(pbr, 'BT');

  const extraGroup = new THREE.Group();
  extraGroup.name = 'BT_Elevated_Platform_And_Interconnects';

  // ---------------------------------------------------------------------------
  // 1. Plataforma Metálica Elevada em Balanço no Exterior Oeste (-X) da Torre (y = 7.66m)
  // ---------------------------------------------------------------------------
  const platY = 7.66;
  const platW = 1.22;
  const platD = 1.64;
  const platX = -3.55;
  const xMin = platX - platW * 0.5; // -4.16
  const xMax = platX + platW * 0.5; // -2.94
  const zMin = -platD * 0.5;        // -0.82
  const zMax = platD * 0.5;         // +0.82

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(platW, 0.08, platD),
    pbr.platformGrating
  );
  deck.position.set(platX, platY - 0.04, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  extraGroup.add(deck);

  // Moldura perimetral da plataforma em aço galvanizado
  const deckRimPts = [
    new THREE.Vector3(xMin, platY - 0.04, zMin),
    new THREE.Vector3(xMax, platY - 0.04, zMin),
    new THREE.Vector3(xMax, platY - 0.04, zMax),
    new THREE.Vector3(xMin, platY - 0.04, zMax),
  ];
  for (let i = 0; i < 4; i++) {
    extraGroup.add(
      createStrut(deckRimPts[i], deckRimPts[(i + 1) % 4], 0.032, pbr.galvanized, 6)
    );
  }

  // Longarinas horizontais em balanço + mãos-francesas diagonais ancoradas na face -X da torre
  const xFaceTop = -getTowerHalfWidthAtY(7.65);
  const xFaceBot = -getTowerHalfWidthAtY(5.4);

  [-0.66, 0.66].forEach((bz) => {
    // Longarina horizontal sob o piso gradeado
    extraGroup.add(
      createStrut(
        new THREE.Vector3(xFaceTop + 0.05, 7.55, bz),
        new THREE.Vector3(-4.14, 7.55, bz),
        0.044,
        pbr.galvanized,
        8
      )
    );

    // Abraçadeira superior no encontro com a face -X da torre
    const topClamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), pbr.darkSteel);
    topClamp.position.set(xFaceTop, 7.57, bz);
    topClamp.castShadow = true;
    extraGroup.add(topClamp);

    // Mão-francesa diagonal até a travessa estrutural do módulo 1 (y = 5.4)
    extraGroup.add(
      createStrut(
        new THREE.Vector3(-4.04, 7.54, bz),
        new THREE.Vector3(xFaceBot, 5.4, bz),
        0.042,
        pbr.galvanized,
        8
      )
    );

    // Sapata/abraçadeira inferior na travessa da torre
    const botClamp = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 0.13), pbr.darkSteel);
    botClamp.position.set(xFaceBot, 5.4, bz);
    botClamp.castShadow = true;
    extraGroup.add(botClamp);
  });

  // ---------------------------------------------------------------------------
  // 2. Saída DC 48V + Fibra no Gabinete (04) -> Esteiramento da Torre -> ERB BT (03)
  // ---------------------------------------------------------------------------
  const exitBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.05), pbr.darkSteel);
  exitBox.position.set(-3.35, 7.84, 0.565);
  exitBox.castShadow = true;
  extraGroup.add(exitBox);

  [-3.4, -3.3].forEach((gx, idx) => {
    const gland = new THREE.Mesh(
      new THREE.CylinderGeometry(idx === 0 ? 0.024 : 0.018, idx === 0 ? 0.026 : 0.02, 0.055, 8),
      pbr.chromeFastener
    );
    gland.position.set(gx, 7.745, 0.575);
    extraGroup.add(gland);
  });

  // Eletroduto galvanizado principal (48V DC: Gabinete 04 -> Esteiramento -> ERB BT 03 no alto +X)
  extraGroup.add(
    createCable(
      [
        new THREE.Vector3(-3.4, 7.73, 0.575),
        new THREE.Vector3(-3.4, 7.685, 0.54),
        new THREE.Vector3(-2.65, 7.68, 0.42),
        new THREE.Vector3(TOWER_TRAY_X - 0.1, 7.68, 0.24),
        new THREE.Vector3(TOWER_TRAY_X - 0.1, 32.92, 0.24),
        new THREE.Vector3(1.25, 32.95, 0.45),
        new THREE.Vector3(2.65, 33.01, 0.5404),
        new THREE.Vector3(2.65, 33.15, 0.5404),
      ],
      0.019,
      pbr.galvanized,
      36,
      8
    )
  );

  // Eletroduto galvanizado paralelo (Dados/Fibra Link: Gabinete 04 -> Esteiramento -> ERB BT 03 no alto +X)
  extraGroup.add(
    createCable(
      [
        new THREE.Vector3(-3.3, 7.73, 0.575),
        new THREE.Vector3(-3.3, 7.682, 0.52),
        new THREE.Vector3(-2.55, 7.68, 0.34),
        new THREE.Vector3(TOWER_TRAY_X - 0.14, 7.68, 0.16),
        new THREE.Vector3(TOWER_TRAY_X - 0.14, 32.92, 0.16),
        new THREE.Vector3(1.25, 32.94, 0.08),
        new THREE.Vector3(2.65, 33.01, 0.0196),
        new THREE.Vector3(2.65, 33.15, 0.0196),
      ],
      0.014,
      pbr.galvanized,
      36,
      8
    )
  );

  // Abraçadeiras fixando os eletrodutos sobre a plataforma e na subida pelo esteiramento
  [-3.12, -2.96].forEach((cx) => {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.032, 0.18), pbr.darkSteel);
    clamp.position.set(cx, 7.682, 0.48);
    clamp.castShadow = true;
    extraGroup.add(clamp);
  });

  // ---------------------------------------------------------------------------
  // 3. Entrada Elétrica Vedada no Gabinete (04) descendo rente à face oeste (-X) da Torre
  // ---------------------------------------------------------------------------
  const entryBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.045), pbr.darkSteel);
  entryBox.position.set(-3.37, 7.84, -0.562);
  extraGroup.add(entryBox);

  const entryGland = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.027, 0.05, 8),
    pbr.chromeFastener
  );
  entryGland.position.set(-3.37, 7.755, -0.57);
  extraGroup.add(entryGland);

  extraGroup.add(
    createCable(
      [
        new THREE.Vector3(-3.37, 7.74, -0.57),
        new THREE.Vector3(-3.04, 7.5, -0.66),
        new THREE.Vector3(-3.06, 5.4, -0.66),
        new THREE.Vector3(-3.18, 2.8, -0.66),
        new THREE.Vector3(-3.26, 0.57, -0.66),
      ],
      0.022,
      pbr.galvanized,
      20,
      8
    )
  );

  // Colar metálico no encontro do eletroduto com o bloco de concreto da torre (y = 0.57)
  const floorCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.03, 10), pbr.darkSteel);
  floorCollar.position.set(-3.26, 0.57, -0.66);
  extraGroup.add(floorCollar);

  return {
    shelter,
    rackGroup: rack.group,
    rackLeds: rack.leds,
    erbGroup: erb,
    extraGroup,
    disposeExtra: rack.dispose,
  };
}
