import * as THREE from 'three';
import { PBRLibrary } from '../../materials/pbrLibrary';

export function addFixedRadioTerminal(
  facility: THREE.Group,
  pbr: PBRLibrary,
  disposables: Array<{ dispose(): void }>,
  x: number,
  floorY: number,
  z: number,
  roofY: number,
): THREE.Object3D {
  const terminal = new THREE.Group();
  terminal.name = 'Terminal fixo de rádio';
  terminal.position.set(x, floorY, z);
  facility.add(terminal);

  const addPart = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number) => {
    disposables.push(geometry);
    const part = new THREE.Mesh(geometry, material);
    part.position.y = y;
    terminal.add(part);
    return part;
  };

  addPart(new THREE.BoxGeometry(0.72, 0.76, 0.48), pbr.darkSteel, 0.38);
  addPart(new THREE.BoxGeometry(0.22, 0.065, 0.19), pbr.darkSteel, 0.7925);
  const antennaBase = roofY - floorY;
  addPart(new THREE.CylinderGeometry(0.13, 0.16, 0.12, 8), pbr.darkSteel, antennaBase + 0.06);
  addPart(new THREE.CylinderGeometry(0.027, 0.027, 1, 8), pbr.darkSteel, antennaBase + 0.62);

  const antennaTip = new THREE.Object3D();
  antennaTip.position.y = antennaBase + 1.12;
  terminal.add(antennaTip);
  return antennaTip;
}
