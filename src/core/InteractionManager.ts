import * as THREE from 'three';
import gsap from 'gsap';
import { EquipmentId } from '../data/sbsEquipment';
import { getActiveSiteConfig } from '../presets/siteConfig';

export interface InteractionCallbacks {
  onSelect: (id: EquipmentId) => void;
  onDismiss: () => void;
  isShelterOpen: () => boolean;
  onHoverChange?: (id: EquipmentId | null, clientX: number, clientY: number) => void;
}

interface HighlightableEntry {
  material: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseIntensity: number;
  owned: boolean;
}

const HOVER_TINT = new THREE.Color(0x2a6ca6);
const SELECT_TINT = new THREE.Color(0x3684c4);
const DISCOVERY_TINT = new THREE.Color(0x3a88c8);

/**
 * Gerenciador de Interação Espacial (Raycasting Desktop + Touch IHC):
 * - Diferencia clique/toque de arraste/órbita/pinch por limiar de movimento
 * - Affordance silenciosa no hover: cursor pointer + realce emissivo sutil e elegante (zero neon)
 * - Feedback tátil visual (tap ripple) no ponto do toque/clique
 * - Prioridade inteligente para equipamentos internos (02 e 03) quando o abrigo (04) está aberto
 * - Saída sem fricção por clique fora (céu/terreno) ou tecla ESC
 */
export class InteractionManager {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly callbacks: InteractionCallbacks;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  private readonly clickableMeshes: THREE.Object3D[] = [];
  private readonly highlightGroups = new Map<EquipmentId, HighlightableEntry[]>();

  private hoveredId: EquipmentId | null = null;
  private selectedId: EquipmentId | null = null;
  private enabled = false;

  private readonly activePointers = new Map<number, { x: number; y: number }>();
  private downPos: { x: number; y: number; time: number; pointerType: string } | null = null;
  private gestureWasMultiTouch = false;

  private readonly rippleEl: HTMLElement | null;
  private rippleTl: gsap.core.Timeline | null = null;
  private discoveryTl: gsap.core.Timeline | null = null;
  private readonly reduceMotion: boolean;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    equipmentGroups: Map<EquipmentId, THREE.Group>,
    callbacks: InteractionCallbacks
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.callbacks = callbacks;
    this.rippleEl = document.getElementById('tap-ripple');
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.indexEquipmentGroups(equipmentGroups);

