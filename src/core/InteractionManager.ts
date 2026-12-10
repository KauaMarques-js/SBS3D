import * as THREE from 'three';
import gsap from 'gsap';
import { EquipmentId } from '../data/sbsEquipment';
import { SiteTier, getActiveSiteConfig } from '../presets/siteConfig';
import { VtrAgent } from '../systems/VtrFleet';

export interface InteractionCallbacks {
  onSelect: (id: EquipmentId, tier: SiteTier) => void;
  onDismiss: () => void;
  onSelectVtr: (id: string) => void;
  onStopFollowing: () => boolean;
  isShelterOpen: (tier: SiteTier) => boolean;
  onHoverChange?: (
    id: EquipmentId | null,
    tier: SiteTier | null,
    clientX: number,
    clientY: number
  ) => void;
}

type EquipmentKey = `${SiteTier}:${EquipmentId}`;

interface HighlightableEntry {
  material: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseIntensity: number;
  owned: boolean;
}

const HOVER_TINT = new THREE.Color(0x2a6ca6);
const SELECT_TINT = new THREE.Color(0x3684c4);
const DISCOVERY_TINT = new THREE.Color(0x3a88c8);

function makeKey(tier: SiteTier, id: EquipmentId): EquipmentKey {
  return `${tier}:${id}`;
}

/**
 * Gerenciador de Interação Espacial Multi-Estação (BT / MT / AT simultâneos no mesmo chunk):
 * - Indexa os 6 equipamentos (01–06) das 3 estações respeitando suas posições mundiais no triângulo
 * - Diferencia clique/toque de arraste/órbita/pinch por limiar de movimento
 * - Prioridade inteligente para equipamentos internos (02 e 03) quando o abrigo daquela estação está aberto
 */
export class InteractionManager {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly callbacks: InteractionCallbacks;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  private readonly clickableMeshes: THREE.Object3D[] = [];
  private readonly vtrMeshes: THREE.Object3D[] = [];
  private readonly vtrHits: THREE.Intersection[] = [];
  private readonly highlightGroups = new Map<EquipmentKey, HighlightableEntry[]>();

  private hoveredKey: EquipmentKey | null = null;
  private selectedKey: EquipmentKey | null = null;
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
    stationsByTier: Map<SiteTier, Map<EquipmentId, THREE.Group>>,
    vtrAgents: readonly VtrAgent[],
    callbacks: InteractionCallbacks
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.callbacks = callbacks;
    this.rippleEl = document.getElementById('tap-ripple');
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    stationsByTier.forEach((equipmentGroups, tier) => {
      this.indexStationGroups(tier, equipmentGroups);
    });
    for (const vtr of vtrAgents) {
      vtr.meshRoot.traverse((object) => {
        if (object instanceof THREE.Mesh && !object.userData.ignoreRaycast) this.vtrMeshes.push(object);
      });
    }

