import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SecurityForce } from '../presets/siteConfig';
import { PaintPanel, paintUV } from './VtrPaint';

type Point = [number, number, number];
type UV = [number, number];
const PAINT_BASE = paintUV('roof', 0.05, 0.08);
const UP = new THREE.Vector3(0, 1, 0);

class Surface {
  private readonly positions: number[] = [];
  private readonly texcoords: number[] = [];

  triangle(a: Point, b: Point, c: Point): void {
    this.positions.push(...a, ...b, ...c);
    this.texcoords.push(...PAINT_BASE, ...PAINT_BASE, ...PAINT_BASE);
  }

  quad(a: Point, b: Point, c: Point, d: Point, reverse = false, uv?: readonly UV[]): void {
    const corners = [a, b, c, d];
    const indices = reverse ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    for (const index of indices) {
      this.positions.push(...corners[index]);
      this.texcoords.push(...(uv?.[index] ?? PAINT_BASE));
    }
  }

  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.texcoords, 2));
    geometry.computeVertexNormals();
    return geometry;
  }
}

function combine(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const geometry = mergeGeometries(geometries);
  for (const part of geometries) part.dispose();
  if (!geometry) throw new Error('Não foi possível unir a geometria da VTR.');
  return geometry;
}

function tube(from: Point, to: Point, radius: number, sides = 4): THREE.BufferGeometry {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const direction = end.clone().sub(start);
  return new THREE.CylinderGeometry(radius * 0.88, radius, direction.length(), sides, 1, true)
    .toNonIndexed()
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()))
    .translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
}

function panelUV(panel: PaintPanel, top = 0, bottom = 1): UV[] {
  const left = panel === 'rear' ? 1 : 0;
  const right = 1 - left;
  return [paintUV(panel, left, bottom), paintUV(panel, right, bottom), paintUV(panel, right, top), paintUV(panel, left, top)];
}

