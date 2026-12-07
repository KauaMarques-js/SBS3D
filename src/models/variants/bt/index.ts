import * as THREE from 'three';
import { PBRLibrary, createCable } from '../../../materials/pbrLibrary';
import { buildRackInterno } from '../../RackInterno';
import { buildRadioErbTeltronic } from '../../RadioErbTeltronic';
import type { GroundVariantAssembly } from '../mt';
import { buildGabineteOutdoorBT } from './GabineteOutdoorBT';

/**
 * Montagem ativa do conjunto de solo padrão BT (Baixo Tráfego):
 * - 04: Gabinete Outdoor Compacto com porta detalhada articulada via GSAP
 * - 02: Rack Interno fiel à foto real (grade, retificador LCD, mini-disjuntores, Link e Bateria)
 * - 03: Rádio / ERB BT Teltronic montado externamente ao lado em suporte próprio
 * - Entrada/saída profissional via prensa-cabos vedados + eletrodutos galvanizados curvos apoiados no pedestal
 */
export function buildGroundVariantBT(pbr: PBRLibrary): GroundVariantAssembly {
  const shelter = buildGabineteOutdoorBT(pbr);
  const rack = buildRackInterno(pbr, 'BT');
  const erb = buildRadioErbTeltronic(pbr, 'BT');

  const extraGroup = new THREE.Group();
  extraGroup.name = 'BT_Ground_Interconnects';

  // ---------------------------------------------------------------------------
  // 1. Caixa/Flange Vedada + Prensa-cabos na Base Traseira-Direita do Gabinete (04)
  //    (zero fios soltos atravessando a chapa lateral!)
  // ---------------------------------------------------------------------------
  const exitBox = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.24), pbr.darkSteel);
  exitBox.position.set(-5.79, 0.54, -0.2);
  exitBox.castShadow = true;
  extraGroup.add(exitBox);

  // Dois prensa-cabos metálicos vedados (energia DC + fibra/dados) saindo pela base da flange
  [-0.15, -0.25].forEach((gz, idx) => {
    const gland = new THREE.Mesh(
      new THREE.CylinderGeometry(idx === 0 ? 0.024 : 0.018, idx === 0 ? 0.026 : 0.02, 0.055, 8),
      pbr.chromeFastener
    );
    gland.position.set(-5.78, 0.445, gz);
    extraGroup.add(gland);
  });

  // Eletroduto galvanizado curvo principal (Alimentação 48V DC: Gabinete 04 -> Pedestal -> ERB BT 03)
  extraGroup.add(
    createCable(
      [
        new THREE.Vector3(-5.78, 0.43, -0.15),
        new THREE.Vector3(-5.76, 0.388, -0.15),
        new THREE.Vector3(-5.52, 0.388, -0.15),
        new THREE.Vector3(-5.12, 0.388, -0.14),
        new THREE.Vector3(-4.95, 0.41, -0.06),
        new THREE.Vector3(-4.91, 0.62, 0.08),
        new THREE.Vector3(-4.91, 0.87, 0.13),
      ],
      0.019,
      pbr.galvanized,
      20,
      8
    )
  );

  // Eletroduto galvanizado paralelo (Dados/Fibra Link: Gabinete 04 -> Pedestal -> ERB BT 03)
  extraGroup.add(
    createCable(
      [
        new THREE.Vector3(-5.78, 0.43, -0.25),
        new THREE.Vector3(-5.75, 0.384, -0.25),
        new THREE.Vector3(-5.45, 0.384, -0.25),
        new THREE.Vector3(-4.65, 0.384, -0.22),
        new THREE.Vector3(-4.44, 0.42, -0.06),
        new THREE.Vector3(-4.39, 0.64, 0.08),
        new THREE.Vector3(-4.39, 0.87, 0.13),
      ],
      0.014,
      pbr.galvanized,
      22,
      8
    )
  );

  // Abraçadeiras galvanizadas fixando os dois eletrodutos no pedestal de concreto
  [-5.52, -5.18].forEach((cx) => {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.034, 0.18), pbr.darkSteel);
    clamp.position.set(cx, 0.382, -0.2);
    clamp.castShadow = true;
    extraGroup.add(clamp);
  });

  // ---------------------------------------------------------------------------
  // 2. Entrada Subterrânea Vedada na Base Traseira-Esquerda do Gabinete (04)
  // ---------------------------------------------------------------------------
  const entryBox = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 0.16), pbr.darkSteel);
  entryBox.position.set(-6.91, 0.54, -0.18);
  extraGroup.add(entryBox);

  const entryGland = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.027, 0.05, 8),
    pbr.chromeFastener
  );
  entryGland.position.set(-6.92, 0.455, -0.18);
  extraGroup.add(entryGland);

  // Curva galvanizada descendo verticalmente da caixa vedada para dentro do pedestal de concreto
  extraGroup.add(
    createCable(
      [
        new THREE.Vector3(-6.92, 0.44, -0.18),
        new THREE.Vector3(-6.94, 0.37, -0.18),
        new THREE.Vector3(-6.96, 0.16, -0.18),
      ],
      0.021,
      pbr.galvanized,
      10,
      8
    )
  );

  // Flange circular de entrada no concreto (evita tubo "enfiado no ar")
  const floorCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.024, 10), pbr.darkSteel);
  floorCollar.position.set(-6.94, 0.37, -0.18);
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
