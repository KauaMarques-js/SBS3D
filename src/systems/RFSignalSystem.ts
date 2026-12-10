import * as THREE from 'three';
import { RADIO_MODE_COLORS, RadioMode, RadioModeFilter, SiteTier } from '../presets/siteConfig';
import { VtrAgent } from './VtrFleet';

export interface RFTowerNode {
  tier: SiteTier;
  /** Posição mundial da base da torre no triângulo */
  basePosition: THREE.Vector3;
  /** Posição mundial do topo da antena Omni (origem dos arcos RF para as VTRs) */
  omniTopPosition: THREE.Vector3;
  /** Raio de cobertura RF da estação para handover automático das VTRs */
  coverageRadius: number;
}

export interface RFSignalConfig {
  /** Pares de coordenadas mundiais [pontoA, pontoB] dos enlaces micro-ondas entre torres (ex.: BT↔MT↔AT↔BT) */
  linkPairs: Array<[THREE.Vector3, THREE.Vector3]>;
  /** Lista de torres ativas no chunk para cobertura de área ampla e handover automático de VTRs */
  towers: readonly RFTowerNode[];
  /** Lista viva de VTRs móveis rastreadas em coordenadas mundiais (carros civis e ônibus nunca ativam sinal) */
  vtrAgents: readonly VtrAgent[];
  isRepeaterPathBlocked?: (from: THREE.Vector3, to: THREE.Vector3) => boolean;
}

export interface RFSignalSystem {
  group: THREE.Group;
  getConnectedVtrCount(): number;
  setVisible(visible: boolean): void;
  setMode(mode: RadioModeFilter): void;
  getConnectedTower(agent: VtrAgent): SiteTier | undefined;
  update(elapsedSeconds: number): void;
  dispose(): void;
}

interface TowerVisualNode {
  node: RFTowerNode;
  omniGlowMat: THREE.ShaderMaterial;
  activeVtrs: number;
}

type BeamPhase = 'BOTH' | 'REPEATER_RETURN' | 'FIRST_EVEN' | 'FIRST_ODD' | 'SECOND' | 'BLOCKED';

interface Beam {
  mode: RadioMode;
  from: VtrAgent;
  to: VtrAgent | null;
  phase: BeamPhase;
  lift: number;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  vertices: THREE.BufferAttribute;
  start: THREE.Vector3;
  end: THREE.Vector3;
  opacity: number;
}

const ARC_SEGMENTS = 28;

/**
 * Cria geometria de fita dupla cruzada (cross-ribbon) de 28 segmentos para o arco RF vivo
 * atualizada in-place no buffer de posições (ZERO alocações por frame!).
 */
