import * as THREE from 'three';
import { PBRLibrary } from '../../../materials/pbrLibrary';
import type { ShelterController } from '../../GabineteAbrigo';
import { buildGabinete41UMT } from './Gabinete41UMT';

export interface GroundVariantAssembly {
  shelter: ShelterController;
  rackGroup: THREE.Group;
  rackLeds: Array<{ mesh: THREE.Mesh; speed: number; phase: number }>;
  erbGroup: THREE.Group;
  batteryBoxGroup?: THREE.Group;
  extraGroup?: THREE.Group;
  disposeExtra?: () => void;
}

/**
 * Montagem do conjunto de solo MT/AT conforme Memorial RISP Mato Grosso:
 * - 04: Gabinete de Intempérie 41U 19" (com AC integrado na porta) + Caixa de Intempérie com Baterias ao lado
 * - 02: Rack 19" interno (PSI AC 3000 EM, Rack MNI / Switch / MSYNC, Combinador RF)
 * - 03: BSR — Base Station Repeater TETRA interno no rack 19"
 */
export function buildGroundVariantMT(
  pbr: PBRLibrary
): GroundVariantAssembly {
  const shelter = buildGabinete41UMT(pbr);

  return {
    shelter,
    rackGroup: shelter.rackGroup,
    rackLeds: shelter.rackLeds,
    erbGroup: shelter.erbGroup,
    batteryBoxGroup: shelter.batteryBoxGroup,
  };
}
