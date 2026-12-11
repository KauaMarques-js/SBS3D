import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';
import {
  CameraPose,
  HERO_CAMERA_FOV,
  HERO_CAMERA_POSE,
  MENU_CAMERA_FOV,
  MENU_CAMERA_POSE,
} from '../data/sbsEquipment';
import { getTerrainHeight } from '../environment/TerrainAndYard';
import {
  SiteTier,
  TIER_WORLD_OFFSETS,
  getCurrentEnvironment,
  getCurrentSiteTier,
  hasComandoRegional,
  hasRuralHighway,
} from '../presets/siteConfig';
import { SBS_EASES } from './gsapSetup';
import { VtrAgent } from '../systems/VtrFleet';

const WORLD_UP = new THREE.Vector3(0, 1, 0);

// Duração adaptativa por distância (suporta voos curtos em equipamentos e voos suaves entre vértices BT/MT/AT)
const computeAdaptiveDuration = gsap.utils.pipe(
  gsap.utils.mapRange(2.5, 480, 0.65, 2.1),
  gsap.utils.clamp(0.65, 2.1)
);

export class CameraController {
  public readonly controls: OrbitControls;
  private readonly camera: THREE.PerspectiveCamera;
  private flightTl: gsap.core.Timeline | null = null;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private prefersReducedMotion = false;
  private readonly handleMotionPreference = (event: MediaQueryListEvent): void => {
    this.prefersReducedMotion = event.matches;
  };

  // Estado do Modo Menu (órbita aérea suave e controles travados até "Começar Experiência")
  private menuIdleActive = true;
  private menuIdlePhaseOffset = 0;
  private lastElapsed = 0;
  private readonly menuAnchorPos = new THREE.Vector3(...MENU_CAMERA_POSE.position);
  private readonly menuTarget = new THREE.Vector3(...MENU_CAMERA_POSE.target);
  private readonly menuOffset = new THREE.Vector3();
  private menuRadius: number;
  private menuBaseAngle: number;
  private activeHeroPose: CameraPose = HERO_CAMERA_POSE;
  private activeWorldOffset: readonly [number, number, number] = TIER_WORLD_OFFSETS.BT;
  private isCrossWorldFlying = false;
  private freeView = false;
  private followedVtr: VtrAgent | null = null;
  private followTween: gsap.core.Tween | null = null;
  private followApproach = false;
  private readonly followProgress = { value: 1 };
  private readonly followAnchor = new THREE.Vector3();
  private readonly followNext = new THREE.Vector3();
  private readonly followDelta = new THREE.Vector3();
  private readonly followStartCamera = new THREE.Vector3();
  private readonly followStartTarget = new THREE.Vector3();
  private readonly followOffset = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
    this.camera = camera;
    this.controls = new OrbitControls(camera, domElement);

    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.068;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.95;
    this.controls.panSpeed = 0.85;
    this.controls.screenSpacePanning = true;
    this.controls.zoomToCursor = false;
    this.controls.minDistance = 2.2;
    this.controls.maxDistance = 118;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;

    this.prefersReducedMotion = this.reducedMotion.matches;
    this.reducedMotion.addEventListener('change', this.handleMotionPreference);

    // Prioridade absoluta do usuário após iniciar: arrastar/zoom cancela o voo GSAP imediatamente
    this.controls.addEventListener('start', this.handleOrbitStart);

    // Calcular raio e ângulo base para flutuação/órbita aérea sutil no menu
    this.menuOffset.subVectors(this.menuAnchorPos, this.menuTarget);
    this.menuRadius = Math.hypot(this.menuOffset.x, this.menuOffset.z);
    this.menuBaseAngle = Math.atan2(this.menuOffset.z, this.menuOffset.x);

