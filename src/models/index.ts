import * as THREE from 'three';
import { EquipmentId } from '../data/sbsEquipment';
import { PBRLibrary } from '../materials/pbrLibrary';
import { buildAntenaOmni } from './AntenaOmni';
import { ShelterController, buildGabineteAbrigo } from './GabineteAbrigo';
import { buildRackInterno } from './RackInterno';
import { buildRadioEnlace } from './RadioEnlace';
import { buildRadioErbTeltronic } from './RadioErbTeltronic';
import { buildTorreTransmissao } from './TorreTransmissao';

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
 * Montagem integrada da Estação Rádio Base (SBS) respeitando encaixes físicos reais
 * entre Torre (06), Antena Omni (01), Rádio Enlace (05), Gabinete/Abrigo (04),
 * Rack Interno (02) e Rádio / ERB BT Teltronic (03).
 */
export function buildSBSStation(
  pbr: PBRLibrary,
  remoteDishTarget: THREE.Vector3
): SBSAssembly {
  const root = new THREE.Group();
  root.name = 'SBS_Complete_Station';

  const equipmentGroups = new Map<EquipmentId, THREE.Group>();
  const indicators: BlinkingIndicator[] = [];

  // 06 — Torre de Transmissão + Esteiramento Vertical/Horizontal
  const tower = buildTorreTransmissao(pbr);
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

  // 01 — Antena Omni (topo da torre)
  const omni = buildAntenaOmni(pbr);
  tagEquipmentMeshes(omni, '01');
  equipmentGroups.set('01', omni);
  root.add(omni);

  // 05 — Rádio Enlace (terço superior voltado à torre remota)
  const enlace = buildRadioEnlace(pbr, remoteDishTarget);
  tagEquipmentMeshes(enlace, '05');
  equipmentGroups.set('05', enlace);
  root.add(enlace);

  // 04 — Gabinete / Abrigo Técnico (Container com cutaway animado)
  const shelter = buildGabineteAbrigo(pbr);
  tagEquipmentMeshes(shelter.group, '04');
  equipmentGroups.set('04', shelter.group);
  root.add(shelter.group);

  // 02 — Rack Interno (dentro do abrigo, à esquerda)
  const rack = buildRackInterno(pbr);
  tagEquipmentMeshes(rack.group, '02');
  equipmentGroups.set('02', rack.group);
  root.add(rack.group);
  rack.leds.forEach((l) => {
    indicators.push({
      mesh: l.mesh,
      speed: l.speed,
      phase: l.phase,
      minIntensity: 0.45,
      maxIntensity: 2.1,
    });
  });

  // 03 — Rádio / ERB BT Teltronic (dentro do abrigo, à direita)
  const erb = buildRadioErbTeltronic(pbr);
  tagEquipmentMeshes(erb, '03');
  equipmentGroups.set('03', erb);
  root.add(erb);

  return {
    root,
    equipmentGroups,
    shelter,
    indicators,
    dispose() {
      shelter.dispose();
    },
  };
}