function createArcRibbonGeometry(): THREE.BufferGeometry {
  const vertsPerRibbon = (ARC_SEGMENTS + 1) * 2;
  const totalVerts = vertsPerRibbon * 2;
  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices: number[] = [];

  for (let r = 0; r < 2; r++) {
    const vBase = r * vertsPerRibbon;
    for (let i = 0; i <= ARC_SEGMENTS; i++) {
      const t = i / ARC_SEGMENTS;
      const vi = vBase + i * 2;
      uvs[vi * 2] = t;
      uvs[vi * 2 + 1] = 0;
      uvs[(vi + 1) * 2] = t;
      uvs[(vi + 1) * 2 + 1] = 1;

      if (i < ARC_SEGMENTS) {
        const a = vi;
        const b = vi + 1;
        const c = vi + 2;
        const d = vi + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Sistema de Comunicação Visual RF Multi-Torre (`RFSignalSystem.ts`):
 * 1. Enlace Micro-ondas Torre ↔ Torre (Rádio Enlace 05: BT ↔ AT e MT ↔ AT): feixe tracejado azul-ciano com pulsos bidirecionais
 * 2. Cobertura de Área Ampla: onda circular translúcida suave expandindo a partir de cada torre
 * 3. Handover Automático Torre ↔ VTR Móvel: cada VTR conecta-se à torre mais próxima dentro do raio de cobertura
 *    com arco QuadraticBezierCurve3 in-place + anel duplo ciano no asfalto + brilho no topo da Omni
 */
export function buildRFSignalSystem(config: RFSignalConfig): RFSignalSystem {
  const root = new THREE.Group();
  root.name = 'RFSignalSystem_Triangle';

  const disposables: Array<{ dispose(): void }> = [];
  const microwaveMaterials: THREE.ShaderMaterial[] = [];
  const timeUniforms: Array<{ value: number }> = [];

  // ===========================================================================
  // 1. ENLACES MICRO-ONDAS TORRE ↔ TORRE (Rádio Enlace 05: BT ↔ AT e MT ↔ AT)
  // ===========================================================================
  for (let i = 0; i < config.linkPairs.length; i++) {
    const [pStart, pEnd] = config.linkPairs[i];
    const span = pStart.distanceTo(pEnd);
    const tubeRadius = span > 220 ? 0.24 : 0.12;
    const dashFreq = Math.max(95.0, Math.min(220.0, span * 0.42));

    const curve = new THREE.LineCurve3(pStart, pEnd);
    const tubeGeo = new THREE.TubeGeometry(curve, 28, tubeRadius, 5, false);
    disposables.push(tubeGeo);

    const uTime = { value: 0 };
    timeUniforms.push(uTime);

    const linkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime,
        uOpacity: { value: 1 },
        uDashFreq: { value: dashFreq },
        uColorCore: { value: new THREE.Color(0x9ef5ff) },
        uColorGlow: { value: new THREE.Color(0x38bdf8) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uDashFreq;
        uniform float uOpacity;
        uniform vec3 uColorCore;
        uniform vec3 uColorGlow;
        varying vec2 vUv;

        void main() {
          // Padrão tracejado luminoso contínuo + pulsos bidirecionais viajando entre as torres
          float dash = smoothstep(0.15, 0.45, sin(vUv.x * uDashFreq - uTime * 3.2) * 0.5 + 0.5);
          float pulseFwd = exp(-pow(fract(vUv.x * 2.4 - uTime * 0.42) - 0.5, 2.0) * 95.0);
          float pulseBack = exp(-pow(fract(vUv.x * 2.0 + uTime * 0.34) - 0.5, 2.0) * 85.0);
          float endFade = smoothstep(0.0, 0.002, vUv.x) * smoothstep(1.0, 0.998, vUv.x);

          float intensity = (0.22 + dash * 0.45 + pulseFwd * 1.15 + pulseBack * 0.85) * endFade;
          vec3 col = mix(uColorGlow, uColorCore, clamp(pulseFwd + pulseBack, 0.0, 1.0));
          gl_FragColor = vec4(col * intensity, clamp(intensity * 0.82, 0.0, 0.96) * uOpacity);
        }
      `,
    });
    disposables.push(linkMat);
    microwaveMaterials.push(linkMat);

    const linkMesh = new THREE.Mesh(tubeGeo, linkMat);
    linkMesh.frustumCulled = false;
    linkMesh.renderOrder = 6;
    root.add(linkMesh);
  }

  // ===========================================================================
  // 2. ONDAS DE COBERTURA + PULSOS OMNI POR TORRE (BT, MT, AT)
  // ===========================================================================
  const waveTime = { value: 0 };
  timeUniforms.push(waveTime);

  const sharedWaveMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: waveTime,
      uOpacity: { value: 1 },
      uColor: { value: new THREE.Color(0x38d9f5) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        float p1 = fract(uTime * 0.21);
        float p2 = fract(uTime * 0.21 + 0.5);
        float ring1 = exp(-pow((r - p1) * 16.0, 2.0)) * (1.0 - p1);
        float ring2 = exp(-pow((r - p2) * 16.0, 2.0)) * (1.0 - p2);

        float boundary = exp(-pow((r - 0.93) * 32.0, 2.0)) * 0.22;
        float centerGlow = (1.0 - smoothstep(0.0, 0.28, r)) * 0.08;

        float alpha = clamp((ring1 + ring2) * 0.14 + boundary * 0.14 + centerGlow, 0.0, 0.18);
        alpha *= smoothstep(1.0, 0.94, r);
        gl_FragColor = vec4(uColor, alpha * uOpacity);
      }
    `,
  });
  disposables.push(sharedWaveMat);

  const omniGlowGeo = new THREE.PlaneGeometry(3.2, 3.2);
  disposables.push(omniGlowGeo);

  const towerVisuals: TowerVisualNode[] = config.towers.map((node) => {
    const waveSize = node.coverageRadius * 2.15;
    const waveGeo = new THREE.PlaneGeometry(waveSize, waveSize);
    waveGeo.rotateX(-Math.PI / 2);
    disposables.push(waveGeo);

    const waveMesh = new THREE.Mesh(waveGeo, sharedWaveMat);
    waveMesh.position.set(node.basePosition.x, node.basePosition.y + 0.24, node.basePosition.z);
    waveMesh.renderOrder = 3;
    root.add(waveMesh);

    const omniGlowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: waveTime,
        uStrength: { value: 0 },
        uColor: { value: new THREE.Color(0x67e8f9) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uStrength;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float d = length((vUv - 0.5) * 2.0);
          float pulse = 0.72 + 0.28 * sin(uTime * 6.0);
          float glow = exp(-d * d * 4.5) * pulse * uStrength;
          gl_FragColor = vec4(uColor, glow * 0.72);
        }
      `,
    });
    disposables.push(omniGlowMat);

    const omniGlowGroup = new THREE.Group();
    omniGlowGroup.position.copy(node.omniTopPosition);
    const og1 = new THREE.Mesh(omniGlowGeo, omniGlowMat);
    const og2 = new THREE.Mesh(omniGlowGeo, omniGlowMat);
    og2.rotation.y = Math.PI / 2;
    omniGlowGroup.add(og1, og2);
    root.add(omniGlowGroup);

    return {
      node,
      omniGlowMat,
      activeVtrs: 0,
    };
  });

  // ===========================================================================
  // 3. HANDOVER AUTOMÁTICO TORRE ↔ VTR MÓVEL (Arco QuadraticBezier + Anel Duplo)
  // ===========================================================================
  const ringGeo = new THREE.PlaneGeometry(6.4, 6.4);
  ringGeo.rotateX(-Math.PI / 2);
  disposables.push(ringGeo);

  const createBeam = (
    mode: RadioMode, from: VtrAgent, to: VtrAgent | null,
    color: number, phase: BeamPhase, lift: number
  ): Beam => {
    const geo = createArcRibbonGeometry();
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: phase !== 'BLOCKED',
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uOpacity: { value: 0 },
        uColorCore: { value: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45) },
        uColorEdge: { value: new THREE.Color(color) },
        uForward: { value: -2 },
        uReverse: { value: -2 },
        uBlocked: { value: Number(phase === 'BLOCKED') },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform vec3 uColorCore;
        uniform vec3 uColorEdge;
        uniform float uForward;
        uniform float uReverse;
        uniform float uBlocked;
        varying vec2 vUv;

        void main() {
          float crossDist = abs(vUv.y - 0.5) * 2.0;
          float core = exp(-crossDist * crossDist * 5.2);
          float fwd = vUv.x - uForward;
          float rev = vUv.x - uReverse;
          float pulse = exp(-fwd * fwd * 180.0) + exp(-rev * rev * 180.0);
          float endFade = smoothstep(0.0, 0.04, vUv.x) * (1.0 - smoothstep(0.96, 1.0, vUv.x));
          float dash = step(0.48, fract(vUv.x * 17.0));
          float blocked = dash * step(0.065, abs(vUv.x - 0.5));
          float lum = mix(0.52 + pulse * 0.92, blocked * 0.72, uBlocked) * core * endFade;
          vec3 col = mix(uColorEdge, uColorCore, clamp(pulse, 0.0, 1.0));
          gl_FragColor = vec4(col * lum, clamp(lum * uOpacity, 0.0, 1.0));
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `RF-${mode}-${from.id}-${to?.id ?? 'ERB'}-${phase}`;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 7;
    root.add(mesh);
    disposables.push(geo, mat);
    return {
      mode, from, to, phase, lift, mesh,
      vertices: geo.getAttribute('position') as THREE.BufferAttribute,
      start: new THREE.Vector3(Infinity, Infinity, Infinity),
      end: new THREE.Vector3(Infinity, Infinity, Infinity),
      opacity: 0,
    };
  };

  const beams: Beam[] = [];
  const towerAssignments = new Map<string, number>();
  const radioGroups = new Map<string, VtrAgent[]>();
  const gatewayHubs = new Map<string, VtrAgent>();
  for (const agent of config.vtrAgents) {
    if (agent.radioMode === 'TMO') {
      beams.push(createBeam('TMO', agent, null, RADIO_MODE_COLORS.TMO, 'BOTH', 8));
      towerAssignments.set(agent.id, -1);
      continue;
    }
    const group = radioGroups.get(agent.pairGroupId);
    if (group) group.push(agent);
    else radioGroups.set(agent.pairGroupId, [agent]);
  }
  for (const [id, agents] of radioGroups) {
    switch (agents[0].radioMode) {
      case 'DMO':
        if (agents.length >= 2) {
          beams.push(createBeam('DMO', agents[0], agents[1], RADIO_MODE_COLORS.DMO, 'BOTH', 0.65));
        }
        break;
      case 'REPEATER': {
        const hub = agents.find((agent) => agent.role === 'REPEATER_HUB');
        const [a, b] = agents.filter((agent) => agent.role === 'REPEATER_END');
        if (!a || !b || !hub) break;
        beams.push(
          createBeam('REPEATER', hub, a, RADIO_MODE_COLORS.REPEATER, 'REPEATER_RETURN', 1.8),
          createBeam('REPEATER', hub, b, RADIO_MODE_COLORS.REPEATER, 'SECOND', 1.8),
          createBeam('REPEATER', a, b, 0xff343e, 'BLOCKED', 0)
        );
        break;
      }
      case 'GATEWAY': {
        const hub = agents.find((agent) => agent.role === 'GATEWAY_HUB');
        if (!hub) break;
        gatewayHubs.set(id, hub);
        towerAssignments.set(hub.id, -1);
        beams.push(createBeam('GATEWAY', hub, null, RADIO_MODE_COLORS.TMO, 'SECOND', 8));
        let endpoint = 0;
        for (const agent of agents) {
          if (agent.role !== 'GATEWAY_END') continue;
          beams.push(createBeam('GATEWAY', agent, hub, RADIO_MODE_COLORS.DMO,
            endpoint++ % 2 === 0 ? 'FIRST_EVEN' : 'FIRST_ODD', 2.1));
        }
        break;
      }
    }
  }

  const rings = config.vtrAgents.filter((agent) =>
    agent.radioMode === 'TMO' || agent.radioMode === 'DMO' || agent.role === 'REPEATER_HUB'
  ).map((agent) => {
    const isRepeater = agent.role === 'REPEATER_HUB';
    const color = new THREE.Color(RADIO_MODE_COLORS[agent.radioMode]);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uOpacity: { value: 0 },
        uFlash: { value: 0 },
        uSweep: { value: 0 },
        uColor: { value: color },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform float uFlash;
        uniform float uSweep;
        uniform vec3 uColor;
        varying vec2 vUv;

        void main() {
          float r = length((vUv - 0.5) * 2.0);
          if (r > 1.0) discard;
          float outer = (r - 0.82) * 50.0;
          float d = (r - mix(0.22, 0.96, uSweep)) * 32.0;
          float edge = exp(-outer * outer) * (0.32 + uFlash * 0.23);
          float flash = exp(-d*d) * uFlash;
          gl_FragColor = vec4(uColor, min(1.0, (edge + flash) * uOpacity));
        }
      `,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.name = `RF-ANEL-${agent.id}`;
    mesh.scale.setScalar(agent.radioMode === 'DMO' ? 1.2 : 1);
    mesh.renderOrder = 4;
    disposables.push(mat);
    root.add(mesh);
    return { agent, mesh, isRepeater };
  });

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const pt = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const sideA = new THREE.Vector3();
  const sideB = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3(1, 0, 0);
  const firstDelta = new THREE.Vector3();
  const secondDelta = new THREE.Vector3();
  const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
  let connectedCount = 0;
  let activeMode: RadioModeFilter = 'ALL';
  let lastTime = 0;

  const updateArcGeometry = (beam: Beam, tower: RFTowerNode | undefined): void => {
    p0.copy(beam.from.antennaPosition);
    if (beam.to) p2.copy(beam.to.antennaPosition);
    else if (tower) p2.copy(tower.omniTopPosition);
    else return;
    if (beam.start.equals(p0) && beam.end.equals(p2)) return;
    beam.start.copy(p0);
    beam.end.copy(p2);
    p1.addVectors(p0, p2).multiplyScalar(0.5);
    p1.y += beam.lift;
    if (tower) p1.y += Math.abs(p2.y - p0.y) * 0.42;

    const vertices = beam.vertices;
    const vertsPerRibbon = (ARC_SEGMENTS + 1) * 2;
    firstDelta.subVectors(p1, p0);
    secondDelta.subVectors(p2, p1);
    for (let i = 0; i <= ARC_SEGMENTS; i++) {
      const t = i / ARC_SEGMENTS;
      curve.getPoint(t, pt);
      tangent.copy(firstDelta).lerp(secondDelta, t).normalize();
      sideA.crossVectors(tangent, Math.abs(tangent.y) > 0.92 ? right : up).normalize();
      sideB.crossVectors(tangent, sideA).normalize();
      const width = beam.phase === 'BLOCKED' ? 0.11 : tower ? 0.28 : 0.18;
      const j = i * 2;
      vertices.setXYZ(j, pt.x - sideA.x * width, pt.y - sideA.y * width, pt.z - sideA.z * width);
      vertices.setXYZ(j + 1, pt.x + sideA.x * width, pt.y + sideA.y * width, pt.z + sideA.z * width);
      const k = vertsPerRibbon + j;
      vertices.setXYZ(k, pt.x - sideB.x * width, pt.y - sideB.y * width, pt.z - sideB.z * width);
      vertices.setXYZ(k + 1, pt.x + sideB.x * width, pt.y + sideB.y * width, pt.z + sideB.z * width);
    }
    vertices.needsUpdate = true;
  };

  const modeOpacity = (mode: RadioMode): number => activeMode === 'ALL' || activeMode === mode ? 1 : 0.15;
  const amber = new THREE.Color(RADIO_MODE_COLORS.DMO);
  const cyan = new THREE.Color(RADIO_MODE_COLORS.TMO);
  const idleNode = 0x343941;

  return {
    group: root,
    getConnectedVtrCount: () => root.visible ? connectedCount : 0,
    getConnectedTower(agent: VtrAgent): SiteTier | undefined {
      const hub = agent.radioMode === 'GATEWAY' ? gatewayHubs.get(agent.pairGroupId) : agent;
      return hub ? config.towers[towerAssignments.get(hub.id) ?? -1]?.tier : undefined;
    },
    setVisible(visible) {
      root.visible = visible;
      if (!visible) {
        for (const agent of config.vtrAgents) {
          agent.antennaNode.material.color.setHex(idleNode);
          agent.antennaNode.scale.setScalar(1);
        }
      }
    },
    setMode(mode) {
      activeMode = mode;
      sharedWaveMat.uniforms.uOpacity.value = activeMode === 'GATEWAY' ? 0.7 : modeOpacity('TMO');
      for (const material of microwaveMaterials) {
        material.uniforms.uOpacity.value = activeMode === 'GATEWAY' ? 1 : modeOpacity('TMO');
      }
    },
    update(elapsed) {
      const dt = Math.min(0.1, Math.max(0, elapsed - lastTime));
      lastTime = elapsed;
      if (!root.visible) return;
      for (const time of timeUniforms) time.value = elapsed;
      for (const tower of towerVisuals) tower.activeVtrs = 0;
      const stage = (elapsed / 2.5) % 1;
      const evenCycle = Math.floor(elapsed / 2.5) % 2 === 0;
      const arrival = stage - 0.46;
      const relayPulse = arrival >= 0 ? Math.max(0, 1 - arrival / 0.22) : 0;
      const radioSweep = (elapsed * 0.7) % 1;
      connectedCount = 0;

      for (const beam of beams) {
        let towerIndex = -1;
        if (!beam.to) {
          let bestDistance = Infinity;
          const oldIndex = towerAssignments.get(beam.from.id) ?? -1;
          for (let i = 0; i < towerVisuals.length; i++) {
            const node = towerVisuals[i].node;
            const distance = Math.hypot(beam.from.position.x - node.basePosition.x,
              beam.from.position.z - node.basePosition.z);
            if (distance > node.coverageRadius) continue;
            const score = distance - (oldIndex === i ? 7 : 0);
            if (score >= bestDistance) continue;
            bestDistance = score;
            towerIndex = i;
          }
          towerAssignments.set(beam.from.id, towerIndex);
          if (towerIndex >= 0) {
            connectedCount++;
            towerVisuals[towerIndex].activeVtrs++;
            if (oldIndex !== towerIndex) beam.opacity = 0;
          }
        }

        let connected = !!beam.to || towerIndex >= 0;
        if (beam.mode === 'REPEATER' && beam.to && config.isRepeaterPathBlocked) {
          const blocked = config.isRepeaterPathBlocked(beam.from.antennaPosition, beam.to.antennaPosition);
          connected = beam.phase === 'BLOCKED' ? blocked : !blocked;
        }
        const targetOpacity = connected ? 1 : 0;
        beam.opacity += (targetOpacity - beam.opacity) * Math.min(1, dt * 8);
        beam.mesh.visible = beam.opacity > 0.015;
        if (!beam.mesh.visible) continue;
        const uniforms = beam.mesh.material.uniforms;
        uniforms.uOpacity.value = beam.opacity * modeOpacity(beam.mode);
        let forward = -2;
        let reverse = -2;
        switch (beam.phase) {
          case 'BOTH':
            forward = (elapsed * 0.7) % 1;
            reverse = 1 - (elapsed * 0.7 + 0.5) % 1;
            break;
          case 'REPEATER_RETURN':
            if (stage < 0.46) reverse = 1 - stage / 0.46;
            else if (stage < 0.92) forward = arrival / 0.46;
            break;
          case 'FIRST_EVEN':
          case 'FIRST_ODD':
            if (stage < 0.46 && (beam.phase === 'FIRST_EVEN') === evenCycle) {
              forward = stage / 0.46;
            }
            break;
          case 'SECOND':
            if (stage >= 0.46 && stage < 0.92) forward = (stage - 0.46) / 0.46;
            break;
        }
        uniforms.uForward.value = forward;
        uniforms.uReverse.value = reverse;
        updateArcGeometry(beam, towerVisuals[towerIndex]?.node);
      }

      for (const ring of rings) {
        const { agent, mesh, isRepeater } = ring;
        mesh.visible = agent.radioMode !== 'TMO' || (towerAssignments.get(agent.id) ?? -1) >= 0;
        mesh.material.uniforms.uOpacity.value = modeOpacity(agent.radioMode);
        mesh.material.uniforms.uFlash.value = isRepeater ? relayPulse : 0.35 * (1 - radioSweep);
        mesh.material.uniforms.uSweep.value = isRepeater
          ? THREE.MathUtils.clamp(arrival / 0.22, 0, 1)
          : radioSweep;
        mesh.position.copy(agent.position);
        mesh.position.y += 0.055;
      }

      for (const agent of config.vtrAgents) {
        const node = agent.antennaNode;
        const filter = modeOpacity(agent.radioMode);
        if (agent.radioMode === 'TMO' && (towerAssignments.get(agent.id) ?? -1) < 0) {
          node.material.color.setHex(idleNode);
          node.scale.setScalar(1);
          continue;
        }
        let pulse = 0.18 + 0.18 * Math.sin(elapsed * 8);
        node.material.color.setHex(RADIO_MODE_COLORS[agent.radioMode]);
        if (agent.role === 'REPEATER_HUB') pulse += relayPulse;
        if (agent.role === 'GATEWAY_END') node.material.color.copy(amber);
        if (agent.role === 'GATEWAY_HUB') {
          const intake = THREE.MathUtils.smoothstep(stage, 0.18, 0.36) *
            (1 - THREE.MathUtils.smoothstep(stage, 0.37, 0.46));
          const uplink = (towerAssignments.get(agent.id) ?? -1) >= 0
            ? THREE.MathUtils.smoothstep(stage, 0.48, 0.70) * (1 - THREE.MathUtils.smoothstep(stage, 0.81, 1))
            : 0;
          node.material.color.lerp(amber, intake).lerp(cyan, uplink);
          pulse += 1.35 * relayPulse;
        }
        node.material.color.multiplyScalar((0.72 + pulse) * filter);
        node.scale.setScalar(1 + pulse * 0.65 * filter);
      }

      for (const tower of towerVisuals) {
        const glow = tower.omniGlowMat.uniforms.uStrength;
        const target = tower.activeVtrs > 0 ? Math.max(modeOpacity('TMO'), modeOpacity('GATEWAY') * 0.65) : 0;
        glow.value += (target - glow.value) * Math.min(1, dt * 7);
      }
    },
    dispose() {
      for (const disposable of disposables) disposable.dispose();
    },
  };
}
