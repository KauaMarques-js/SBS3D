import * as THREE from 'three';
import { PBRLibrary } from '../../../materials/pbrLibrary';
import { SiteTier } from '../../../presets/siteConfig';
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
 * Montagem do conjunto de solo MT/AT (Abrigo/Container climatizado + Rack + ERB internos).
 * - MT: 1 condensadora de AC externa
 * - AT: 2 condensadoras redundantes de AC externas + esteiramento pesado
 */
export function buildGroundVariantMT(
  pbr: PBRLibrary,
  tier: SiteTier = 'MT'
): GroundVariantAssembly {
  const shelter = buildShelterContainerMT(pbr, tier === 'AT' ? 2 : 1);
  const rack = buildRackInterno(pbr, tier);
  const erb = buildRadioErbTeltronic(pbr, tier);

  return {
    shelter,
    rackGroup: rack.group,
    rackLeds: rack.leds,
    erbGroup: erb,
    disposeExtra: rack.dispose,
  };
}
