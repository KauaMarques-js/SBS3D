import * as THREE from 'three';
import { TIER_WORLD_OFFSETS } from '../presets/siteConfig';

export const HIGHWAY_HALF_WIDTH = 3.8;
export const HIGHWAY_SHOULDER_OUTER = 7.25;
export const JOINED_HIGHWAY_END_X = 164;
export const NORTH_BELT_Z = 48;

export function getHighwayCenterZ(x: number): number {
  return 21.8 + x * 0.085 + Math.sin(x * 0.014) * 2.2;
}

export function getHighwayNormalXZ(x: number): { nx: number; nz: number } {
  const dzdx = 0.085 + 0.0308 * Math.cos(x * 0.014);
  const len = Math.hypot(dzdx, 1);
  return { nx: -dzdx / len, nz: 1 / len };
}

// Os conectores são definidos no espaço local da BT, no sentido oeste → leste.
const [btX, , btZ] = TIER_WORLD_OFFSETS.BT;
const northBeltLocalZ = NORTH_BELT_Z - btZ;
const westEntryX = TIER_WORLD_OFFSETS.MT[0] + 38.5 - btX;
const eastEntryX = TIER_WORLD_OFFSETS.AT[0] - 21 - btX;
const westTrunkX = -JOINED_HIGHWAY_END_X;
const eastTrunkX = JOINED_HIGHWAY_END_X;
const westTrunkZ = getHighwayCenterZ(westTrunkX);
const eastTrunkZ = getHighwayCenterZ(eastTrunkX);
const westNormal = getHighwayNormalXZ(westTrunkX);
const eastNormal = getHighwayNormalXZ(eastTrunkX);

export const westRuralConnector = new THREE.CubicBezierCurve3(
  new THREE.Vector3(westEntryX, 0, northBeltLocalZ),
  new THREE.Vector3(westEntryX, 0, 145),
  new THREE.Vector3(westTrunkX - westNormal.nz * 53, 0, westTrunkZ + westNormal.nx * 53),
  new THREE.Vector3(westTrunkX, 0, westTrunkZ),
);

export const eastRuralConnector = new THREE.CubicBezierCurve3(
  new THREE.Vector3(eastTrunkX, 0, eastTrunkZ),
  new THREE.Vector3(eastTrunkX + eastNormal.nz * 49, 0, eastTrunkZ - eastNormal.nx * 49),
  new THREE.Vector3(eastEntryX, 0, 135),
  new THREE.Vector3(eastEntryX, 0, northBeltLocalZ),
);

const westSamples = westRuralConnector.getSpacedPoints(Math.ceil(westRuralConnector.getLength() / 2));
const eastSamples = eastRuralConnector.getSpacedPoints(Math.ceil(eastRuralConnector.getLength() / 2));

export function getRuralConnectorDistance(x: number, z: number): number {
  if (Math.abs(x) < 125) return Infinity;
  const samples = x < 0 ? westSamples : eastSamples;
  let distanceSquared = Infinity;
  for (const point of samples) {
    const dx = x - point.x;
    const dz = z - point.z;
    distanceSquared = Math.min(distanceSquared, dx * dx + dz * dz);
  }
  return Math.sqrt(distanceSquared);
}
