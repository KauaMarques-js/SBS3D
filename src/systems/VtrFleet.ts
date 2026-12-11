import * as THREE from 'three';
import { PBRLibrary } from '../materials/pbrLibrary';
import { RADIO_MODE_COLORS, RadioMode, SecurityForce } from '../presets/siteConfig';
import { buildVtrModel, buildVtrWheels, VTR_AXLE_HEIGHT, VTR_TIRE_RADIUS } from './VtrModel';
import { createVtrPaint } from './VtrPaint';

type VtrRole = 'TMO' | 'DMO_PAIR' | 'REPEATER_HUB' | 'REPEATER_END' | 'GATEWAY_HUB' | 'GATEWAY_END';

export interface VtrSpec {
  readonly id: string;
  readonly force: SecurityForce;
  readonly scenario: RadioMode;
  readonly role: VtrRole;
  readonly pairGroupId: string;
}

export interface VtrAgent extends VtrSpec {
  readonly radioMode: RadioMode;
  readonly position: THREE.Vector3;
  readonly roofHeight: number;
  readonly antennaPosition: THREE.Vector3;
  readonly antennaNode: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshBasicMaterial>;
  readonly meshRoot: THREE.Object3D;
}

const FLASH_HZ = 7;
const OTHER_LED = { PM_CR: 0x2984ff, CBMT: 0xffb42b, SISPEN: 0x2984ff } satisfies Record<SecurityForce, number>;
const RED_LED = 0xff3429;

