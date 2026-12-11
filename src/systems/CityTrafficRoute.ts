import * as THREE from 'three';

const TURN_APPROACH = 5;
const LANE_CENTER_OFFSET = 1.9;

export function buildCityTrafficRoute(
  centerlines: readonly THREE.Curve<THREE.Vector3>[],
  direction: 1 | -1
): THREE.CurvePath<THREE.Vector3> {
  const roads = direction === 1 ? centerlines : [...centerlines].reverse();
  const lanes = roads.map((road) => {
    const length = road.getLength();
    const segments = road instanceof THREE.LineCurve3 ? 1 : Math.ceil(length / 4);
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const distance = THREE.MathUtils.lerp(TURN_APPROACH, length - TURN_APPROACH, i / segments);
      const u = direction === 1 ? distance / length : 1 - distance / length;
      const point = road.getPointAt(u);
      const tangent = road.getTangentAt(u);
      point.x -= tangent.z * direction * LANE_CENTER_OFFSET;
      point.z += tangent.x * direction * LANE_CENTER_OFFSET;
      points.push(point);
    }
    return segments === 1
      ? new THREE.LineCurve3(points[0], points[1])
      : new THREE.CatmullRomCurve3(points);
  });

  const route = new THREE.CurvePath<THREE.Vector3>();
  lanes.forEach((lane, index) => {
    const nextLane = lanes[(index + 1) % lanes.length];
    const start = lane.getPoint(1);
    const end = nextLane.getPoint(0);
    const handleLength = start.distanceTo(end) * 0.45;
    route.add(lane);
    route.add(new THREE.CubicBezierCurve3(
      start,
      start.clone().addScaledVector(lane.getTangent(1), handleLength),
      end.clone().addScaledVector(nextLane.getTangent(0), -handleLength),
      end
    ));
  });
  return route;
}

export function sampleCityTrafficRoute(
  route: THREE.CurvePath<THREE.Vector3>,
  surfaceHeight: (x: number, z: number) => number
) {
  const length = route.getLength();
  const count = Math.ceil(length / 0.35);
  const samples = new Float32Array((count + 1) * 3);
  for (let i = 0; i <= count; i++) {
    const point = route.getPoint(i / count);
    samples[i * 3] = point.x;
    samples[i * 3 + 1] = surfaceHeight(point.x, point.z);
    samples[i * 3 + 2] = point.z;
  }
  return {
    length,
    pointAt(distance: number, target: THREE.Vector3): void {
      const index = THREE.MathUtils.euclideanModulo(distance, length) / length * count;
      const first = Math.floor(index);
      const t = index - first;
      const offset = first * 3;
      target.set(
        THREE.MathUtils.lerp(samples[offset], samples[offset + 3], t),
        THREE.MathUtils.lerp(samples[offset + 1], samples[offset + 4], t),
        THREE.MathUtils.lerp(samples[offset + 2], samples[offset + 5], t)
      );
    },
  };
}