    this.domElement.style.cursor = 'default';
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.domElement.addEventListener('pointermove', this.onPointerMove);
    this.domElement.addEventListener('pointerup', this.onPointerUp);
    this.domElement.addEventListener('pointercancel', this.onPointerCancel);
    this.domElement.addEventListener('pointerleave', this.onPointerLeave);
    window.addEventListener('keydown', this.onKeyDown);
  }

  private indexStationGroups(
    tier: SiteTier,
    equipmentGroups: Map<EquipmentId, THREE.Group>
  ): void {
    equipmentGroups.forEach((group, id) => {
      const clonedCache = new Map<THREE.Material, THREE.Material>();
      const entries: HighlightableEntry[] = [];

      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;

        mesh.userData.siteTier = tier;
        this.clickableMeshes.push(mesh);
        if (mesh.userData.isHitProxy) return;

        const registerMaterial = (mat: THREE.Material): THREE.Material => {
          if (clonedCache.has(mat)) return clonedCache.get(mat)!;
          if (mat instanceof THREE.MeshStandardMaterial) {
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

      this.highlightGroups.set(makeKey(tier, id), entries);
    });
  }

  private raycastEquipment(
    clientX: number,
    clientY: number
  ): { tier: SiteTier; id: EquipmentId } | null {
    const rect = this.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickableMeshes, false);

    const validHits = hits.filter((h) => !h.object.userData.ignoreRaycast);
    if (validHits.length === 0) return null;

    const hitTier = validHits[0].object.userData.siteTier as SiteTier | undefined;
    if (!hitTier) return null;

    // Filtra impactos pertencentes à estação mais próxima atingida pelo raio
    const tierHits = validHits.filter((h) => h.object.userData.siteTier === hitTier);
    const shelterOpen = this.callbacks.isShelterOpen(hitTier);
    const externalTeltronic = getActiveSiteConfig(hitTier).externalTeltronic;
    const isInternalId = (eqId: EquipmentId | undefined): boolean =>
      eqId === '02' || (!externalTeltronic && eqId === '03');

    if (hitTier === 'BT') {
      if (shelterOpen) {
        const rackHit = tierHits.find((h) => h.object.userData.equipmentId === '02');
        if (rackHit) {
          return { tier: hitTier, id: '02' };
        }
      }

      // Na BT (02, 03 e 04 na plataforma elevada da torre), prioriza qualquer equipamento antes da torre (06)
      const priorityEquipHit = tierHits.find((h) => {
        const eqId = h.object.userData.equipmentId as EquipmentId | undefined;
        return eqId === '01' || eqId === '05' || eqId === '03' || eqId === '04' || eqId === '02';
      });
      if (priorityEquipHit) {
        const eqId = priorityEquipHit.object.userData.equipmentId as EquipmentId;
        return {
          tier: hitTier,
          id: !shelterOpen && eqId === '02' ? '04' : eqId,
        };
      }
    } else {
      if (shelterOpen) {
        // Prioridade limpa com o Gabinete 41U aberto:
        // 1) Caixa de Baterias (07) se for o alvo mais próximo
        if (tierHits[0]?.object.userData.equipmentId === '07') {
          return { tier: hitTier, id: '07' };
        }
        // 2) BSR TETRA (03) tem prioridade sobre o bastidor do Rack (02) atrás dele
        const bsrHit = tierHits.find((h) => h.object.userData.equipmentId === '03');
        if (bsrHit && !externalTeltronic) {
          return { tier: hitTier, id: '03' };
        }
        // 3) Rack 19" (02) ou demais internos
        const internalHit = tierHits.find((h) =>
          isInternalId(h.object.userData.equipmentId as EquipmentId | undefined)
        );
        if (internalHit) {
          return {
            tier: hitTier,
            id: internalHit.object.userData.equipmentId as EquipmentId,
          };
        }
      }

      const mountedAntennaHit = tierHits.find((h) => {
        const eqId = h.object.userData.equipmentId as EquipmentId | undefined;
        return eqId === '01' || eqId === '05';
      });
      if (mountedAntennaHit) {
        const firstId = tierHits[0].object.userData.equipmentId as EquipmentId | undefined;
        if (!firstId || firstId === '06' || firstId === '01' || firstId === '05') {
          return {
            tier: hitTier,
            id: mountedAntennaHit.object.userData.equipmentId as EquipmentId,
          };
        }
      }
    }

    for (const hit of tierHits) {
      const eqId = hit.object.userData.equipmentId as EquipmentId | undefined;
      if (!eqId) continue;
      if (!shelterOpen && isInternalId(eqId)) {
        return { tier: hitTier, id: '04' };
      }
      return { tier: hitTier, id: eqId };
    }

    return null;
  }

  private raycastVtr(): string | undefined {
    this.vtrHits.length = 0;
    this.raycaster.intersectObjects(this.vtrMeshes, false, this.vtrHits);
    return this.vtrHits[0]?.object.userData.vtrId as string | undefined;
  }

  private applyGroupHighlight(key: EquipmentKey, mode: 'none' | 'hover' | 'selected'): void {
    const entries = this.highlightGroups.get(key);
    if (!entries) return;

    const targetColor = mode === 'selected' ? SELECT_TINT : HOVER_TINT;
    const boost = mode === 'selected' ? 0.22 : mode === 'hover' ? 0.16 : 0;

    for (const entry of entries) {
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
    this.highlightGroups.forEach((_, key) => {
      if (key === this.selectedKey) {
        this.applyGroupHighlight(key, 'selected');
      } else if (key === this.hoveredKey) {
        this.applyGroupHighlight(key, 'hover');
      } else {
        this.applyGroupHighlight(key, 'none');
      }
    });
  }

  public setEnabled(nextEnabled: boolean): void {
    this.enabled = nextEnabled;
    if (!nextEnabled) {
      this.hoveredKey = null;
      this.activePointers.clear();
      this.downPos = null;
      this.callbacks.onHoverChange?.(null, null, 0, 0);
      this.domElement.style.cursor = 'default';
    } else {
      this.domElement.style.cursor = 'grab';
    }
  }

  public setSelected(id: EquipmentId | null, tier?: SiteTier): void {
    this.cancelDiscoveryWave();
    this.selectedKey = id && tier ? makeKey(tier, id) : null;
    this.refreshHighlights();
  }

  public playDiscoveryWave(ids: EquipmentId[], tier: SiteTier, delaySeconds = 0.65): void {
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
      const entries = this.highlightGroups.get(makeKey(tier, id));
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
      this.callbacks.onHoverChange?.(null, null, e.clientX, e.clientY);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.enabled) return;
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (e.pointerType !== 'mouse' || this.activePointers.size > 0) return;

    const hit = this.raycastEquipment(e.clientX, e.clientY);
    const hitKey = hit ? makeKey(hit.tier, hit.id) : null;
    if (hitKey !== this.hoveredKey) {
      if (hitKey) this.cancelDiscoveryWave();
      this.hoveredKey = hitKey;
      this.refreshHighlights();
    }
    this.domElement.style.cursor = hitKey || this.raycastVtr() ? 'pointer' : 'grab';
    this.callbacks.onHoverChange?.(hit?.id ?? null, hit?.tier ?? null, e.clientX, e.clientY);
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

    if (e.pointerType === 'mouse') {
      const hoverAfter = this.raycastEquipment(e.clientX, e.clientY);
      this.hoveredKey = hoverAfter ? makeKey(hoverAfter.tier, hoverAfter.id) : null;
      this.domElement.style.cursor = this.hoveredKey || this.raycastVtr() ? 'pointer' : 'grab';
      this.refreshHighlights();
    }

    if (dist > moveThreshold || elapsed > 520) return;

    const clicked = this.raycastEquipment(e.clientX, e.clientY);
    if (clicked) {
      this.callbacks.onHoverChange?.(null, null, e.clientX, e.clientY);
      this.triggerTapRipple(e.clientX, e.clientY);
      this.callbacks.onSelect(clicked.id, clicked.tier);
      return;
    }
    const vtr = this.raycastVtr();
    if (vtr) {
      this.triggerTapRipple(e.clientX, e.clientY);
      this.callbacks.onSelectVtr(vtr);
      return;
    }
    if (
      this.selectedKey !== null ||
      this.callbacks.isShelterOpen('BT') ||
      this.callbacks.isShelterOpen('MT') ||
      this.callbacks.isShelterOpen('AT')
    ) {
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
    if (this.hoveredKey !== null) {
      this.hoveredKey = null;
      this.refreshHighlights();
    }
    this.callbacks.onHoverChange?.(null, null, 0, 0);
    this.domElement.style.cursor = 'grab';
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    if (e.key === 'Escape' && this.callbacks.onStopFollowing()) return;
    if (
      e.key === 'Escape' &&
      (this.selectedKey !== null ||
        this.callbacks.isShelterOpen('BT') ||
        this.callbacks.isShelterOpen('MT') ||
        this.callbacks.isShelterOpen('AT'))
    ) {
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