export function createVtrFleet(
  pbr: PBRLibrary,
  specs: readonly VtrSpec[],
  worldOffset: readonly [number, number, number] = [0, 0, 0]
) {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(resource: T): T => {
    disposables.push(resource);
    return resource;
  };

  const wheels = buildVtrWheels();
  for (const geometry of Object.values(wheels)) own(geometry);
  const rubber = own(new THREE.MeshStandardMaterial({ color: 0x282c32, roughness: 0.85 }));
  const steel = own(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.3 }));
  const trim = own(new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.20, roughness: 0.7 }));
  const glass = own(new THREE.MeshStandardMaterial({
    color: 0x15212d, metalness: 0.9, roughness: 0.1, envMapIntensity: 0.95,
  }));
  const nodeGeo = own(new THREE.OctahedronGeometry(0.043));
  const models = new Map<SecurityForce, ReturnType<typeof buildVtrModel> & { paintMat: THREE.MeshStandardMaterial }>();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const shadowGeo = own(new THREE.PlaneGeometry(2.65, 5.25).rotateX(-Math.PI / 2));
  const shadows = new THREE.InstancedMesh(shadowGeo, pbr.contactAORect, specs.length);
  shadows.frustumCulled = false;
  shadows.renderOrder = 3;

  // Os reflexos são pintados numa única malha instanciada, sem adicionar luzes à cena.
  const reflectionGeo = own(new THREE.PlaneGeometry(4.4, 4).rotateX(-Math.PI / 2));
  const colors = new Float32Array(specs.length * 3);
  const phases = new Float32Array(specs.length);
  reflectionGeo.setAttribute('aRight', new THREE.InstancedBufferAttribute(colors, 3));
  reflectionGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  const reflectionMaterial = own(new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uHz: { value: FLASH_HZ },
      uReducedMotion: { value: 0 },
      uRed: { value: new THREE.Color(RED_LED) },
    },
    vertexShader: `
      attribute vec3 aRight;
      attribute float aPhase;
      varying vec2 vUv;
      varying vec3 vRight;
      varying float vPhase;
      void main() {
        vUv = uv;
        vRight = aRight;
        vPhase = aPhase;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uHz;
      uniform float uReducedMotion;
      uniform vec3 uRed;
      varying vec2 vUv;
      varying vec3 vRight;
      varying float vPhase;

      float glow(vec2 p) {
        return exp(-dot(p, p) * 4.8);
      }

      void main() {
        float cycle = 1.0 - abs(mod(uTime * uHz * 2.0 + vPhase, 2.0) - 1.0);
        float red = mix(pow(cycle, 3.0), 0.22, uReducedMotion);
        float other = mix(pow(1.0 - cycle, 3.0), 0.22, uReducedMotion);
        vec2 p = (vUv - 0.5) * 2.0;
        float leftGlow = glow(vec2((p.x + 0.48) * 2.0, p.y)) * red;
        float rightGlow = glow(vec2((p.x - 0.48) * 2.0, p.y)) * other;
        float intensity = (leftGlow + rightGlow) * 0.34;
        if (intensity < 0.012) discard;
        vec3 color = (uRed * leftGlow + vRight * rightGlow) / (leftGlow + rightGlow);
        gl_FragColor = vec4(color, intensity);
        #include <colorspace_fragment>
      }
    `,
  }));
  const reflections = new THREE.InstancedMesh(reflectionGeo, reflectionMaterial, specs.length);
  reflections.frustumCulled = false;
  reflections.renderOrder = 4;
  group.add(shadows, reflections);

  const light = (color: number) => own(new THREE.MeshPhysicalMaterial({
    color, emissive: color, emissiveIntensity: 0.16, metalness: 0.06, roughness: 0.16,
    clearcoat: 1, clearcoatRoughness: 0.06,
  }));
  const rgb = new THREE.Color();
  const vehicles = specs.map((spec, index) => {
    let model = models.get(spec.force);
    if (!model) {
      const built = buildVtrModel(spec.force);
      for (const geometry of [built.paint, built.trim, built.glass, ...built.lights]) own(geometry);
      model = {
        ...built,
        paintMat: own(new THREE.MeshStandardMaterial({
          map: own(createVtrPaint(spec.force)),
          metalness: spec.force === 'SISPEN' ? 0.4 : 0.23,
          roughness: spec.force === 'SISPEN' ? 0.6 : 0.43,
        })),
      };
      models.set(spec.force, model);
    }
    const root = new THREE.Group();
    root.name = `PatrolVTR_${spec.id}`;
    const body = new THREE.Mesh(model.paint, model.paintMat);
    body.castShadow = true;
    body.receiveShadow = true;
    const radioMode = spec.role === 'REPEATER_END' || spec.role === 'GATEWAY_END' ? 'DMO' : spec.scenario;
    const node = new THREE.Mesh(nodeGeo, own(new THREE.MeshBasicMaterial({
      color: new THREE.Color(RADIO_MODE_COLORS[radioMode]).multiplyScalar(0.35),
      toneMapped: false,
    })));
    node.position.copy(model.antennaTip);
    node.userData.ignoreRaycast = true;
    const redMat = light(RED_LED);
    const otherMat = light(OTHER_LED[spec.force]);
    const axles = [-1.4, 1.4].map((z) => {
      const axle = new THREE.Group();
      axle.position.set(0, VTR_AXLE_HEIGHT, z);
      axle.add(new THREE.Mesh(wheels.tires, rubber), new THREE.Mesh(wheels.steel, steel));
      return axle;
    });
    root.add(
      body, new THREE.Mesh(model.trim, trim), new THREE.Mesh(model.glass, glass),
      ...axles,
      new THREE.Mesh(model.lights[0], redMat), new THREE.Mesh(model.lights[1], otherMat), node,
    );
    root.traverse((object) => { object.userData.vtrId = spec.id; });
    group.add(root);

    const phase = (index * 0.41) % 2;
    rgb.setHex(OTHER_LED[spec.force]).toArray(colors, index * 3);
    phases[index] = phase;

    const agent: VtrAgent = {
      ...spec, radioMode, meshRoot: root, position: new THREE.Vector3(),
      roofHeight: model.antennaTip.y - 0.47,
      antennaPosition: new THREE.Vector3(), antennaNode: node,
    };
    return { agent, root, axles, redMat, otherMat, phase, tip: model.antennaTip };
  });

  const [ox, oy, oz] = worldOffset;
  const spot = new THREE.Object3D();
  const agents = vehicles.map((vehicle) => vehicle.agent);
  return {
    group,
    agents,
    move(index: number, x: number, y: number, z: number, yaw: number, elapsed: number, distanceTraveled: number): void {
      const vehicle = vehicles[index];
      const { agent, tip } = vehicle;
      vehicle.root.position.set(x, y, z);
      vehicle.root.rotation.y = yaw;
      for (const axle of vehicle.axles) {
        axle.rotation.x = (axle.rotation.x + distanceTraveled / VTR_TIRE_RADIUS) % (2 * Math.PI);
      }
      agent.position.set(x + ox, y + oy, z + oz);
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      agent.antennaPosition.set(
        agent.position.x + tip.x * cos + tip.z * sin,
        agent.position.y + tip.y,
        agent.position.z - tip.x * sin + tip.z * cos
      );
      const blink = THREE.MathUtils.pingpong(elapsed * FLASH_HZ * 2 + vehicle.phase);
      const red = reduceMotion.matches ? 0.22 : blink ** 3;
      const other = reduceMotion.matches ? 0.22 : (1 - blink) ** 3;
      vehicle.redMat.emissiveIntensity = 0.18 + 2.9 * red;
      vehicle.otherMat.emissiveIntensity = 0.18 + 2.9 * other;

      spot.position.set(x, y + 0.028, z);
      spot.rotation.y = yaw;
      spot.updateMatrix();
      shadows.setMatrixAt(index, spot.matrix);
      spot.position.y += 0.008;
      spot.updateMatrix();
      reflections.setMatrixAt(index, spot.matrix);
    },
    update(elapsed: number): void {
      reflectionMaterial.uniforms.uTime.value = elapsed;
      reflectionMaterial.uniforms.uReducedMotion.value = Number(reduceMotion.matches);
      shadows.instanceMatrix.needsUpdate = true;
      reflections.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      shadows.dispose();
      reflections.dispose();
      for (const item of disposables) item.dispose();
    },
  };
}
