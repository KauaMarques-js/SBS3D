import * as THREE from 'three';
import { EquipmentId } from '../data/sbsEquipment';
import { PBRLibrary } from '../materials/pbrLibrary';
import { ACTIVE_SITE_TIER, SiteTier } from '../presets/siteConfig';
import { buildAntenaOmni } from './AntenaOmni';
import type { ShelterController } from './GabineteAbrigo';
import { buildRadioEnlace } from './RadioEnlace';
import { buildTorreTransmissao } from './TorreTransmissao';
import { buildGroundVariantBT } from './variants/bt';
import { buildGroundVariantMT } from './variants/mt';

export interface BlinkingIndicator {
  mesh: THREE.Mesh;
  speed: number;
  phase: number;
  minIntensity: number;
  maxIntensity: number;
}

export interface SBSAssembly {
  root: THREE.Group;
  equipmentGroups: Map<EquipmentId, THREE.Group>;
  shelter: ShelterController;
  indicators: BlinkingIndicator[];
  getDishWorldPositions(): THREE.Vector3[];
  dispose(): void;
}

function tagEquipmentMeshes(group: THREE.Group, id: EquipmentId): void {
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.userData.equipmentId = id;
    }
  });
}

/**
 * Montagem integrada da Estação Rádio Base (SBS) com suporte às variantes BT / MT / AT:
 * - BT (ativa): Gabinete Outdoor Compacto (04), Rack Interno ajustado (02), Teltronic externo (03),
 *   esteiramento coaxial enxuto e torre completa (06 / 01 / 05).
 * - MT / AT (preservadas): Container Abrigo amplo + equipamentos internos.
 */
export function buildSBSStation(
  pbr: PBRLibrary,
  remoteDishTargets: THREE.Vector3 | THREE.Vector3[],
  tier: SiteTier = ACTIVE_SITE_TIER
): SBSAssembly {
  const root = new THREE.Group();
  root.name = `SBS_Station_${tier}`;

  const equipmentGroups = new Map<EquipmentId, THREE.Group>();
  const indicators: BlinkingIndicator[] = [];

  // 06 — Torre de Transmissão + Esteiramento compatível com o porte (BT/MT/AT)
  const tower = buildTorreTransmissao(pbr, tier);
  tagEquipmentMeshes(tower.group, '06');
  equipmentGroups.set('06', tower.group);
  root.add(tower.group);
  indicators.push({
    mesh: tower.beacon,
    speed: 2.3,
    phase: 0,
    minIntensity: 0.35,
    maxIntensity: 3.2,
  });

  // 01 — Antena Omni (topo da torre; adiciona 3 setoriais na variante AT)
  const omni = buildAntenaOmni(pbr, tier);
  tagEquipmentMeshes(omni, '01');
  equipmentGroups.set('01', omni);
  root.add(omni);

  // 05 — Rádio Enlace (1 parabólica em BT/MT; 2 parabólicas opostas na AT)
  const enlace = buildRadioEnlace(pbr, remoteDishTargets);
  tagEquipmentMeshes(enlace, '05');
  equipmentGroups.set('05', enlace);
  root.add(enlace);

  // Conjunto de solo conforme a variante (BT compacto vs MT/AT container climatizado)
  const groundVariant =
    tier === 'BT' ? buildGroundVariantBT(pbr) : buildGroundVariantMT(pbr, tier);

  // 04 — Gabinete Outdoor Compacto (BT) ou Container Abrigo (MT/AT)
  tagEquipmentMeshes(groundVariant.shelter.group, '04');
  equipmentGroups.set('04', groundVariant.shelter.group);
  root.add(groundVariant.shelter.group);

  // 02 — Rack Interno
  tagEquipmentMeshes(groundVariant.rackGroup, '02');
  equipmentGroups.set('02', groundVariant.rackGroup);
  root.add(groundVariant.rackGroup);
  groundVariant.rackLeds.forEach((l) => {
    indicators.push({
      mesh: l.mesh,
      speed: l.speed,
      phase: l.phase,
      minIntensity: 0.45,
      maxIntensity: 2.1,
    });
  });

  // 03 — Rádio / ERB BT Teltronic
  tagEquipmentMeshes(groundVariant.erbGroup, '03');
  equipmentGroups.set('03', groundVariant.erbGroup);
  root.add(groundVariant.erbGroup);

  // 07 — Caixa de Intempérie com Baterias (MT / AT)
  if (groundVariant.batteryBoxGroup) {
    tagEquipmentMeshes(groundVariant.batteryBoxGroup, '07');
    equipmentGroups.set('07', groundVariant.batteryBoxGroup);
    root.add(groundVariant.batteryBoxGroup);
  }

  if (groundVariant.extraGroup) {
    root.add(groundVariant.extraGroup);
  }

  return {
    root,
    equipmentGroups,
    shelter: groundVariant.shelter,
    indicators,
    getDishWorldPositions: () => {
      const anchors = (enlace.userData.dishFeedAnchors as THREE.Object3D[] | undefined) ?? [];
      return anchors.map((anchor) => anchor.getWorldPosition(new THREE.Vector3()));
    },
    dispose() {
      groundVariant.shelter.dispose();
      groundVariant.disposeExtra?.();
    },
  };
}
