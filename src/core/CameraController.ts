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
import { SBS_EASES } from './gsapSetup';

const WORLD_UP = new THREE.Vector3(0, 1, 0);

// Duração adaptativa por distância (gsap.utils.pipe + mapRange + clamp)
const computeAdaptiveDuration = gsap.utils.pipe(
  gsap.utils.mapRange(2.5, 34, 0.62, 1.22),
  gsap.utils.clamp(0.62, 1.22)
);

export class CameraController {
  public readonly controls: OrbitControls;
  private readonly camera: THREE.PerspectiveCamera;
  private flightTl: gsap.core.Timeline | null = null;
  private prefersReducedMotion = false;

  // Estado do Modo Menu (órbita aérea suave e controles travados até "Começar Experiência")
  private menuIdleActive = true;
  private menuIdlePhaseOffset = 0;
  private lastElapsed = 0;
  private readonly menuAnchorPos = new THREE.Vector3(...MENU_CAMERA_POSE.position);
  private readonly menuTarget = new THREE.Vector3(...MENU_CAMERA_POSE.target);
  private readonly menuOffset = new THREE.Vector3();
  private readonly menuRadius: number;
  private readonly menuBaseAngle: number;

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
    this.controls.maxDistance = 105;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.prefersReducedMotion = mq.matches;
    mq.addEventListener('change', (ev) => {
      this.prefersReducedMotion = ev.matches;
    });

    // Prioridade absoluta do usuário após iniciar: arrastar/zoom cancela o voo GSAP imediatamente
    this.controls.addEventListener('start', this.cancelActiveFlight);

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
   * Interrompe o movimento idle do menu e devolve uma timeline GSAP de zoom cinematográfico
   * (posição + alvo + FOV 54 -> 45) até a pose principal interativa da SBS.
   */
  public createStartZoomTimeline(): gsap.core.Timeline {
    this.menuIdleActive = false;
    this.cancelActiveFlight();

    const destPos = new THREE.Vector3(...HERO_CAMERA_POSE.position);
    const destTarget = new THREE.Vector3(...HERO_CAMERA_POSE.target);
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
    this.focusOn(HERO_CAMERA_POSE);
  }

  public cancelActiveFlight = (): void => {
    if (this.flightTl) {
      this.flightTl.kill();
      this.flightTl = null;
    }
  };

  public update(elapsedSeconds: number): void {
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

    if (this.controls.enabled) {
      this.controls.update();
    } else {
      // Durante o zoom cinematográfico de saída do menu, mantém o olhar alinhado ao alvo animado
      this.camera.lookAt(this.controls.target);
    }

    const groundY = Math.max(0, getTerrainHeight(this.camera.position.x, this.camera.position.z));
    this.camera.position.y = gsap.utils.clamp(groundY + 0.72, 120, this.camera.position.y);
    // Mantém o ponto de foco sempre ancorado à área da ERB (sem se perder no campo/céu)
    this.controls.target.x = gsap.utils.clamp(-9.0, 9.0, this.controls.target.x);
    this.controls.target.y = gsap.utils.clamp(0.45, 44.5, this.controls.target.y);
    this.controls.target.z = gsap.utils.clamp(-8.0, 8.0, this.controls.target.z);
  }

  public dispose(): void {
    this.cancelActiveFlight();
    this.controls.removeEventListener('start', this.cancelActiveFlight);
    this.controls.dispose();
  }
}
