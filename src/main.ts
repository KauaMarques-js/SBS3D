import * as THREE from 'three';
import gsap from 'gsap';
import './styles.css';
import { initGSAP } from './core/gsapSetup';
import { CameraController } from './core/CameraController';
import { EquipmentSnapshotter } from './core/EquipmentSnapshotter';
import { InteractionManager } from './core/InteractionManager';
import { SceneManager } from './core/SceneManager';
import { EquipmentId, EquipmentSpec, getEquipmentById } from './data/sbsEquipment';
import { buildTerrainAndYard } from './environment/TerrainAndYard';
import { buildVegetation } from './environment/Vegetation';
import { createPBRLibrary } from './materials/pbrLibrary';
import { buildSBSStation } from './models';
import { ACTIVE_SITE_TIER, getActiveSiteConfig } from './presets/siteConfig';
import { EquipmentDetailView } from './ui/EquipmentDetailView';
import { EquipmentModal } from './ui/EquipmentModal';
import { InteractionHint } from './ui/InteractionHint';
import { StartMenu } from './ui/StartMenu';

function bootstrap(): void {
  initGSAP();

  const container = document.getElementById('canvas-root');
  if (!container) throw new Error('Container #canvas-root não encontrado');

  let isStarted = false;
  let startTransitionTl: gsap.core.Timeline | null = null;
  let interaction: InteractionManager | null = null;

  const interactionHint = new InteractionHint();
  const bootCurtain = document.getElementById('boot-curtain');
  const topMenuBtn = document.getElementById('top-menu-btn') as HTMLButtonElement | null;
  let topMenuTween: gsap.core.Tween | null = null;

  if (topMenuBtn) {
    gsap.set(topMenuBtn, { autoAlpha: 0, y: -10 });
    topMenuBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    topMenuBtn.addEventListener('pointerup', (e) => e.stopPropagation());
  }

  const setTopMenuVisible = (visible: boolean): void => {
    if (!topMenuBtn) return;
    topMenuTween?.kill();
    topMenuBtn.classList.toggle('is-visible', visible);
    topMenuBtn.setAttribute('aria-hidden', String(!visible));
    topMenuBtn.disabled = !visible;
    const dur = camCtrl.isReducedMotion() ? 0.01 : visible ? 0.32 : 0.2;
    topMenuTween = gsap.to(topMenuBtn, {
      autoAlpha: visible ? 1 : 0,
      y: visible ? 0 : -10,
      duration: dur,
      ease: visible ? 'power3.out' : 'power2.in',
    });
  };

  let startMenu: StartMenu | null = null;

  const onFirstFrame = () => {
    startMenu?.playIntro();
    if (!bootCurtain) return;
    gsap.to(bootCurtain, {
      autoAlpha: 0,
      duration: 0.48,
      ease: 'power2.out',
      onComplete: () => bootCurtain.remove(),
    });
  };

  // 1. Motor 3D, iluminação física, domo de céu e PMREM
  const sceneManager = new SceneManager(container, onFirstFrame);
  const pbr = createPBRLibrary(sceneManager.renderer.capabilities.getMaxAnisotropy());

  // 2. Ambiente em campo aberto (conforme variante ativa BT / MT / AT)
  const siteConfig = getActiveSiteConfig(ACTIVE_SITE_TIER);
  const env = buildTerrainAndYard(pbr, ACTIVE_SITE_TIER);
  sceneManager.scene.add(env.group);

  const vegetation = buildVegetation();
  sceneManager.scene.add(vegetation.group);

  // 3. Montagem integrada dos 6 equipamentos da SBS
  const station = buildSBSStation(pbr, env.remoteDishTarget, ACTIVE_SITE_TIER);
  sceneManager.scene.add(station.root);

  const snapshotter = new EquipmentSnapshotter(
    sceneManager.renderer,
    station.equipmentGroups,
    sceneManager.scene.environment,
    { '03': pbr.teltronicLogoReady }
  );

  const allIndicators = [
    ...station.indicators,
    {
      mesh: env.remoteBeacon,
      speed: 2.0,
      phase: 1.4,
      minIntensity: 0.35,
      maxIntensity: 3.0,
    },
  ];

  // 4. Câmera inicia em Modo Menu (pose aberta, idle suave, OrbitControls travado)
  const camCtrl = new CameraController(
    sceneManager.camera,
    sceneManager.renderer.domElement
  );

  let selectedId: EquipmentId | null = null;
  let shelterInteriorDiscovered = false;
  let detailRequestSeq = 0;

  const detailView = new EquipmentDetailView({
    onClose: () => {
      detailRequestSeq++;
      if (isStarted) {
        camCtrl.controls.enabled = true;
        setTopMenuVisible(true);
      }
    },
    onSelectConnected: async (connectedId) => {
      selectEquipment(connectedId);
      const nextSpec = getEquipmentById(connectedId);
      const reqId = ++detailRequestSeq;
      const snaps = await snapshotter.getSnapshotsAsync(nextSpec);
      if (reqId !== detailRequestSeq || !isStarted) return;
      detailView.show(nextSpec, snaps);
    },
  });

  const openLearnMore = async (spec: EquipmentSpec) => {
    const reqId = ++detailRequestSeq;
    const snaps = await snapshotter.getSnapshotsAsync(spec);
    if (reqId !== detailRequestSeq || !isStarted) return;
    interactionHint.hideHoverTooltip();
    setTopMenuVisible(false);
    camCtrl.controls.enabled = false;
    detailView.show(spec, snaps);
  };

  const dismissSelection = () => {
    if (!isStarted || detailView.isOpen()) return;
    selectedId = null;
    interaction?.setSelected(null);
    interactionHint.hideHoverTooltip();
    interactionHint.hideInteriorHintIfActive();
    modal.hide();
    if (station.shelter.isOpen()) {
      station.shelter.setOpen(false);
    }
    camCtrl.resetToOverview();
  };

  const selectEquipment = (id: EquipmentId) => {
    if (!isStarted) return;
    const spec = getEquipmentById(id);
    selectedId = id;

    interactionHint.hideHoverTooltip();
    interactionHint.markFirstInteraction();

    if (id === '02' || (!siteConfig.externalTeltronic && id === '03')) {
      interactionHint.markInteriorInteraction();
    }

    interaction?.setSelected(id);

    if (spec.opensShelter) {
      const wasClosed = !station.shelter.isOpen();
      station.shelter.setOpen(true);

      if (id === '04' && wasClosed && !shelterInteriorDiscovered) {
        shelterInteriorDiscovered = true;
        const hintMsg = siteConfig.externalTeltronic
          ? 'Toque no Rack interno para inspecionar'
          : 'Toque no Rack ou no Rádio interno para inspecionar';
        interactionHint.showInteriorHintOnce(0.5, hintMsg);
        interaction?.playDiscoveryWave(
          siteConfig.externalTeltronic ? ['02'] : ['02', '03'],
          0.56
        );
      }
    } else {
      interactionHint.hideInteriorHintIfActive();
      if (station.shelter.isOpen()) {
        station.shelter.setOpen(false);
      }
    }

    camCtrl.focusOn(spec.camera);
    modal.show(spec);
  };

  const modal = new EquipmentModal(dismissSelection, openLearnMore);

  interaction = new InteractionManager(
    sceneManager.camera,
    sceneManager.renderer.domElement,
    station.equipmentGroups,
    {
      onSelect: selectEquipment,
      onDismiss: dismissSelection,
      isShelterOpen: () => station.shelter.isOpen(),
      onHoverChange: (hoveredId, clientX, clientY) => {
        if (!isStarted || detailView.isOpen()) return;
        if (hoveredId && hoveredId !== selectedId) {
          const spec = getEquipmentById(hoveredId);
          interactionHint.updateHoverTooltip(spec.shortName, clientX, clientY);
        } else {
          interactionHint.hideHoverTooltip();
        }
      },
    }
  );
  interaction.setEnabled(false);

  // 5. Menu Inicial + Timeline GSAP de Transição Cinematográfica (Entrada e Retorno)
  const beginExperience = () => {
    if (isStarted || startTransitionTl) return;

    const menuExitTl = startMenu!.createExitTimeline();
    const cameraZoomTl = camCtrl.createStartZoomTimeline();

    startTransitionTl = gsap.timeline({
      onComplete: () => {
        startTransitionTl = null;
        isStarted = true;
        interaction?.setEnabled(true);
        setTopMenuVisible(true);
        interactionHint.showInitialHint(0.2);
        interaction?.playDiscoveryWave(
          siteConfig.externalTeltronic
            ? ['04', '03', '06', '05', '01']
            : ['04', '06', '05', '01'],
          0.25
        );
      },
    });

    startTransitionTl
      .add(menuExitTl, 0)
      .add(cameraZoomTl, camCtrl.isReducedMotion() ? 0 : '-=0.2');
  };

  const returnToMenu = () => {
    if (!isStarted || startTransitionTl) return;

    detailRequestSeq++;
    isStarted = false;
    setTopMenuVisible(false);
    interaction?.setEnabled(false);
    interactionHint.hideAll();

    if (detailView.isOpen()) {
      detailView.close();
    }

    selectedId = null;
    interaction?.setSelected(null);
    modal.hide();

    if (station.shelter.isOpen()) {
      station.shelter.setOpen(false);
    }

    const cameraBackTl = camCtrl.createReturnToMenuTimeline();
    const menuEnterTl = startMenu!.createEnterTimeline();

    startTransitionTl = gsap.timeline({
      onComplete: () => {
        startTransitionTl = null;
      },
    });

    startTransitionTl
      .add(cameraBackTl, 0)
      .add(menuEnterTl, camCtrl.isReducedMotion() ? 0 : 0.42);
  };

  topMenuBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    returnToMenu();
  });

  startMenu = new StartMenu(beginExperience);

  // 6. Loop de animação leve
  sceneManager.addFrameCallback((elapsed) => {
    camCtrl.update(elapsed);
    vegetation.update(elapsed);

    for (const ind of allIndicators) {
      const mat = ind.mesh.material as THREE.MeshStandardMaterial;
      const wave = 0.5 + 0.5 * Math.sin(elapsed * ind.speed + ind.phase);
      mat.emissiveIntensity = ind.minIntensity + wave * (ind.maxIntensity - ind.minIntensity);
    }
  });

  sceneManager.start();

  window.addEventListener('beforeunload', () => {
    topMenuTween?.kill();
    startTransitionTl?.kill();
    startMenu?.dispose();
    detailView.dispose();
    snapshotter.dispose();
    interaction?.dispose();
    interactionHint.dispose();
    modal.dispose();
    camCtrl.dispose();
    station.dispose();
    vegetation.dispose();
    pbr.dispose();
    sceneManager.dispose();
  });

  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__SBS_STATE__ = {
      isStarted: () => isStarted,
      beginExperience,
      returnToMenu,
      getSelectedId: () => selectedId,
      isShelterOpen: () => station.shelter.isOpen(),
      selectEquipment,
      openLearnMore: (id: EquipmentId) => openLearnMore(getEquipmentById(id)),
      dismissSelection,
    };
  }
}

bootstrap();