    this.domElement.style.cursor = 'default';
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.domElement.addEventListener('pointermove', this.onPointerMove);
    this.domElement.addEventListener('pointerup', this.onPointerUp);
    this.domElement.addEventListener('pointercancel', this.onPointerCancel);
    this.domElement.addEventListener('pointerleave', this.onPointerLeave);
    window.addEventListener('keydown', this.onKeyDown);
  }

  /**
   * Clona materiais compartilhados uma única vez por equipamento para permitir realce
   * individual suave sem afetar outras peças que compartilham o mesmo material na pbrLibrary.
   */
  private indexEquipmentGroups(equipmentGroups: Map<EquipmentId, THREE.Group>): void {
    equipmentGroups.forEach((group, id) => {
      const clonedCache = new Map<THREE.Material, THREE.Material>();
      const entries: HighlightableEntry[] = [];

      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;

        this.clickableMeshes.push(mesh);
        if (mesh.userData.isHitProxy) return;

        const registerMaterial = (mat: THREE.Material): THREE.Material => {
          if (clonedCache.has(mat)) return clonedCache.get(mat)!;
          if (mat instanceof THREE.MeshStandardMaterial) {
            // Materiais já exclusivos e animados externamente (ex: cutaway do abrigo ou LEDs)
            if (mesh.userData.preserveMaterialInstance || mat.emissiveIntensity >= 1.0) {
              clonedCache.set(mat, mat);
              entries.push({
                material: mat,
                baseEmissive: mat.emissive.clone(),
                baseIntensity: mat.emissiveIntensity,
                owned: false,
              });
              return mat;
            }
            const cloned = mat.clone();
            clonedCache.set(mat, cloned);
            entries.push({
              material: cloned,
              baseEmissive: cloned.emissive.clone(),
              baseIntensity: cloned.emissiveIntensity,
              owned: true,
            });
            return cloned;
          }
          return mat;
        };

        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(registerMaterial);
        } else if (mesh.material) {
          mesh.material = registerMaterial(mesh.material);
        }
      });

      this.highlightGroups.set(id, entries);
    });
  }

  private raycastEquipment(clientX: number, clientY: number): EquipmentId | null {
    const rect = this.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickableMeshes, false);

    const shelterOpen = this.callbacks.isShelterOpen();
    const externalTeltronic = getActiveSiteConfig().externalTeltronic;
    const isInternalId = (eqId: EquipmentId | undefined): boolean =>
      eqId === '02' || (!externalTeltronic && eqId === '03');

    // Filtrar malhas com ignoreRaycast (ex: parede frontal oculta no cutaway)
    const validHits = hits.filter((h) => !h.object.userData.ignoreRaycast);
    if (validHits.length === 0) return null;

    // 1. Prioridade máxima: equipamentos internos (02 no BT; 02 e 03 no MT) quando o gabinete está aberto
    if (shelterOpen) {
      const internalHit = validHits.find((h) =>
        isInternalId(h.object.userData.equipmentId as EquipmentId | undefined)
      );
      if (internalHit) {
        return internalHit.object.userData.equipmentId as EquipmentId;
      }
    }

    // 2. Prioridade para antenas/equipamentos específicos montados na torre (01 Omni e 05 Enlace):
    // evita que cantoneiras, escada ou corrimão da torre (06) "roubem" o hover/clique da antena
    const mountedAntennaHit = validHits.find((h) => {
      const eqId = h.object.userData.equipmentId as EquipmentId | undefined;
      return eqId === '01' || eqId === '05';
    });
    if (mountedAntennaHit) {
      const firstId = validHits[0].object.userData.equipmentId as EquipmentId | undefined;
      if (!firstId || firstId === '06' || firstId === '01' || firstId === '05') {
        return mountedAntennaHit.object.userData.equipmentId as EquipmentId;
      }
    }

    // 3. Demais equipamentos (03 Teltronic externo no BT, 04 Gabinete ou 06 Torre)
    for (const hit of validHits) {
      const eqId = hit.object.userData.equipmentId as EquipmentId | undefined;
      if (!eqId) continue;
      if (!shelterOpen && isInternalId(eqId)) {
        return '04';
      }
      return eqId;
    }

    return null;
  }

  private applyGroupHighlight(id: EquipmentId, mode: 'none' | 'hover' | 'selected'): void {
    const entries = this.highlightGroups.get(id);
    if (!entries) return;

    const targetColor = mode === 'selected' ? SELECT_TINT : HOVER_TINT;
    const boost = mode === 'selected' ? 0.22 : mode === 'hover' ? 0.16 : 0;

    for (const entry of entries) {
      // Preserva LEDs/faróis que já possuem emissivo forte próprio
      if (entry.baseIntensity >= 1.0) continue;

      gsap.killTweensOf(entry.material.emissive);
      gsap.killTweensOf(entry.material);

      if (boost > 0) {
        gsap.to(entry.material.emissive, {
          r: targetColor.r,
          g: targetColor.g,
          b: targetColor.b,
          duration: 0.24,
          ease: 'power2.out',
        });
        gsap.to(entry.material, {
          emissiveIntensity: entry.baseIntensity + boost,
          duration: 0.24,
          ease: 'power2.out',
        });
      } else {
        gsap.to(entry.material.emissive, {
          r: entry.baseEmissive.r,
          g: entry.baseEmissive.g,
          b: entry.baseEmissive.b,
          duration: 0.28,
          ease: 'power2.out',
        });
        gsap.to(entry.material, {
          emissiveIntensity: entry.baseIntensity,
          duration: 0.28,
          ease: 'power2.out',
        });
      }
    }
  }

  private refreshHighlights(): void {
    this.highlightGroups.forEach((_, id) => {
      if (id === this.selectedId) {
        this.applyGroupHighlight(id, 'selected');
      } else if (id === this.hoveredId) {
        this.applyGroupHighlight(id, 'hover');
      } else {
        this.applyGroupHighlight(id, 'none');
      }
    });
  }

  public setEnabled(nextEnabled: boolean): void {
    this.enabled = nextEnabled;
    if (!nextEnabled) {
      this.hoveredId = null;
      this.activePointers.clear();
      this.downPos = null;
      this.callbacks.onHoverChange?.(null, 0, 0);
      this.domElement.style.cursor = 'default';
    } else {
      this.domElement.style.cursor = 'grab';
    }
  }

  public setSelected(id: EquipmentId | null): void {
    this.cancelDiscoveryWave();
    this.selectedId = id;
    this.refreshHighlights();
  }

  /**
   * Executa uma única onda suave de realce emissivo (~0.8s por peça) para sinalizar
   * interatividade no 3D sem textos nem pins (ideal para mobile e primeira carga).
   */
  public playDiscoveryWave(ids: EquipmentId[], delaySeconds = 0.65): void {
    if (this.reduceMotion || ids.length === 0) return;

    this.cancelDiscoveryWave();
    const tl = gsap.timeline({
      delay: delaySeconds,
      onComplete: () => {
        if (this.discoveryTl === tl) {
          this.discoveryTl = null;
        }
        this.refreshHighlights();
      },
    });

    ids.forEach((id, index) => {
      const entries = this.highlightGroups.get(id);
      if (!entries) return;

      const offset = index * 0.14;
      const eligible = entries.filter((e) => e.baseIntensity < 1.0);
      if (eligible.length === 0) return;

      const emissives = eligible.map((e) => e.material.emissive);
      const mats = eligible.map((e) => e.material);

      tl.to(
        emissives,
        {
          r: DISCOVERY_TINT.r,
          g: DISCOVERY_TINT.g,
          b: DISCOVERY_TINT.b,
          duration: 0.34,
          ease: 'power2.out',
        },
        offset
      )
        .to(
          mats,
          {
            emissiveIntensity: (i: number) => eligible[i].baseIntensity + 0.28,
            duration: 0.34,
            ease: 'power2.out',
          },
          offset
        )
        .to(
          emissives,
          {
            r: (i: number) => eligible[i].baseEmissive.r,
            g: (i: number) => eligible[i].baseEmissive.g,
            b: (i: number) => eligible[i].baseEmissive.b,
            duration: 0.46,
            ease: 'power2.inOut',
          },
          offset + 0.34
        )
        .to(
          mats,
          {
            emissiveIntensity: (i: number) => eligible[i].baseIntensity,
            duration: 0.46,
            ease: 'power2.inOut',
          },
          offset + 0.34
        );
    });

    this.discoveryTl = tl;
  }

  private cancelDiscoveryWave(): void {
    if (!this.discoveryTl) return;
    this.discoveryTl.kill();
    this.discoveryTl = null;
  }

  private triggerTapRipple(clientX: number, clientY: number): void {
    if (!this.rippleEl) return;
    this.rippleTl?.kill();

    this.rippleTl = gsap.timeline();
    this.rippleTl.fromTo(
      this.rippleEl,
      { x: clientX, y: clientY, scale: 0.35, autoAlpha: 0.9 },
      { scale: 1.55, autoAlpha: 0, duration: 0.42, ease: 'power2.out' }
    );
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.enabled) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.activePointers.size > 1) {
      this.gestureWasMultiTouch = true;
      this.downPos = null;
      return;
    }

    this.gestureWasMultiTouch = false;
    this.downPos = {
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
      pointerType: e.pointerType,
    };

    if (e.pointerType === 'mouse') {
      this.domElement.style.cursor = 'grabbing';
      this.callbacks.onHoverChange?.(null, e.clientX, e.clientY);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.enabled) return;
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Hover visual apenas para ponteiro fino (mouse/caneta) fora de arraste
    if (e.pointerType !== 'mouse' || this.activePointers.size > 0) return;

    const hitId = this.raycastEquipment(e.clientX, e.clientY);
    if (hitId !== this.hoveredId) {
      if (hitId) this.cancelDiscoveryWave();
      this.hoveredId = hitId;
      this.domElement.style.cursor = hitId ? 'pointer' : 'grab';
      this.refreshHighlights();
    }
    this.callbacks.onHoverChange?.(hitId, e.clientX, e.clientY);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.enabled) return;
    this.activePointers.delete(e.pointerId);

    if (this.gestureWasMultiTouch) {
      if (this.activePointers.size === 0) this.gestureWasMultiTouch = false;
      return;
    }

    const start = this.downPos;
    this.downPos = null;
    if (!start) return;

    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const elapsed = performance.now() - start.time;
    const moveThreshold = start.pointerType === 'touch' ? 10 : 6;

    // Restaurar cursor no desktop
    if (e.pointerType === 'mouse') {
      const hoverAfter = this.raycastEquipment(e.clientX, e.clientY);
      this.hoveredId = hoverAfter;
      this.domElement.style.cursor = hoverAfter ? 'pointer' : 'grab';
      this.refreshHighlights();
    }

    // Só considera clique/toque intencional se não foi arraste de câmera
    if (dist > moveThreshold || elapsed > 520) return;

    const clickedId = this.raycastEquipment(e.clientX, e.clientY);
    if (clickedId) {
      this.callbacks.onHoverChange?.(null, e.clientX, e.clientY);
      this.triggerTapRipple(e.clientX, e.clientY);
      this.callbacks.onSelect(clickedId);
    } else if (this.selectedId !== null || this.callbacks.isShelterOpen()) {
      this.callbacks.onDismiss();
    }
  };

  private onPointerCancel = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    this.downPos = null;
    if (this.activePointers.size === 0) {
      this.gestureWasMultiTouch = false;
    }
  };

  private onPointerLeave = (): void => {
    if (!this.enabled) return;
    if (this.hoveredId !== null) {
      this.hoveredId = null;
      this.refreshHighlights();
    }
    this.callbacks.onHoverChange?.(null, 0, 0);
    this.domElement.style.cursor = 'grab';
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    if (e.key === 'Escape' && (this.selectedId !== null || this.callbacks.isShelterOpen())) {
      this.callbacks.onDismiss();
    }
  };

  public dispose(): void {
    this.rippleTl?.kill();
    this.cancelDiscoveryWave();
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('pointercancel', this.onPointerCancel);
    this.domElement.removeEventListener('pointerleave', this.onPointerLeave);
    window.removeEventListener('keydown', this.onKeyDown);

    this.highlightGroups.forEach((entries) => {
      entries.forEach((e) => {
        gsap.killTweensOf(e.material.emissive);
        gsap.killTweensOf(e.material);
        if (e.owned) {
          e.material.dispose();
        }
      });
    });
  }
}
