import * as THREE from 'three';
import { EquipmentId, EquipmentSpec } from '../data/sbsEquipment';

export interface EquipmentSnapshot {
  key: 'front' | 'side' | 'detail';
  label: string;
  caption: string;
  dataUrl: string;
}

const SNAP_W = 640;
const SNAP_H = 440;

/**
 * Renderizador de estúdio offscreen sob demanda (usa o mesmo WebGLRenderer principal,
 * zero custo em idle e cache em memória por equipamento):
 * gera vistas técnicas limpas (Frente, Lateral e Perspectiva/Detalhe) diretamente do modelo 3D real.
 */
export class EquipmentSnapshotter {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly equipmentGroups: Map<EquipmentId, THREE.Group>;
  private readonly envTexture: THREE.Texture | null;
  private readonly cache = new Map<EquipmentId, EquipmentSnapshot[]>();
  private readonly pendingGates = new Map<EquipmentId, Promise<unknown>>();
  private disposed = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    equipmentGroups: Map<EquipmentId, THREE.Group>,
    envTexture: THREE.Texture | null,
    assetReadyByEquipment?: Partial<Record<EquipmentId, Promise<unknown>>>
  ) {
    this.renderer = renderer;
    this.equipmentGroups = equipmentGroups;
    this.envTexture = envTexture;

    if (assetReadyByEquipment) {
      for (const [key, promise] of Object.entries(assetReadyByEquipment)) {
        if (!promise) continue;
        const id = key as EquipmentId;
        this.pendingGates.set(id, promise);
        promise.finally(() => {
          this.pendingGates.delete(id);
          if (!this.disposed) {
            this.invalidate(id);
          }
        });
      }
    }
  }

  public invalidate(id?: EquipmentId): void {
    if (id !== undefined) {
      this.cache.delete(id);
    } else {
      this.cache.clear();
    }
  }

  public async getSnapshotsAsync(spec: EquipmentSpec): Promise<EquipmentSnapshot[]> {
    const gate = this.pendingGates.get(spec.id);
    if (gate) {
      await gate;
    }
    if (this.disposed) return [];
    return this.getSnapshots(spec);
  }

  public getSnapshots(spec: EquipmentSpec): EquipmentSnapshot[] {
    const existing = this.cache.get(spec.id);
    if (existing) return existing;

    const sourceGroup = this.equipmentGroups.get(spec.id);
    if (!sourceGroup) return [];

    const studioScene = new THREE.Scene();
    if (this.envTexture) {
      studioScene.environment = this.envTexture;
      studioScene.environmentIntensity = 0.85;
    }

    // Iluminação de estúdio técnico neutro em 3 pontos
    const hemi = new THREE.HemisphereLight(0xf2f4f7, 0x22252a, 0.98);
    studioScene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff9f0, 2.35);
    studioScene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe5eaf2, 0.9);
    studioScene.add(rimLight);

    // Clonar modelo preservando o estado original da cena viva
    const clone = sourceGroup.clone(true);
    const clonedMats: THREE.Material[] = [];

    const toRemove: THREE.Object3D[] = [];
    clone.traverse((obj) => {
      if (obj.userData.isHitProxy || (obj as THREE.Light).isLight) {
        toRemove.push(obj);
        return;
      }

      // Restaurar peças animadas (ex: cutaway aberto do Abrigo 04) apenas no clone de foto
      if (Array.isArray(obj.userData.snapshotResetPos)) {
        const [rx, ry, rz] = obj.userData.snapshotResetPos as [number, number, number];
        obj.position.set(rx, ry, rz);
      }
      if (typeof obj.userData.snapshotResetRotY === 'number') {
        obj.rotation.y = obj.userData.snapshotResetRotY;
      }
      obj.visible = true;

      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;

      const sanitizeMat = (m: THREE.Material): THREE.Material => {
        if (m instanceof THREE.MeshStandardMaterial) {
          const copy = m.clone();
          // Remover realce temporário de hover/seleção e opacidade do cutaway
          if (copy.emissiveIntensity < 1.0) {
            copy.emissive.setRGB(0, 0, 0);
            copy.emissiveIntensity = 0;
          }
          if (copy.transparent && copy.opacity < 0.95) {
            copy.opacity = 1.0;
            copy.transparent = false;
          }
          clonedMats.push(copy);
          return copy;
        }
        return m;
      };

      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(sanitizeMat);
      } else if (mesh.material) {
        mesh.material = sanitizeMat(mesh.material);
      }
    });

    toRemove.forEach((o) => o.parent?.remove(o));

    // Centralizar o modelo na origem do estúdio
    clone.position.set(0, 0, 0);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    clone.position.sub(center);
    studioScene.add(clone);

    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const radius = Math.max(0.45, sphere.radius);

    const studioCam = new THREE.PerspectiveCamera(34, SNAP_W / SNAP_H, 0.05, radius * 25);
    const renderTarget = new THREE.WebGLRenderTarget(SNAP_W, SNAP_H, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      samples: 4,
    });

    const pixelBuffer = new Uint8Array(SNAP_W * SNAP_H * 4);
    const renderCanvas = document.createElement('canvas');
    renderCanvas.width = SNAP_W;
    renderCanvas.height = SNAP_H;
    const renderCtx = renderCanvas.getContext('2d')!;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = SNAP_W;
    outCanvas.height = SNAP_H;
    const outCtx = outCanvas.getContext('2d')!;

    const prevTarget = this.renderer.getRenderTarget();
    const prevClearColor = new THREE.Color();
    this.renderer.getClearColor(prevClearColor);
    const prevClearAlpha = this.renderer.getClearAlpha();
    const prevAutoClear = this.renderer.autoClear;

    this.renderer.setRenderTarget(renderTarget);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = true;

    const results: EquipmentSnapshot[] = [];
    const fovRad = THREE.MathUtils.degToRad(studioCam.fov);
    const baseDist = radius / Math.sin(fovRad * 0.5);

    for (const angle of spec.snapshotAngles) {
      const dir = new THREE.Vector3(...angle.direction).normalize();
      const aspectBoost = size.y > size.x * 2.2 ? 1.12 : 0.94;
      const dist = baseDist * (angle.distanceFactor ?? 2.3) * 0.54 * aspectBoost;

      studioCam.position.copy(dir).multiplyScalar(dist);
      studioCam.lookAt(0, 0, 0);
      studioCam.updateMatrixWorld();

      // Posicionar luz chave relativa à câmera para leitura limpa em todas as vistas
      const camRight = new THREE.Vector3().crossVectors(
        new THREE.Vector3(0, 1, 0),
        dir
      ).normalize();
      keyLight.position
        .copy(dir)
        .multiplyScalar(dist * 1.4)
        .addScaledVector(camRight, dist * 0.85)
        .add(new THREE.Vector3(0, dist * 0.9, 0));
      rimLight.position
        .copy(dir)
        .multiplyScalar(-dist * 1.2)
        .addScaledVector(camRight, -dist * 0.7)
        .add(new THREE.Vector3(0, dist * 0.7, 0));

      this.renderer.clear();
      this.renderer.render(studioScene, studioCam);
      this.renderer.readRenderTargetPixels(renderTarget, 0, 0, SNAP_W, SNAP_H, pixelBuffer);

      // Inverter eixo Y (WebGL -> Canvas 2D)
      const imgData = renderCtx.createImageData(SNAP_W, SNAP_H);
      for (let y = 0; y < SNAP_H; y++) {
        const srcRow = (SNAP_H - 1 - y) * SNAP_W * 4;
        const dstRow = y * SNAP_W * 4;
        imgData.data.set(pixelBuffer.subarray(srcRow, srcRow + SNAP_W * 4), dstRow);
      }
      renderCtx.putImageData(imgData, 0, 0);

      // Compor fundo técnico blueprint elegante atrás do render 3D transparente
      const bgGrad = outCtx.createRadialGradient(
        SNAP_W * 0.5,
        SNAP_H * 0.45,
        24,
        SNAP_W * 0.5,
        SNAP_H * 0.5,
        SNAP_W * 0.68
      );
      bgGrad.addColorStop(0, '#1f2328');
      bgGrad.addColorStop(0.65, '#14171b');
      bgGrad.addColorStop(1, '#0d0f12');
      outCtx.fillStyle = bgGrad;
      outCtx.fillRect(0, 0, SNAP_W, SNAP_H);

      // Grade arquitetônica neutra de estúdio
      outCtx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
      outCtx.lineWidth = 1;
      for (let gx = 40; gx < SNAP_W; gx += 40) {
        outCtx.beginPath();
        outCtx.moveTo(gx, 0);
        outCtx.lineTo(gx, SNAP_H);
        outCtx.stroke();
      }
      for (let gy = 40; gy < SNAP_H; gy += 40) {
        outCtx.beginPath();
        outCtx.moveTo(0, gy);
        outCtx.lineTo(SNAP_W, gy);
        outCtx.stroke();
      }

      // Eixo central neutro bem discreto
      outCtx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      outCtx.setLineDash([4, 6]);
      outCtx.beginPath();
      outCtx.moveTo(SNAP_W * 0.5, 18);
      outCtx.lineTo(SNAP_W * 0.5, SNAP_H - 18);
      outCtx.moveTo(18, SNAP_H * 0.5);
      outCtx.lineTo(SNAP_W - 18, SNAP_H * 0.5);
      outCtx.stroke();
      outCtx.setLineDash([]);

      // Desenhar o render 3D do equipamento por cima do fundo técnico
      outCtx.drawImage(renderCanvas, 0, 0);

      // Placa de canto discreta com o nome da vista (estética industrial neutra)
      outCtx.fillStyle = 'rgba(15, 17, 20, 0.84)';
      outCtx.fillRect(14, 14, 152, 26);
      outCtx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      outCtx.strokeRect(14, 14, 152, 26);
      outCtx.fillStyle = '#f2f1ec';
      outCtx.fillRect(14, 14, 3, 26);
      outCtx.fillStyle = '#f2f1ec';
      outCtx.font = '600 10.5px "IBM Plex Mono", monospace';
      outCtx.fillText(angle.label.toUpperCase(), 25, 31);

      results.push({
        key: angle.key,
        label: angle.label,
        caption: angle.caption,
        dataUrl: outCanvas.toDataURL('image/png'),
      });
    }

    // Restaurar estado exato do WebGLRenderer principal e liberar recursos temporários
    this.renderer.setRenderTarget(prevTarget);
    this.renderer.setClearColor(prevClearColor, prevClearAlpha);
    this.renderer.autoClear = prevAutoClear;

    renderTarget.dispose();
    clonedMats.forEach((m) => m.dispose());

    if (!this.pendingGates.has(spec.id)) {
      this.cache.set(spec.id, results);
    }
    return results;
  }

  public dispose(): void {
    this.disposed = true;
    this.pendingGates.clear();
    this.cache.clear();
  }
}