function tintVertices(geometry: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color(hex);
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function buildVtrWheels() {
  const tires = new Surface();
  const steel = new Surface();
  const lugDisc = new Surface();
  const tireSides = 8;
  const wheelY = 0.376 * Math.cos(Math.PI / tireSides);
  for (const side of [-1, 1]) {
    for (const z of [-1.4, 1.4]) {
      const wheelCenter = (radius: number, index: number, x: number): Point => {
        const angle = (index + 0.5) * Math.PI * 2 / tireSides;
        return [side * x, wheelY + Math.cos(angle) * radius, z + Math.sin(angle) * radius];
      };
      for (let i = 0; i < tireSides; i++) {
        tires.quad(
          wheelCenter(0.366, i, 0.76), wheelCenter(0.366, i + 1, 0.76),
          wheelCenter(0.376, i + 1, 0.995), wheelCenter(0.376, i, 0.995), side < 0
        );
        const hubCenter: Point = [side * 1.005, wheelY, z];
        const tireCenter: Point = [side * 0.994, wheelY, z];
        const outer = (radius: number, depth: number): [Point, Point] => {
          const a = wheelCenter(radius, i, depth);
          const b = wheelCenter(radius, i + 1, depth);
          return side < 0 ? [b, a] : [a, b];
        };
        tires.triangle(tireCenter, ...outer(0.376, 0.995));
        steel.triangle(hubCenter, ...outer(0.244, 1.005));
      }
      // A calota central é escura e fica em relevo no aço estampado.
      const x = side * 1.008;
      lugDisc.quad([x, wheelY - 0.08, z], [x, wheelY, z - 0.08],
        [x, wheelY + 0.08, z], [x, wheelY, z + 0.08], side < 0);
    }
  }
  return {
    tires: tires.geometry(),
    steel: combine([tintVertices(steel.geometry(), 0x727b85), tintVertices(lugDisc.geometry(), 0x242931)]),
  };
}

export function buildVtrModel(force: SecurityForce) {
  const paint = new Surface();
  const structure = new Surface();
  const glass = new Surface();
  const leftLight = new Surface();
  const rightLight = new Surface();
  const suv = force === 'SISPEN';
  const rescue = force === 'CBMT';
  const openBed = force === 'PM_CR';
  // Comprimento, altura da soleira, altura do ombro e meia-largura.
  const sections = [
    [-2.28, 0.54, 0.95, 0.81], [-2.09, 0.48, 1.0, 0.88],
    [-1.80, 0.48, 1.0, 0.91], [-1.64, 0.71, 1.0, 0.925], [-1.40, 0.79, 1.0, 0.94],
    [-1.16, 0.71, 1.0, 0.925], [-1, 0.48, 1.0, 0.88],
    [0.83, 0.48, 1.01, 0.88], [1.0, 0.48, 1.01, 0.91],
    [1.16, 0.71, 1.0, 0.925], [1.40, 0.79, 0.98, 0.94], [1.64, 0.71, 0.96, 0.925],
    [1.8, 0.50, 0.94, 0.91], [2.10, 0.49, 0.92, 0.855], [2.28, 0.54, 0.87, 0.81],
  ] as const;

  for (let i = 1; i < sections.length; i++) {
    const [z0, low0, high0, width0] = sections[i - 1];
    const [z1, low1, high1, width1] = sections[i];
    for (const side of [-1, 1]) {
      const panel = side < 0 ? 'left' : 'right';
      const uv = (z: number, y: number) => {
        const u = (z + 2.28) / 4.56;
        return paintUV(panel, side < 0 ? u : 1 - u, (1.03 - y) / 0.56);
      };
      paint.quad(
        [side * (width0 - 0.044), low0, z0], [side * (width1 - 0.044), low1, z1],
        [side * width1, high1, z1], [side * width0, high0, z0], side > 0,
        [uv(z0, low0), uv(z1, low1), uv(z1, high1), uv(z0, high0)]
      );
    }
    if (openBed && z0 < -1 && z1 > -2.09) {
      for (const side of [-1, 1]) {
        paint.quad([side * width0, high0, z0], [side * width1, high1, z1],
          [side * 0.74, high1, z1], [side * 0.74, high0, z0], side > 0);
      }
      continue;
    }
    const hood = z0 >= 0.83;
    const v0 = (z0 - 0.83) / 1.45;
    const v1 = (z1 - 0.83) / 1.45;
    paint.quad([-width0, high0, z0], [-width1, high1, z1],
      [width1, high1, z1], [width0, high0, z0], false,
      hood ? [paintUV('hood', 0, v0), paintUV('hood', 0, v1), paintUV('hood', 1, v1), paintUV('hood', 1, v0)] : undefined);
  }
  for (const [index, side] of [[0, -1], [sections.length - 1, 1]] as const) {
    const [z, low, high, width] = sections[index];
    paint.quad([-width + 0.044, low, z], [width - 0.044, low, z], [width, high, z], [-width, high, z],
      side < 0, side < 0 ? panelUV('rear', rescue ? 0.63 : 0) : panelUV('front'));
  }

  const roofY = suv ? 1.77 : 1.69;
  const cabFloor = 0.992;
  const baseBack = suv ? -2.22 : -1.02;
  const roofBack = suv ? -2.02 : -0.8;
  const cabPoint = (side: number, u: number, v: number, protrusion = 0): Point => {
    const front = THREE.MathUtils.lerp(0.97, 0.50, v);
    const back = THREE.MathUtils.lerp(baseBack, roofBack, v);
    return [side * (THREE.MathUtils.lerp(0.848, 0.697, v) + protrusion),
      THREE.MathUtils.lerp(cabFloor, roofY, v), THREE.MathUtils.lerp(back, front, u)];
  };
  for (const side of [-1, 1]) {
    paint.quad(cabPoint(side, 0, 0), cabPoint(side, 1, 0), cabPoint(side, 1, 1), cabPoint(side, 0, 1), side > 0);
    const windows = suv ? [[0.075, 0.35], [0.38, 0.63], [0.66, 0.935]] : [[0.08, 0.49], [0.53, 0.94]];
    for (const [back, front] of windows) {
      glass.quad(cabPoint(side, back, 0.15, 0.004), cabPoint(side, front, 0.15, 0.004),
        cabPoint(side, front + 0.025, 0.87, 0.004), cabPoint(side, back + 0.012, 0.87, 0.004), side > 0);
    }
    if (suv) {
      for (const u of [0.16, 0.24]) {
        structure.quad(cabPoint(side, u, 0.16, 0.009), cabPoint(side, u + 0.017, 0.16, 0.009),
          cabPoint(side, u + 0.029, 0.85, 0.009), cabPoint(side, u + 0.012, 0.85, 0.009), side > 0);
      }
    }
  }
  paint.quad(cabPoint(-1, 0, 1), cabPoint(-1, 1, 1), cabPoint(1, 1, 1), cabPoint(1, 0, 1), false,
    [paintUV('roof', 0, 0), paintUV('roof', 0, 1), paintUV('roof', 1, 1), paintUV('roof', 1, 0)]);
  for (const end of [0, 1]) {
    paint.quad(cabPoint(-1, end, 0), cabPoint(1, end, 0),
      cabPoint(1, end, 1), cabPoint(-1, end, 1), end === 0);
    const pane = (horizontal: number, vertical: number): Point => {
      const position = cabPoint(horizontal, end, vertical);
      position[2] += end ? 0.005 : -0.005;
      return position;
    };
    glass.quad(pane(-0.91, 0.14), pane(0.91, 0.14), pane(0.89, 0.89), pane(-0.89, 0.89), end === 0);
    if (suv && end === 0) {
      const grille = (horizontal: number, vertical: number): Point => {
        const position = pane(horizontal, vertical);
        position[2] -= 0.006;
        return position;
      };
      for (const x of [-0.56, -0.21, 0.15, 0.5]) {
        structure.quad(grille(x, 0.15), grille(x + 0.06, 0.15),
          grille(x + 0.06, 0.88), grille(x, 0.88), true);
      }
    }
  }

  if (openBed) {
    const back = -2.09;
    const front = -1.00;
    structure.quad([-0.74, 0.79, back], [-0.74, 0.79, front], [0.74, 0.79, front], [0.74, 0.79, back]);
    structure.quad([-0.74, 0.79, back], [0.74, 0.79, back], [0.74, 1, back], [-0.74, 1, back]);
    structure.quad([-0.74, 0.79, front], [0.74, 0.79, front], [0.74, 1, front], [-0.74, 1, front], true);
    for (const side of [-1, 1]) {
      structure.quad([side * 0.74, 0.79, back], [side * 0.74, 0.79, front],
        [side * 0.74, 1, front], [side * 0.74, 1, back], side < 0);
    }
  } else if (rescue) {
    const rear = -2.28;
    const front = -1.02;
    const capY = roofY + 0.07;
    for (const side of [-1, 1]) {
      paint.quad([side * 0.81, 0.95, rear], [side * 0.83, 0.99, front],
        [side * 0.74, capY, front], [side * 0.71, capY, rear + 0.12], side > 0);
      structure.quad([side * 0.822, 1.15, -2.10], [side * 0.822, 1.15, -1.18],
        [side * 0.825, 1.18, -1.18], [side * 0.825, 1.18, -2.1], side > 0);
    }
    paint.quad([-0.71, capY, rear + 0.12], [-0.74, capY, front], [0.74, capY, front], [0.71, capY, rear + 0.12],
      false, [paintUV('roof', 0, 0), paintUV('roof', 0, 1), paintUV('roof', 1, 1), paintUV('roof', 1, 0)]);
    paint.quad([-0.81, 0.95, rear], [0.81, 0.95, rear],
      [0.71, capY, rear + 0.12], [-0.71, capY, rear + 0.12], true, panelUV('rear', 0, 0.63));
    paint.quad([-0.83, 0.99, front], [0.83, 0.99, front],
      [0.74, capY, front], [-0.74, capY, front]);
  }

  // Chassi recolhido, para-choques e estribos.
  structure.quad([-0.64, 0.45, -2.14], [-0.64, 0.45, 2.14], [0.64, 0.45, 2.14], [0.64, 0.45, -2.14], true);
  for (const side of [-1, 1]) {
    structure.quad([side * 0.79, 0.465, -0.98], [side * 0.79, 0.465, 0.94],
      [side * 0.974, 0.465, 0.87], [side * 0.974, 0.465, -0.91], side < 0);
    structure.quad([side * 0.974, 0.405, -0.91], [side * 0.974, 0.405, 0.87],
      [side * 0.974, 0.465, 0.87], [side * 0.974, 0.465, -0.91], side > 0);
  }
  for (const end of [-1, 1]) {
    structure.quad([-0.79, 0.47, end * 2.24], [0.79, 0.47, end * 2.24],
      [0.85, 0.60, end * 2.30], [-0.85, 0.60, end * 2.30], end < 0);
  }
  const bullWidth = suv ? 0.56 : 0.44;
  const trimParts = [
    tube([-bullWidth, 0.50, 2.30], [-bullWidth, 0.88, 2.31], 0.045),
    tube([bullWidth, 0.50, 2.30], [bullWidth, 0.88, 2.31], 0.045),
    tube([-bullWidth, 0.86, 2.30], [bullWidth, 0.86, 2.30], 0.040),
    tube([-bullWidth, 0.61, 2.33], [bullWidth, 0.61, 2.33], 0.044),
  ];
  if (suv) {
    for (const side of [-1, 1]) {
      for (const z of [-1.79, -0.48]) {
        trimParts.push(tube([side * 0.60, roofY, z], [side * 0.60, roofY + 0.065, z], 0.032));
      }
      trimParts.push(tube([side * 0.60, roofY + 0.065, -1.86],
        [side * 0.60, roofY + 0.065, -0.4], 0.036));
    }
    trimParts.push(tube([-0.6, roofY + 0.065, -1.58], [0.6, roofY + 0.065, -1.58], 0.028));
  }

  const barY = roofY + 0.045;
  const barZ = 0.22;
  structure.quad([-0.65, roofY, barZ + 0.11], [0.65, roofY, barZ + 0.11],
    [0.65, barY, barZ + 0.11], [-0.65, barY, barZ + 0.11]);
  structure.quad([-0.65, roofY, barZ - 0.11], [0.65, roofY, barZ - 0.11],
    [0.65, barY, barZ - 0.11], [-0.65, barY, barZ - 0.11], true);
  structure.quad([-0.65, barY, barZ - 0.11], [-0.65, barY, barZ + 0.11],
    [0.65, barY, barZ + 0.11], [0.65, barY, barZ - 0.11]);
  for (const [surface, x0, x1] of [[leftLight, -0.63, -0.13], [rightLight, 0.13, 0.63]] as const) {
    const top = barY + 0.068;
    const front = barZ + 0.101;
    const rear = barZ - 0.101;
    surface.quad([x0, barY, front], [x1, barY, front], [x1 - 0.05, top, front - 0.015], [x0 + 0.05, top, front - 0.015]);
    surface.quad([x0, barY, rear], [x1, barY, rear], [x1 - 0.05, top, rear + 0.015], [x0 + 0.05, top, rear + 0.015], true);
    surface.quad([x0 + 0.05, top, rear + 0.015], [x0 + 0.05, top, front - 0.015],
      [x1 - 0.05, top, front - 0.015], [x1 - 0.05, top, rear + 0.015]);
    surface.triangle([x0, barY, rear], [x0, barY, front], [x0 + 0.05, top, front - 0.015]);
    surface.triangle([x1, barY, front], [x1, barY, rear], [x1 - 0.05, top, rear + 0.015]);
  }
  // A área central translúcida une os módulos da barra.
  glass.quad([-0.13, barY + 0.06, barZ - 0.085], [-0.13, barY + 0.06, barZ + 0.085],
    [0.13, barY + 0.06, barZ + 0.085], [0.13, barY + 0.06, barZ - 0.085]);
  for (const side of [-1, 1]) {
    glass.quad([-0.13, barY, barZ + side * 0.101], [0.13, barY, barZ + side * 0.101],
      [0.13, barY + 0.06, barZ + side * 0.085], [-0.13, barY + 0.06, barZ + side * 0.085], side < 0);
  }

  const antennaZ = suv ? -0.66 : -0.39;
  const antennaHeight = roofY + 0.47;
  trimParts.push(tube([0, roofY + 0.04, antennaZ], [0, antennaHeight, antennaZ], 0.015, 5));
  trimParts.push(new THREE.OctahedronGeometry(0.062).scale(1, 0.57, 1).translate(0, roofY + 0.034, antennaZ));

  return {
    paint: paint.geometry(),
    trim: combine([structure.geometry(), ...trimParts]),
    glass: glass.geometry(),
    lights: [leftLight.geometry(), rightLight.geometry()] as const,
    antennaTip: new THREE.Vector3(0, antennaHeight, antennaZ),
  };
}
