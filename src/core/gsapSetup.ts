import gsap from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { Observer } from 'gsap/Observer';

let initialized = false;

export const SBS_EASES = {
  camera: 'sbsCamera',
  door: 'sbsDoor',
  panel: 'sbsPanel',
  micro: 'sbsMicro',
} as const;

/**
 * Registra plugins oficiais do GSAP uma única vez na inicialização
 * (seguindo boas práticas de gsap-plugins, gsap-core e gsap-performance).
 */
export function initGSAP(): void {
  if (initialized) return;
  initialized = true;

  gsap.registerPlugin(CustomEase, Observer);

  // Curvas cinematográficas sob medida para câmera 3D, porta física e UI espacial
  CustomEase.create(SBS_EASES.camera, '0.22, 1, 0.36, 1');
  CustomEase.create(SBS_EASES.door, '0.32, 1.08, 0.44, 1');
  CustomEase.create(SBS_EASES.panel, '0.16, 1, 0.3, 1');
  CustomEase.create(SBS_EASES.micro, '0.25, 0.9, 0.35, 1');

  gsap.defaults({
    duration: 0.5,
    ease: SBS_EASES.micro,
    overwrite: 'auto',
  });
}