    // Inicializar em Modo Menu (pose afastada + FOV aberto + OrbitControls desativado)
    this.controls.enabled = false;
    this.camera.fov = MENU_CAMERA_FOV;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.menuAnchorPos);
    this.controls.target.copy(this.menuTarget);
    this.camera.lookAt(this.menuTarget);
  }

  public isReducedMotion(): boolean {
    return this.prefersReducedMotion;
  }

  /**
   * Desloca suavemente a câmera via GSAP em voo contínuo e vivo entre os 3 vértices (BT / MT / AT)
   * acompanhando o enlace da Antena Omni com arco aéreo suave e leve respiração de FOV (44° -> 50° -> 44°).
   */
  public applyScenarioPoses(
    menuPose: CameraPose,
    heroPose: CameraPose,
    tier: SiteTier,
    immediateSnap = false,
    flyToPose = true
  ): void {
    this.activeHeroPose = heroPose;
    this.activeWorldOffset = TIER_WORLD_OFFSETS[tier];
    this.menuAnchorPos.set(...menuPose.position);
    this.menuTarget.set(...menuPose.target);
    this.menuOffset.subVectors(this.menuAnchorPos, this.menuTarget);
    this.menuRadius = Math.hypot(this.menuOffset.x, this.menuOffset.z);
    this.menuBaseAngle = Math.atan2(this.menuOffset.z, this.menuOffset.x);
    if (!flyToPose) return;
    this.stopFollowing();
    this.freeView = false;

    if (this.menuIdleActive) {
      this.cancelActiveFlight();
      if (immediateSnap || this.prefersReducedMotion) {
        this.menuIdlePhaseOffset = this.lastElapsed;
        this.camera.fov = MENU_CAMERA_FOV;
        this.camera.updateProjectionMatrix();
        this.camera.position.copy(this.menuAnchorPos);
        this.controls.target.copy(this.menuTarget);
        this.camera.lookAt(this.menuTarget);
        return;
      }

      // Voo aéreo suave entre vértices enquanto ainda está na tela do Menu Inicial
      this.menuIdleActive = false;
      this.isCrossWorldFlying = true;
      const dist = this.camera.position.distanceTo(this.menuAnchorPos);
      const dur = gsap.utils.clamp(1.25, 1.85, dist / 250);
      const peakY = Math.max(this.camera.position.y, this.menuAnchorPos.y) + 34;
      const tl = gsap.timeline({
        onComplete: () => {
          if (this.flightTl === tl) {
            this.flightTl = null;
          }
          this.isCrossWorldFlying = false;
          this.menuIdlePhaseOffset = this.lastElapsed;
          this.menuIdleActive = true;
        },
      });
      tl.to(this.camera.position, {
        x: this.menuAnchorPos.x,
        z: this.menuAnchorPos.z,
        duration: dur,
        ease: 'power2.inOut',
      }, 0)
        .to(this.camera.position, { y: peakY, duration: dur * 0.45, ease: 'sine.out' }, 0)
        .to(this.camera.position, { y: this.menuAnchorPos.y, duration: dur * 0.55, ease: 'power2.inOut' }, dur * 0.45)
        .to(this.controls.target, {
          x: this.menuTarget.x,
          y: this.menuTarget.y,
          z: this.menuTarget.z,
          duration: dur,
          ease: 'power2.inOut',
        }, 0);
      this.flightTl = tl;
      return;
    }

    if (immediateSnap) {
      this.cancelActiveFlight();
      this.camera.position.set(...heroPose.position);
      this.controls.target.set(...heroPose.target);
      this.controls.update();
    } else {
      const destPos = new THREE.Vector3(...heroPose.position);
      const travelDist = this.camera.position.distanceTo(destPos);
      // Voo cinematográfico elevado acompanhando os feixes da Antena Omni através da névoa suave
      if (travelDist > 90 && !this.prefersReducedMotion) {
        this.cancelActiveFlight();
        this.isCrossWorldFlying = true;
        const destTarget = new THREE.Vector3(...heroPose.target);
        const dur = gsap.utils.clamp(1.4, 1.95, travelDist / 235);
        const startY = this.camera.position.y;
        const peakY = Math.max(startY, destPos.y) + 42;
        const midTargetY = Math.max(this.controls.target.y, destTarget.y) + 18;

        const tl = gsap.timeline({
          onComplete: () => {
            if (this.flightTl === tl) {
              this.flightTl = null;
            }
            this.isCrossWorldFlying = false;
            this.camera.fov = HERO_CAMERA_FOV;
            this.camera.updateProjectionMatrix();
          },
        });
        tl.to(this.camera.position, { x: destPos.x, z: destPos.z, duration: dur, ease: 'power2.inOut' }, 0)
          .to(this.camera.position, { y: peakY, duration: dur * 0.45, ease: 'sine.out' }, 0)
          .to(this.camera.position, { y: destPos.y, duration: dur * 0.55, ease: 'power2.inOut' }, dur * 0.45)
          .to(
            this.controls.target,
            { x: destTarget.x, z: destTarget.z, duration: dur, ease: 'power2.inOut' },
            0
          )
          .to(this.controls.target, { y: midTargetY, duration: dur * 0.42, ease: 'sine.out' }, 0)
          .to(this.controls.target, { y: destTarget.y, duration: dur * 0.58, ease: 'power2.inOut' }, dur * 0.42)
          .to(
            this.camera,
            {
              fov: HERO_CAMERA_FOV + 6,
              duration: dur * 0.44,
              ease: 'sine.out',
              onUpdate: () => this.camera.updateProjectionMatrix(),
            },
            0
          )
          .to(
            this.camera,
            {
              fov: HERO_CAMERA_FOV,
              duration: dur * 0.56,
              ease: 'power2.inOut',
              onUpdate: () => this.camera.updateProjectionMatrix(),
            },
            dur * 0.44
          );
        this.flightTl = tl;
      } else {
        this.focusOn(heroPose, 1.0);
      }
    }
  }

  /**
   * Interrompe o movimento idle do menu e devolve uma timeline GSAP de zoom cinematográfico
   * (posição + alvo + FOV 54 -> 45) até a pose principal interativa da SBS.
   */
  public createStartZoomTimeline(): gsap.core.Timeline {
    this.menuIdleActive = false;
    this.cancelActiveFlight();

    const destPos = new THREE.Vector3(...this.activeHeroPose.position);
    const destTarget = new THREE.Vector3(...this.activeHeroPose.target);
    const duration = this.prefersReducedMotion ? 0.01 : 1.9;

    const tl = gsap.timeline({
      defaults: { duration, ease: 'power3.inOut' },
      onComplete: () => {
        if (this.flightTl === tl) {
          this.flightTl = null;
        }
        this.controls.enabled = true;
        this.controls.update();
      },
    });

    tl.to(this.camera.position, { x: destPos.x, y: destPos.y, z: destPos.z }, 0)
      .to(this.controls.target, { x: destTarget.x, y: destTarget.y, z: destTarget.z }, 0)
      .to(
        this.camera,
        {
          fov: HERO_CAMERA_FOV,
          onUpdate: () => {
            this.camera.updateProjectionMatrix();
          },
        },
        0
      );

    this.flightTl = tl;
    return tl;
  }

  /**
   * Transição cinematográfica inversa: trava controles e retorna suavemente
   * à pose aérea do Menu Inicial (posição + alvo + FOV 45 -> 54), retomando o idle sem salto.
   */
  public createReturnToMenuTimeline(): gsap.core.Timeline {
    this.stopFollowing();
    this.freeView = false;
    this.menuIdleActive = false;
    this.cancelActiveFlight();
    this.controls.enabled = false;

    const destPos = this.menuAnchorPos;
    const destTarget = this.menuTarget;
    const duration = this.prefersReducedMotion ? 0.01 : 1.35;

    const tl = gsap.timeline({
      defaults: { duration, ease: 'power3.inOut' },
      onComplete: () => {
        if (this.flightTl === tl) {
          this.flightTl = null;
        }
        this.menuIdlePhaseOffset = this.lastElapsed;
        this.menuIdleActive = true;
      },
    });

    tl.to(this.camera.position, { x: destPos.x, y: destPos.y, z: destPos.z }, 0)
      .to(this.controls.target, { x: destTarget.x, y: destTarget.y, z: destTarget.z }, 0)
      .to(
        this.camera,
        {
          fov: MENU_CAMERA_FOV,
          onUpdate: () => {
            this.camera.updateProjectionMatrix();
          },
        },
        0
      );

    this.flightTl = tl;
    return tl;
  }

  /**
   * Calcula o alvo deslocado no espaço da tela para que o equipamento nunca fique
   * atrás do card lateral (desktop) nem do bottom-sheet (mobile).
   */
  private computeFramedTarget(pose: CameraPose): THREE.Vector3 {
    const pos = new THREE.Vector3(...pose.position);
    const target = new THREE.Vector3(...pose.target);

    const isMobile = window.innerWidth < 768;
    const shiftAmount = isMobile
      ? (pose.mobileScreenShift ?? 0)
      : (pose.desktopScreenShift ?? 0);

    if (shiftAmount === 0) return target;

    const viewDir = new THREE.Vector3().subVectors(target, pos);
    const dist = viewDir.length();
    viewDir.normalize();

    const right = new THREE.Vector3().crossVectors(viewDir, WORLD_UP).normalize();
    const up = new THREE.Vector3().crossVectors(right, viewDir).normalize();

    if (isMobile) {
      target.addScaledVector(up, -dist * shiftAmount);
    } else {
      target.addScaledVector(right, dist * shiftAmount);
    }

    return target;
  }

  public focusOn(pose: CameraPose, overrideDuration?: number): void {
    this.stopFollowing();
    this.freeView = false;
    this.cancelActiveFlight();

    const destPos = new THREE.Vector3(...pose.position);
    const destTarget = this.computeFramedTarget(pose);

    if (window.innerWidth < 768) {
      const back = new THREE.Vector3().subVectors(destPos, destTarget).multiplyScalar(0.18);
      destPos.add(back);
    }

    const travelDist = this.camera.position.distanceTo(destPos);
    const duration = this.prefersReducedMotion
      ? 0
      : (overrideDuration ?? computeAdaptiveDuration(travelDist));

    if (duration === 0) {
      this.camera.position.copy(destPos);
      this.controls.target.copy(destTarget);
      this.controls.update();
      return;
    }

    this.flightTl = gsap.timeline({
      defaults: { duration, ease: SBS_EASES.camera },
      onComplete: () => {
        this.flightTl = null;
      },
    });

    this.flightTl
      .to(this.camera.position, { x: destPos.x, y: destPos.y, z: destPos.z }, 0)
      .to(this.controls.target, { x: destTarget.x, y: destTarget.y, z: destTarget.z }, 0);
  }

  public resetToOverview(): void {
    this.focusOn(this.activeHeroPose);
  }

  public cancelActiveFlight = (): void => {
    gsap.killTweensOf(this.camera);
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.controls.target);
    if (this.isCrossWorldFlying && this.controls.enabled) {
      this.camera.fov = HERO_CAMERA_FOV;
      this.camera.updateProjectionMatrix();
    }
    this.isCrossWorldFlying = false;
    if (this.flightTl) {
      this.flightTl.kill();
      this.flightTl = null;
    }
  };

  public get followedVtrId(): string | null {
    return this.followedVtr?.id ?? null;
  }

  public followVtr(agent: VtrAgent): void {
    this.stopFollowing();
    this.cancelActiveFlight();
    this.freeView = true;
    this.followedVtr = agent;
    this.followAnchor.copy(agent.antennaPosition);
    this.followStartCamera.subVectors(this.camera.position, this.followAnchor);
    this.followStartTarget.subVectors(this.controls.target, this.followAnchor);
    this.setFollowOffset(agent);
    this.followProgress.value = this.prefersReducedMotion ? 1 : 0;
    this.followApproach = !this.prefersReducedMotion;
    if (this.prefersReducedMotion) {
      this.camera.position.copy(this.followAnchor).add(this.followOffset);
      this.controls.target.copy(this.followAnchor);
      return;
    }
    this.followTween = gsap.to(this.followProgress, {
      value: 1,
      duration: 0.9,
      ease: 'power2.out',
      onComplete: () => { this.followTween = null; },
    });
  }

  public stopFollowing(): boolean {
    if (!this.followedVtr) return false;
    this.followedVtr = null;
    this.finishFollowApproach();
    this.controls.enabled = true;
    return true;
  }

  private finishFollowApproach(): void {
    this.followTween?.kill();
    this.followTween = null;
    this.followApproach = false;
  }

  private handleOrbitStart = (): void => {
    this.finishFollowApproach();
    this.cancelActiveFlight();
  };

  private setFollowOffset(agent: VtrAgent): void {
    const distance = agent.role === 'REPEATER_HUB' ? 19 : agent.role === 'GATEWAY_HUB' ? 16 : 13;
    const height = agent.role === 'REPEATER_HUB' ? 8 : 6;
    this.followOffset.set(distance * 0.62, height, -distance).applyAxisAngle(WORLD_UP, agent.meshRoot.rotation.y);
  }

  private updateFollow(agent: VtrAgent, delta: number): void {
    this.followNext.copy(agent.antennaPosition);
    this.followDelta.copy(this.followNext).sub(this.followAnchor)
      .multiplyScalar(1 - Math.exp(-delta * 14));
    this.followAnchor.add(this.followDelta);
    const blend = this.followProgress.value;
    if (this.followApproach) {
      this.camera.position.copy(this.followStartCamera).lerp(this.followOffset, blend).add(this.followAnchor);
      this.controls.target.copy(this.followStartTarget).multiplyScalar(1 - blend).add(this.followAnchor);
      if (blend === 1) this.followApproach = false;
      return;
    }
    this.camera.position.add(this.followDelta);
    this.controls.target.add(this.followDelta);
  }

  public update(elapsedSeconds: number, deltaSeconds: number): void {
    this.lastElapsed = elapsedSeconds;

    if (this.menuIdleActive) {
      if (!this.prefersReducedMotion) {
        // Movimento aéreo lento e contínuo ao redor da estação mantendo o olhar na torre
        const idleT = elapsedSeconds - this.menuIdlePhaseOffset;
        const driftAngle = this.menuBaseAngle + Math.sin(idleT * 0.14) * 0.17;
        const floatY = Math.sin(idleT * 0.28) * 0.65;
        this.camera.position.set(
          this.menuTarget.x + Math.cos(driftAngle) * this.menuRadius,
          this.menuAnchorPos.y + floatY,
          this.menuTarget.z + Math.sin(driftAngle) * this.menuRadius
        );
      }
      this.camera.lookAt(this.controls.target);
      return;
    }

    if (this.followedVtr) this.updateFollow(this.followedVtr, deltaSeconds);
    if (this.controls.enabled && !this.followApproach && !this.flightTl) {
      this.controls.update();
    } else {
      // Durante o zoom cinematográfico de saída do menu, mantém o olhar alinhado ao alvo animado
      this.camera.lookAt(this.controls.target);
    }

    // Altura real do solo considerando o offset do vértice BT no chunk unificado
    const [btx, , btz] = TIER_WORLD_OFFSETS.BT;
    const localBtX = this.camera.position.x - btx;
    const localBtZ = this.camera.position.z - btz;
    const insideBtChunk = Math.abs(localBtX) < 192 && Math.abs(localBtZ) < 192;
    const groundY = insideBtChunk ? Math.max(0, getTerrainHeight(localBtX, localBtZ)) : 0;
    const maxCamY = this.isCrossWorldFlying ? 140 : 88;
    this.camera.position.y = gsap.utils.clamp(groundY + 0.72, maxCamY, this.camera.position.y);

    // Durante a transição GSAP, o alvo acompanha a trajetória até a vista escolhida.
    if (this.flightTl || this.freeView) return;

    // Mantém o ponto de foco e o zoom restritos ao vértice ativo (evita sair para áreas sem textura entre chunks)
    const currentTier = getCurrentSiteTier();
    const currentEnv = getCurrentEnvironment();
    const [ox, , oz] = this.activeWorldOffset;
    const isUrbanOrCR = currentTier !== 'BT' || hasComandoRegional(currentEnv);
    const maxTargetX = ox + (isUrbanOrCR ? 28.0 : 12.0);
    const maxTargetZ = oz + (currentTier !== 'BT' || hasRuralHighway(currentEnv) ? 22.0 : 12.0);
    this.controls.target.x = gsap.utils.clamp(ox - 16.0, maxTargetX, this.controls.target.x);
    this.controls.target.y = gsap.utils.clamp(0.45, 64.0, this.controls.target.y);
    this.controls.target.z = gsap.utils.clamp(oz - 16.0, maxTargetZ, this.controls.target.z);
  }

  public dispose(): void {
    this.stopFollowing();
    this.cancelActiveFlight();
    this.controls.removeEventListener('start', this.handleOrbitStart);
    this.reducedMotion.removeEventListener('change', this.handleMotionPreference);
    this.controls.dispose();
  }
}
