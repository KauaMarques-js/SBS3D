import * as THREE from 'three';
import gsap from 'gsap';
import { TOWER_OMNI_MOUNT_Y } from '../models/TorreTransmissao';
import { VtrAgent } from './TrafficSystem';

export interface RFTowerNode {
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
}

export interface RFSignalSystem {
  group: THREE.Group;
  getConnectedVtrCount(): number;
  setVisible(visible: boolean): void;
  update(elapsedSeconds: number): void;
  dispose(): void;
}

interface TowerVisualNode {
  node: RFTowerNode;
  omniGlowMat: THREE.ShaderMaterial;
  activeVtrs: number;
}

interface VtrLinkSlot {
  agent: VtrAgent;
  spreadX: number;
  spreadZ: number;
  connected: boolean;
  assignedTowerIdx: number;
  fadeState: { opacity: number };
  beamGeo: THREE.BufferGeometry;
  beamMat: THREE.ShaderMaterial;
  beamMesh: THREE.Mesh;
  ringMat: THREE.ShaderMaterial;
  ringMesh: THREE.Mesh;
  originAnchor: THREE.Vector3;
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
          gl_FragColor = vec4(col * intensity, clamp(intensity * 0.82, 0.0, 0.96));
        }
      `,
    });
    disposables.push(linkMat);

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
        gl_FragColor = vec4(uColor, alpha);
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

  const fallbackOrigin =
    config.towers[0]?.omniTopPosition.clone() ?? new THREE.Vector3(0, TOWER_OMNI_MOUNT_Y + 2.4, 0);

  const slots: VtrLinkSlot[] = config.vtrAgents.map((agent, idx) => {
    const beamGeo = createArcRibbonGeometry();
    disposables.push(beamGeo);

    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: waveTime,
        uOpacity: { value: 0 },
        uColorCore: { value: new THREE.Color(0xcffafe) },
        uColorEdge: { value: new THREE.Color(0x22d3ee) },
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
        uniform vec3 uColorCore;
        uniform vec3 uColorEdge;
        varying vec2 vUv;

        void main() {
          float crossDist = abs(vUv.y - 0.5) * 2.0;
          float core = exp(-crossDist * crossDist * 5.2);
          float pulse = exp(-pow(fract(vUv.x * 2.6 - uTime * 1.15) - 0.5, 2.0) * 42.0);
          float pulse2 = exp(-pow(fract(vUv.x * 2.6 - uTime * 1.15 + 0.5) - 0.5, 2.0) * 42.0);
          float endFade = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.94, vUv.x);

          float lum = (0.58 + (pulse + pulse2) * 0.72) * core * endFade;
          vec3 col = mix(uColorEdge, uColorCore, clamp(core * 0.75 + pulse * 0.6, 0.0, 1.0));
          gl_FragColor = vec4(col * lum, clamp(lum * uOpacity, 0.0, 0.95));
        }
      `,
    });
    disposables.push(beamMat);

    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.frustumCulled = false;
    beamMesh.visible = false;
    beamMesh.renderOrder = 7;
    root.add(beamMesh);

    const ringMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: waveTime,
        uOpacity: { value: 0 },
        uColorInner: { value: new THREE.Color(0x67e8f9) },
        uColorOuter: { value: new THREE.Color(0x06b6d4) },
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
        uniform vec3 uColorInner;
        uniform vec3 uColorOuter;
        varying vec2 vUv;

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;

          float pulse = 0.82 + 0.18 * sin(uTime * 5.2);
          float innerRing = exp(-pow((r - 0.54) * 14.0, 2.0));
          float outerRing = exp(-pow((r - 0.84) * 14.0, 2.0)) * pulse;
          float sweep = exp(-pow((r - fract(uTime * 0.55) * 0.92) * 18.0, 2.0)) * 0.55;
          float fill = (1.0 - smoothstep(0.2, 0.86, r)) * 0.16;

          float a = clamp((innerRing * 0.95 + outerRing * 0.85 + sweep + fill) * uOpacity, 0.0, 0.92);
          vec3 col = mix(uColorOuter, uColorInner, clamp(innerRing + sweep, 0.0, 1.0));
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    disposables.push(ringMat);

    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.visible = false;
    ringMesh.renderOrder = 4;
    root.add(ringMesh);

    const spreadX = ((idx % 3) - 1) * 0.45;
    const spreadZ = (idx % 2 === 0 ? 1 : -1) * 0.18;

    return {
      agent,
      spreadX,
      spreadZ,
      connected: false,
      assignedTowerIdx: -1,
      fadeState: { opacity: 0 },
      beamGeo,
      beamMat,
      beamMesh,
      ringMat,
      ringMesh,
      originAnchor: fallbackOrigin.clone(),
    };
  });

  // Vetores pré-alocados para atualização in-place (ZERO GC / alocações no frame loop!)
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const sideA = new THREE.Vector3();
  const sideB = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const altVec = new THREE.Vector3(1, 0, 0);
  const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
  let connectedCount = 0;

  const updateArcGeometry = (slot: VtrLinkSlot): void => {
    p0.copy(slot.originAnchor);
    p2.set(
      slot.agent.position.x,
      slot.agent.position.y + slot.agent.roofHeight,
      slot.agent.position.z
    );
    p1.set(
      (p0.x + p2.x) * 0.5,
      Math.max(p0.y, p2.y) + 5.2,
      (p0.z + p2.z) * 0.5 + 3.2
    );

    const posAttr = slot.beamGeo.attributes.position as THREE.BufferAttribute;
    const vertsPerRibbon = (ARC_SEGMENTS + 1) * 2;

    for (let i = 0; i <= ARC_SEGMENTS; i++) {
      const t = i / ARC_SEGMENTS;
      curve.getPoint(t, pt);
      curve.getTangent(t, tan).normalize();

      const refAxis = Math.abs(tan.y) > 0.92 ? altVec : upVec;
      sideA.crossVectors(tan, refAxis).normalize();
      sideB.crossVectors(tan, sideA).normalize();

      const w = 0.22 * (1.0 - 0.35 * t);

      const i0 = i * 2;
      posAttr.setXYZ(i0, pt.x - sideA.x * w, pt.y - sideA.y * w, pt.z - sideA.z * w);
      posAttr.setXYZ(i0 + 1, pt.x + sideA.x * w, pt.y + sideA.y * w, pt.z + sideA.z * w);

      const j0 = vertsPerRibbon + i * 2;
      posAttr.setXYZ(j0, pt.x - sideB.x * w, pt.y - sideB.y * w, pt.z - sideB.z * w);
      posAttr.setXYZ(j0 + 1, pt.x + sideB.x * w, pt.y + sideB.y * w, pt.z + sideB.z * w);
    }

    posAttr.needsUpdate = true;
  };

  return {
    group: root,
    getConnectedVtrCount: () => (root.visible ? connectedCount : 0),
    setVisible(visible: boolean) {
      root.visible = visible;
    },
    update(elapsedSeconds: number) {
      if (!root.visible) return;
      for (let i = 0; i < timeUniforms.length; i++) {
        timeUniforms[i].value = elapsedSeconds;
      }

      for (let t = 0; t < towerVisuals.length; t++) {
        towerVisuals[t].activeVtrs = 0;
      }

      let activeNow = 0;
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];

        // Handover automático: seleciona a torre mais próxima dentro do raio de cobertura
        let bestIdx = -1;
        let bestDist = Infinity;
        for (let t = 0; t < towerVisuals.length; t++) {
          const tn = towerVisuals[t].node;
          const dist = Math.hypot(
            slot.agent.position.x - tn.basePosition.x,
            slot.agent.position.z - tn.basePosition.z
          );
          if (dist <= tn.coverageRadius && dist < bestDist) {
            bestDist = dist;
            bestIdx = t;
          }
        }

        const inside = bestIdx !== -1;
        if (inside && bestIdx !== slot.assignedTowerIdx) {
          slot.assignedTowerIdx = bestIdx;
          const targetTop = towerVisuals[bestIdx].node.omniTopPosition;
          slot.originAnchor.set(
            targetTop.x + slot.spreadX,
            targetTop.y,
            targetTop.z + slot.spreadZ
          );
        }

        if (inside !== slot.connected) {
          slot.connected = inside;
          gsap.killTweensOf(slot.fadeState);
          gsap.to(slot.fadeState, {
            opacity: inside ? 1 : 0,
            duration: inside ? 0.45 : 0.55,
            ease: inside ? 'power2.out' : 'power2.in',
          });
        }

        const op = slot.fadeState.opacity;
        const visible = op > 0.01 && slot.assignedTowerIdx !== -1;
        slot.beamMesh.visible = visible;
        slot.ringMesh.visible = visible;
        slot.beamMat.uniforms.uOpacity.value = op;
        slot.ringMat.uniforms.uOpacity.value = op;

        if (visible) {
          activeNow++;
          towerVisuals[slot.assignedTowerIdx].activeVtrs++;
          updateArcGeometry(slot);
          slot.ringMesh.position.set(
            slot.agent.position.x,
            slot.agent.position.y + 0.14,
            slot.agent.position.z
          );
        }
      }

      connectedCount = activeNow;
      for (let t = 0; t < towerVisuals.length; t++) {
        const tv = towerVisuals[t];
        const targetGlow = tv.activeVtrs > 0 ? 1.0 : 0.0;
        tv.omniGlowMat.uniforms.uStrength.value +=
          (targetGlow - tv.omniGlowMat.uniforms.uStrength.value) * 0.08;
      }
    },
    dispose() {
      slots.forEach((s) => gsap.killTweensOf(s.fadeState));
      disposables.forEach((d) => d.dispose());
    },
  };
}
