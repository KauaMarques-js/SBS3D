import * as THREE from 'three';
import { PBRLibrary, createCable } from '../../../materials/pbrLibrary';
import { buildRackInterno } from '../../RackInterno';
import { buildRadioErbTeltronic } from '../../RadioErbTeltronic';
import type { GroundVariantAssembly } from '../mt';
import { buildGabineteOutdoorBT } from './GabineteOutdoorBT';

/**
 * Montagem ativa do conjunto de solo padrão BT (Baixo Tráfego):
 * - 04: Gabinete Outdoor Compacto com porta articulada via GSAP
 * - 02: Rack Interno dimensionado exatamente para o interior do gabinete 04
 * - 03: Rádio / ERB BT Teltronic montado externamente ao lado em suporte próprio
 * - Eletrodutos/cabos interligando o gabinete (04), o módulo Teltronic (03) e o solo
 */
export function buildGroundVariantBT(pbr: PBRLibrary): GroundVariantAssembly {
  const shelter = buildGabineteOutdoorBT(pbr);
  const rack = buildRackInterno(pbr, 'BT');
  const erb = buildRadioErbTeltronic(pbr, 'BT');

  // Interligação física (energia DC + fibra + aterramento) entre Gabinete 04 (-5.81) e ERB BT 03 (-4.65)
  const extraGroup = new THREE.Group();
  extraGroup.name = 'BT_Ground_Interconnects';

  // Eletroduto blindado de energia DC entre Gabinete (04) e módulo Teltronic (03)
  extraGroup.add(
    createCable(
      [
        new THREE.Vector3(-5.82, 0.78, -0.08),
        new THREE.Vector3(-5.32, 0.64, -0.06),
        new THREE.Vector3(-4.92, 0.66, 0.04),
        new THREE.Vector3(-4.84, 0.9, 0.08),
      ],
      0.024,
      pbr.darkSteel,
      14,
      7
    )
  );

  // Cordão óptico/dados protegido (amarelo) ligando Link do Rack (02/04) ao ERB BT (03)
  extraGroup.add(
    createCable(
      [
        new THREE.Vector3(-5.82, 0.92, 0.06),
        new THREE.Vector3(-5.26, 0.72, 0.14),
        new THREE.Vector3(-4.68, 0.74, 0.14),
        new THREE.Vector3(-4.46, 0.9, 0.08),
      ],
      0.015,
      pbr.yellowFiber,
      14,
      6
    )
  );

  // Eletroduto de entrada subterrânea de energia (vindo do padrão rural) entrando na base lateral esquerda do Gabinete 04
  extraGroup.add(
    createCable(
      [
        new THREE.Vector3(-7.05, 0.12, 0.18),
        new THREE.Vector3(-7.02, 0.44, 0.16),
        new THREE.Vector3(-6.88, 0.56, 0.12),
      ],
      0.026,
      pbr.galvanized,
      10,
      6
    )
  );

  return {
    shelter,
    rackGroup: rack.group,
    rackLeds: rack.leds,
    erbGroup: erb,
    extraGroup,
  };
}
