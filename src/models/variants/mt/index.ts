import * as THREE from 'three';
import { PBRLibrary } from '../../../materials/pbrLibrary';
import { buildRackInterno } from '../../RackInterno';
import { buildRadioErbTeltronic } from '../../RadioErbTeltronic';
import { ShelterController, buildShelterContainerMT } from './ShelterContainerMT';

export interface GroundVariantAssembly {
  shelter: ShelterController;
  rackGroup: THREE.Group;
  rackLeds: Array<{ mesh: THREE.Mesh; speed: number; phase: number }>;
  erbGroup: THREE.Group;
  extraGroup?: THREE.Group;
  disposeExtra?: () => void;
}

/**
 * Montagem preservada do conjunto de solo MT/AT (Container grande + Rack + ERB internos).
 */
export function buildGroundVariantMT(pbr: PBRLibrary): GroundVariantAssembly {
  const shelter = buildShelterContainerMT(pbr);
  const rack = buildRackInterno(pbr, 'MT');
  const erb = buildRadioErbTeltronic(pbr, 'MT');

  return {
    shelter,
    rackGroup: rack.group,
    rackLeds: rack.leds,
    erbGroup: erb,
  };
}
