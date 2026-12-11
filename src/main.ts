import * as THREE from 'three';
import gsap from 'gsap';
import './styles.css';
import { initGSAP } from './core/gsapSetup';
import { CameraController } from './core/CameraController';
import { EquipmentSnapshotter } from './core/EquipmentSnapshotter';
import { InteractionManager } from './core/InteractionManager';
import { SceneManager } from './core/SceneManager';
import {
  EquipmentId,
  EquipmentSpec,
  getEquipmentById,
  getHeroCameraPose,
  getMenuCameraPose,
} from './data/sbsEquipment';
import {
  SecurityFacilityBuildResult,
  buildSecurityFacility,
} from './environment/facilities/SecurityFacilityFactory';
import {
  RuralHighwayBuildResult,
  buildRuralHighway,
} from './environment/RuralHighway';
import {
  buildCityConnectorInfill,
  getValleyElevation,
  VALLEY_CENTER_Z,
  VALLEY_SEGMENTS,
  VALLEY_SIZE,
} from './environment/CityConnectorInfill';
import { buildTerrainAndYard } from './environment/TerrainAndYard';
import { buildUrbanDenseAT } from './environment/UrbanDenseAT';
import { UrbanEnvironmentResult, buildUrbanSuburbMT } from './environment/UrbanSuburbMT';
import {
  ExclusionZone,
  ExtraGrassZone,
  ExtraTreeSpot,
  buildVegetation,
} from './environment/Vegetation';
import { PBRLibrary, createPBRLibrary } from './materials/pbrLibrary';
import { SBSAssembly, buildSBSStation } from './models';
import { TOWER_LINK_MOUNT_Y } from './models/TorreTransmissao';
import {
  ACTIVE_ENVIRONMENT,
  ACTIVE_SITE_TIER,
  DEFAULT_FORCE_BY_TIER,
  RadioModeFilter,
  SECURITY_FORCE_META,
  SiteSceneConfig,
  SiteTier,
  TIER_WORLD_OFFSETS,
  getActiveSiteConfig,
  getCurrentEnvironment,
  getCurrentSiteTier,
  getSceneConfig,
  hasComandoRegional,
  hasRuralHighway,
  setSceneConfig,
} from './presets/siteConfig';
import { RFTowerNode, buildRFSignalSystem } from './systems/RFSignalSystem';
import { TrafficSystem, buildTrafficSystem } from './systems/TrafficSystem';
import { VtrAgent } from './systems/VtrFleet';
import { EquipmentDetailView } from './ui/EquipmentDetailView';
import { EquipmentModal } from './ui/EquipmentModal';
import { InteractionHint } from './ui/InteractionHint';
import { RadioModeHud } from './ui/RadioModeHud';
import { StartMenu } from './ui/StartMenu';

interface SharedPbrRegistry {
  materials: Set<THREE.Material>;
  textures: Set<THREE.Texture>;
}

function collectSharedPbr(pbr: PBRLibrary): SharedPbrRegistry {
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const texKeys = [
    'map',
    'bumpMap',
    'normalMap',
    'roughnessMap',
    'metalnessMap',
    'alphaMap',
    'emissiveMap',
  ] as const;

  for (const val of Object.values(pbr)) {
    if (val instanceof THREE.Material) {
      materials.add(val);
      const record = val as unknown as Record<string, unknown>;
      for (const k of texKeys) {
        const tex = record[k];
        if (tex instanceof THREE.Texture) {
          textures.add(tex);
        }
      }
    }
  }
  return { materials, textures };
}

function disposeSubtree(root: THREE.Object3D, shared: SharedPbrRegistry): void {
  const texKeys = [
    'map',
    'bumpMap',
    'normalMap',
    'roughnessMap',
    'metalnessMap',
    'alphaMap',
    'emissiveMap',
  ] as const;
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat && !shared.materials.has(mat) && !disposedMats.has(mat)) {
          disposedMats.add(mat);
          const record = mat as unknown as Record<string, unknown>;
          for (const k of texKeys) {
            const tex = record[k];
            if (tex instanceof THREE.Texture && !shared.textures.has(tex)) {
              tex.dispose();
            }
          }
          mat.dispose();
        }
      }
    }
  });
}

type VegetationBuildResult = ReturnType<typeof buildVegetation>;
type BlinkingIndicator = SBSAssembly['indicators'][number];

interface WorldVertexNode {
  tier: SiteTier;
  rootGroup: THREE.Group;
  offset: readonly [number, number, number];
  station: SBSAssembly;
  btEnvGroup: THREE.Group | null;
  urbanEnv: UrbanEnvironmentResult | null;
  ruralHighway: RuralHighwayBuildResult | null;
  facility: SecurityFacilityBuildResult | null;
  vegetation: VegetationBuildResult | null;
  traffic: TrafficSystem;
}

export interface SBSViewerAPI {
  setSceneConfig(next: Partial<SiteSceneConfig>): SiteSceneConfig;
  getSceneConfig(): Readonly<SiteSceneConfig>;
  getRenderInfo(): {
    calls: number;
    fps: number;
    triangles: number;
    geometries: number;
    textures: number;
    paused: boolean;
  };
  dispose(): void;
}

declare global {
  interface Window {
    SBSViewer?: SBSViewerAPI;
  }
}

function bootstrap(): void {
  initGSAP();

  const container = document.getElementById('canvas-root');
  if (!container) throw new Error('Container #canvas-root não encontrado');

  let isStarted = false;
  let startTransitionTl: gsap.core.Timeline | null = null;
  const listeners = new AbortController();
  const listenerOptions = { signal: listeners.signal };

  const interactionHint = new InteractionHint();
  const bootCurtain = document.getElementById('boot-curtain');
  const topControlsBar = document.getElementById('top-controls-bar');
  const topMenuBtn = document.getElementById('top-menu-btn') as HTMLButtonElement | null;
  const topTierSwitcher = document.getElementById('top-tier-switcher');
  const topTierModeBtn = document.getElementById('top-tier-mode-btn') as HTMLButtonElement | null;
  const topTierModeLabel = document.getElementById('top-tier-mode-label');
  const tierPanelDrawer = document.getElementById('tier-panel-drawer');
  const tierDrawerCollapseBtn = document.getElementById(
    'tier-drawer-collapse-btn'
  ) as HTMLButtonElement | null;
  const topForceLabel = document.getElementById('top-force-label');
  const topTierPills = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#top-tier-switcher .top-tier-pill')
  );
  const tierDrawerCards = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#tier-panel-drawer .tier-drawer-card')
  );
  let topBarTween: gsap.core.Tween | null = null;
  let drawerTween: gsap.core.Tween | null = null;
  let isTopBarShown = false;

  const savedTierMode = (() => {
    try {
      return window.localStorage.getItem('sbs3d_tier_panel_mode');
    } catch {
      return null;
    }
  })();
  let isTierPanelExpanded =
    savedTierMode === 'compact'
      ? false
      : savedTierMode === 'expanded'
        ? true
        : window.innerWidth >= 768;

  if (topControlsBar) {
    gsap.set(topControlsBar, { autoAlpha: 0, y: -10 });
    topControlsBar.addEventListener('pointerdown', (e) => e.stopPropagation(), listenerOptions);
    topControlsBar.addEventListener('pointerup', (e) => e.stopPropagation(), listenerOptions);
  }
  if (tierPanelDrawer) {
    gsap.set(tierPanelDrawer, { autoAlpha: 0, y: -10 });
    tierPanelDrawer.addEventListener('pointerdown', (e) => e.stopPropagation(), listenerOptions);
    tierPanelDrawer.addEventListener('pointerup', (e) => e.stopPropagation(), listenerOptions);
  }

  const syncTopControls = (cfg: SiteSceneConfig): void => {
    topTierPills.forEach((btn) => {
      const active = btn.dataset.tier === cfg.tier;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
    });
    tierDrawerCards.forEach((card) => {
      const active = card.dataset.tier === cfg.tier;
      card.classList.toggle('is-active', active);
      card.setAttribute('aria-checked', String(active));
      const statusEl = card.querySelector('.tier-drawer-status');
      if (statusEl) {
        statusEl.textContent = active ? 'Em exibição' : 'Disponível';
      }
    });
    if (topForceLabel) {
      topForceLabel.textContent = SECURITY_FORCE_META[cfg.force].shortBadge;
    }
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

  // 1. Motor 3D, iluminação física, domo de céu, PMREM e pausa automática de GPU em background
  let sceneManager: SceneManager;
  try {
    sceneManager = new SceneManager(container, onFirstFrame);
  } catch (err) {
    listeners.abort();
    console.error('[SBS3D] Falha ao iniciar WebGL:', err);
    const target = bootCurtain ?? container;
    target.innerHTML = `
      <div style="max-width:460px;margin:auto;padding:24px;border-radius:14px;background:rgba(15,23,42,0.92);color:#f8fafc;font-family:system-ui,sans-serif;text-align:left;border:1px solid rgba(148,163,184,0.28);box-shadow:0 20px 50px rgba(0,0,0,0.45);">
        <h2 style="margin:0 0 8px;font-size:18px;">A cena 3D não abriu</h2>
        <p style="margin:0 0 12px;font-size:14px;line-height:1.5;color:#cbd5e1;">
          O navegador não conseguiu exibir a cena em 3D. Verifique se a aceleração gráfica está ligada.
        </p>
        <p style="margin:0;font-size:13px;line-height:1.5;color:#94a3b8;">
          No Brave/Chrome, abra <strong>brave://settings/system</strong>, ative <strong>Usar aceleração gráfica quando disponível</strong> e reinicie o navegador (ou reinicie após suspender o sistema).
        </p>
      </div>
    `;
    return;
  }
  const pbr = createPBRLibrary(sceneManager.renderer.capabilities.getMaxAnisotropy());
  const sharedPbr = collectSharedPbr(pbr);

  // 2. Vale natural emoldurado por colinas suaves (reusa pbr.terrain) para limitar o mapa de forma orgânica sem horizonte vazio infinito
  const chunkBaseGroup = new THREE.Group();
  chunkBaseGroup.name = 'UnifiedTriangleChunkBase';
  const baseHorizonGeo = new THREE.PlaneGeometry(VALLEY_SIZE, VALLEY_SIZE, VALLEY_SEGMENTS, VALLEY_SEGMENTS);
  baseHorizonGeo.rotateX(-Math.PI / 2);
  const bhUv = baseHorizonGeo.attributes.uv;
  const bhScale = VALLEY_SIZE / 380;
  for (let i = 0; i < bhUv.count; i++) {
    bhUv.setXY(i, bhUv.getX(i) * bhScale, bhUv.getY(i) * bhScale);
  }
  const bhPos = baseHorizonGeo.attributes.position;
  const bhCols = new Float32Array(bhPos.count * 3);
  const cGrassA = new THREE.Color(0x5f743d);
  const cGrassB = new THREE.Color(0x737e49);
  const cHillShade = new THREE.Color(0x4b6336);
  const cTmp = new THREE.Color();
  for (let i = 0; i < bhPos.count; i++) {
    const x = bhPos.getX(i);
    const localZ = bhPos.getZ(i);
    const worldZ = localZ + VALLEY_CENTER_Z;
    const hillY = getValleyElevation(x, worldZ);
    bhPos.setY(i, hillY);

    const mixVal = 0.5 + 0.5 * Math.sin(x * 0.015 + 0.4) * Math.cos(worldZ * 0.014 - 0.6);
    cTmp.copy(cGrassA).lerp(cGrassB, mixVal * 0.65);
    if (hillY > 0.5) {
      cTmp.lerp(cHillShade, Math.min(0.56, hillY / 108));
    }
    bhCols[i * 3] = cTmp.r;
    bhCols[i * 3 + 1] = cTmp.g;
    bhCols[i * 3 + 2] = cTmp.b;
  }
  baseHorizonGeo.setAttribute('color', new THREE.BufferAttribute(bhCols, 3));
  baseHorizonGeo.computeVertexNormals();
  const baseHorizon = new THREE.Mesh(baseHorizonGeo, pbr.terrain);
  baseHorizon.position.set(0, -0.06, VALLEY_CENTER_Z);
  baseHorizon.receiveShadow = true;
  baseHorizon.updateMatrix();
  baseHorizon.matrixAutoUpdate = false;
  chunkBaseGroup.add(baseHorizon);

  // 3. Instancia os 3 mundos já existentes SIMULTANEAMENTE no mesmo chunk em triângulo
  //    BT: fundo-centro (0, 0, -240) | MT: frente-esquerda (-220, 0, +160) | AT: frente-direita (+220, 0, +160)
  const envPreset = getCurrentEnvironment();
  const btOff = TIER_WORLD_OFFSETS.BT;
  const mtOff = TIER_WORLD_OFFSETS.MT;
  const atOff = TIER_WORLD_OFFSETS.AT;

  const btWorldVec = new THREE.Vector3(...btOff);
  const mtWorldVec = new THREE.Vector3(...mtOff);
  const atWorldVec = new THREE.Vector3(...atOff);

  const localAim = (from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 =>
    new THREE.Vector3(to.x - from.x, TOWER_LINK_MOUNT_Y, to.z - from.z);

  const vertices = new Map<SiteTier, WorldVertexNode>();
  const allIndicators: BlinkingIndicator[] = [];
  const stationsByTier = new Map<SiteTier, Map<EquipmentId, THREE.Group>>();

  // --- VÉRTICE BT (fundo-centro: Campo Aberto / Rodovia + SISPEN) ---
  setSceneConfig({ tier: 'BT', force: DEFAULT_FORCE_BY_TIER.BT, showRFSignals: true });
  const btGroup = new THREE.Group();
  btGroup.name = 'WorldVertex_BT';
  btGroup.position.set(...btOff);

  const btEnv = buildTerrainAndYard(pbr, 'BT', envPreset, false);
  btGroup.add(btEnv.group);

  const btHighway = hasRuralHighway(envPreset) ? buildRuralHighway(pbr, envPreset, true) : null;
  if (btHighway) btGroup.add(btHighway.group);

  const btFacility = hasComandoRegional(envPreset)
    ? buildSecurityFacility(pbr, { tier: 'BT', force: 'SISPEN' })
    : null;
  if (btFacility) btGroup.add(btFacility.group);

  const btStation = buildSBSStation(pbr, [localAim(btWorldVec, atWorldVec)], 'BT');
  btGroup.add(btStation.root);

  const btTraffic = buildTrafficSystem(pbr, 'BT', 'SISPEN');
  btGroup.add(btTraffic.group);

  sceneManager.scene.add(btGroup);
  stationsByTier.set('BT', btStation.equipmentGroups);
  allIndicators.push(...btStation.indicators);
  vertices.set('BT', {
    tier: 'BT',
    rootGroup: btGroup,
    offset: btOff,
    station: btStation,
    btEnvGroup: btEnv.group,
    urbanEnv: null,
    ruralHighway: btHighway,
    facility: btFacility,
    vegetation: null,
    traffic: btTraffic,
  });

  // --- VÉRTICE MT (frente-esquerda: Bairro Metropolitano + CBMT) ---
  setSceneConfig({ tier: 'MT', force: DEFAULT_FORCE_BY_TIER.MT, showRFSignals: true });
  const mtGroup = new THREE.Group();
  mtGroup.name = 'WorldVertex_MT';
  mtGroup.position.set(...mtOff);

  const mtUrbanEnv = buildUrbanSuburbMT(pbr, false);
  mtGroup.add(mtUrbanEnv.group);

  const mtFacility = buildSecurityFacility(pbr, {
    tier: 'MT',
    force: 'CBMT',
    drivewayZMax: 14.8,
  });
  mtGroup.add(mtFacility.group);

  const mtStation = buildSBSStation(pbr, [localAim(mtWorldVec, atWorldVec)], 'MT');
  mtGroup.add(mtStation.root);

  const mtTraffic = buildTrafficSystem(pbr, 'MT', 'CBMT');
  mtGroup.add(mtTraffic.group);

  sceneManager.scene.add(mtGroup);
  stationsByTier.set('MT', mtStation.equipmentGroups);
  allIndicators.push(...mtStation.indicators);
  vertices.set('MT', {
    tier: 'MT',
    rootGroup: mtGroup,
    offset: mtOff,
    station: mtStation,
    btEnvGroup: null,
    urbanEnv: mtUrbanEnv,
    ruralHighway: null,
    facility: mtFacility,
    vegetation: null,
    traffic: mtTraffic,
  });

  // --- VÉRTICE AT (frente-direita: Centro Metropolitano Denso + CR 2 Pavimentos) ---
  setSceneConfig({ tier: 'AT', force: DEFAULT_FORCE_BY_TIER.AT, showRFSignals: true });
  const atGroup = new THREE.Group();
  atGroup.name = 'WorldVertex_AT';
  atGroup.position.set(...atOff);

  const atUrbanEnv = buildUrbanDenseAT(pbr, false);
  atGroup.add(atUrbanEnv.group);

  const atFacility = buildSecurityFacility(pbr, {
    tier: 'AT',
    force: 'PM_CR',
    drivewayZMax: 14.8,
  });
  atGroup.add(atFacility.group);

  // 2 parabólicas opostas na AT apontando diretamente para BT e MT
  const atStation = buildSBSStation(
    pbr,
    [localAim(atWorldVec, btWorldVec), localAim(atWorldVec, mtWorldVec)],
    'AT'
  );
  atGroup.add(atStation.root);

  const atTraffic = buildTrafficSystem(pbr, 'AT', 'PM_CR');
  atGroup.add(atTraffic.group);

  sceneManager.scene.add(atGroup);
  stationsByTier.set('AT', atStation.equipmentGroups);
  allIndicators.push(...atStation.indicators);
  vertices.set('AT', {
    tier: 'AT',
    rootGroup: atGroup,
    offset: atOff,
    station: atStation,
    btEnvGroup: null,
    urbanEnv: atUrbanEnv,
    ruralHighway: null,
    facility: atFacility,
    vegetation: null,
    traffic: atTraffic,
  });

  // 4. Malha Urbana Contínua (MT <-> Centro <-> AT) + Rodovias Rurais ligando até a BT (100% assets existentes)
  const cityInfill = buildCityConnectorInfill(pbr, btHighway !== null);
  const allVtrAgents = cityInfill.vtrAgents;
  const vtrById = new Map(allVtrAgents.map((agent) => [agent.id, agent]));
  chunkBaseGroup.add(cityInfill.group);
  sceneManager.scene.add(chunkBaseGroup);

  // 4B. Vegetação Unificada (árvores originais + grama original da BT compartilhadas em BT, MT e AT em um único InstancedMesh!)
  const translateTrees = (
    spots: ExtraTreeSpot[],
    off: readonly [number, number, number]
  ): ExtraTreeSpot[] =>
    spots.map((t) => ({
      x: t.x + off[0],
      y: t.y + off[1],
      z: t.z + off[2],
      scale: t.scale,
      tintHex: t.tintHex,
    }));

  const translateExclusions = (
    zones: ExclusionZone[],
    off: readonly [number, number, number]
  ): ExclusionZone[] =>
    zones.map((z) => ({
      xMin: z.xMin + off[0],
      xMax: z.xMax + off[0],
      zMin: z.zMin + off[2],
      zMax: z.zMax + off[2],
    }));

  const extraTrees: ExtraTreeSpot[] = [
    ...translateTrees(mtUrbanEnv.treeSpots, mtOff),
    ...translateTrees(atUrbanEnv.treeSpots, atOff),
    ...cityInfill.treeSpots,
  ];

  const extraGrassZones: ExtraGrassZone[] = [
    {
      centerX: mtOff[0],
      centerZ: mtOff[2],
      radius: 108,
      exclusions: translateExclusions(mtUrbanEnv.exclusionZones, mtOff),
      count: 2200,
    },
    {
      centerX: atOff[0],
      centerZ: atOff[2],
      radius: 112,
      exclusions: translateExclusions(atUrbanEnv.exclusionZones, atOff),
      count: 1600,
    },
    {
      centerX: 0,
      centerZ: 55,
      radius: 145,
      exclusions: [
        ...translateExclusions(mtUrbanEnv.exclusionZones, mtOff),
        ...translateExclusions(atUrbanEnv.exclusionZones, atOff),
        ...cityInfill.exclusionZones,
      ],
      count: 1400,
    },
  ];

  const unifiedVegetation = buildVegetation(envPreset, {
    btOffset: btOff,
    extraTrees,
    extraGrassZones,
    ruralExclusions: cityInfill.ruralExclusions,
  });
  sceneManager.scene.add(unifiedVegetation.group);

  // 5. Enlaces micro-ondas entre parabólicas (05) + Cobertura 360° e handover de VTRs pela Omni (01)
  sceneManager.scene.updateMatrixWorld(true);

  const btDishes = btStation.getDishWorldPositions();
  const mtDishes = mtStation.getDishWorldPositions();
  const atDishes = atStation.getDishWorldPositions();

  const towerNodes: RFTowerNode[] = (['BT', 'MT', 'AT'] as const).map((t) => {
    const off = TIER_WORLD_OFFSETS[t];
    const antenna = stationsByTier.get(t)!.get('01')!.userData.rfAnchor as THREE.Object3D;
    return {
      tier: t,
      basePosition: new THREE.Vector3(off[0], off[1], off[2]),
      omniTopPosition: antenna.getWorldPosition(new THREE.Vector3()),
      // A cobertura do cenário didático alcança o anel e permite troca entre ERBs.
      coverageRadius: Math.max(getActiveSiteConfig(t).rfCoverageRadius, 242),
    };
  });

  const rfSignal = buildRFSignalSystem({
    linkPairs: [
      [btDishes[0], atDishes[0]], // Rádio Enlace (05) BT ↔ Rádio Enlace (05) AT
      [mtDishes[0], atDishes[1]], // Rádio Enlace (05) MT ↔ Rádio Enlace (05) AT
    ],
    towers: towerNodes,
    fixedRadioLinks: towerNodes.flatMap(({ tier, omniTopPosition }): Array<[THREE.Vector3, THREE.Vector3]> => {
      const antenna = vertices.get(tier)?.facility?.fixedRadioAntenna;
      return antenna ? [[antenna.getWorldPosition(new THREE.Vector3()), omniTopPosition]] : [];
    }),
    vtrAgents: allVtrAgents,
  });
  sceneManager.scene.add(rfSignal.group);

  // Define estado inicial no tier padrão (BT + SISPEN)
  const initialConfig = setSceneConfig({
    tier: ACTIVE_SITE_TIER,
    force: DEFAULT_FORCE_BY_TIER[ACTIVE_SITE_TIER],
    showRFSignals: true,
  });

  // 6. Câmera inicia em Modo Menu focada no vértice inicial + sombra direcional acompanhando o foco
  const camCtrl = new CameraController(
    sceneManager.camera,
    sceneManager.renderer.domElement
  );
  sceneManager.focusShadowOn(TIER_WORLD_OFFSETS[initialConfig.tier]);
  camCtrl.applyScenarioPoses(
    getMenuCameraPose(initialConfig.tier, envPreset),
    getHeroCameraPose(initialConfig.tier, envPreset),
    initialConfig.tier,
    true
  );
  syncTopControls(initialConfig);

  const syncTierDrawerVisibility = (animate = true): void => {
    const showDrawer = isTopBarShown && isTierPanelExpanded;
    topTierSwitcher?.classList.toggle('is-hidden-by-drawer', isTierPanelExpanded);
    if (topTierModeBtn) {
      topTierModeBtn.classList.toggle('is-expanded', isTierPanelExpanded);
      topTierModeBtn.setAttribute('aria-expanded', String(isTierPanelExpanded));
    }
    if (topTierModeLabel) {
      topTierModeLabel.textContent = isTierPanelExpanded ? 'Recolher' : 'Ver cenários';
    }
    if (!tierPanelDrawer) return;

    drawerTween?.kill();
    tierPanelDrawer.classList.toggle('is-visible', showDrawer);
    tierPanelDrawer.setAttribute('aria-hidden', String(!showDrawer));
    if (tierDrawerCollapseBtn) tierDrawerCollapseBtn.disabled = !showDrawer;
    tierDrawerCards.forEach((card) => {
      card.disabled = !showDrawer;
    });

    const dur = !animate || camCtrl.isReducedMotion() ? 0.01 : showDrawer ? 0.28 : 0.18;
    drawerTween = gsap.to(tierPanelDrawer, {
      autoAlpha: showDrawer ? 1 : 0,
      y: showDrawer ? 0 : -10,
      duration: dur,
      ease: showDrawer ? 'power3.out' : 'power2.in',
    });
  };

  const setTierPanelExpanded = (expanded: boolean): void => {
    isTierPanelExpanded = expanded;
    try {
      window.localStorage.setItem('sbs3d_tier_panel_mode', expanded ? 'expanded' : 'compact');
    } catch {
      // Ignora restrições de storage
    }
    syncTierDrawerVisibility(true);
  };

  const setTopBarVisible = (visible: boolean): void => {
    isTopBarShown = visible;
    radioHud.setVisible(visible);
    if (!topControlsBar) return;
    topBarTween?.kill();
    topControlsBar.classList.toggle('is-visible', visible);
    topControlsBar.setAttribute('aria-hidden', String(!visible));
    if (topMenuBtn) topMenuBtn.disabled = !visible;
    if (topTierModeBtn) topTierModeBtn.disabled = !visible;
    topTierPills.forEach((btn) => {
      btn.disabled = !visible;
    });

    const dur = camCtrl.isReducedMotion() ? 0.01 : visible ? 0.32 : 0.2;
    topBarTween = gsap.to(topControlsBar, {
      autoAlpha: visible ? 1 : 0,
      y: visible ? 0 : -10,
      duration: dur,
      ease: visible ? 'power3.out' : 'power2.in',
    });
    syncTierDrawerVisibility(true);
  };

  // Snapshotters por estação (criados sob demanda ao abrir "Ficha técnica completa")
  const snapshotters = new Map<SiteTier, EquipmentSnapshotter>();
  const getSnapshotter = (tier: SiteTier): EquipmentSnapshotter => {
    let snap = snapshotters.get(tier);
    if (!snap) {
      snap = new EquipmentSnapshotter(
        sceneManager.renderer,
        vertices.get(tier)!.station.equipmentGroups,
        sceneManager.scene.environment,
        { '03': pbr.teltronicLogoReady }
      );
      snapshotters.set(tier, snap);
    }
    return snap;
  };

  let selectedId: EquipmentId | null = null;
  let selectedTier: SiteTier = initialConfig.tier;
  const discoveredInteriorByTier = new Set<SiteTier>();
  let detailRequestSeq = 0;

  const closeAllSheltersExcept = (keepTier?: SiteTier): void => {
    vertices.forEach((v, t) => {
      if (t !== keepTier && v.station.shelter.isOpen()) {
        v.station.shelter.setOpen(false);
      }
    });
  };

  const detailView = new EquipmentDetailView({
    onClose: () => {
      detailRequestSeq++;
      if (isStarted) {
        interaction.setEnabled(true);
        camCtrl.controls.enabled = true;
        setTopBarVisible(true);
      }
    },
    onSelectConnected: async (connectedId) => {
      const targetTier = selectedTier;
      selectEquipment(connectedId, targetTier);
      const nextSpec = getEquipmentById(connectedId, targetTier);
      const reqId = ++detailRequestSeq;
      const snaps = await getSnapshotter(targetTier).getSnapshotsAsync(nextSpec);
      if (reqId !== detailRequestSeq || !isStarted) return;
      detailView.show(nextSpec, snaps);
    },
  });

  const openLearnMore = async (spec: EquipmentSpec) => {
    const targetTier = selectedTier;
    const reqId = ++detailRequestSeq;
    const snaps = await getSnapshotter(targetTier).getSnapshotsAsync(spec);
    if (reqId !== detailRequestSeq || !isStarted) return;
    interactionHint.hideHoverTooltip();
    interaction.setEnabled(false);
    setTopBarVisible(false);
    camCtrl.controls.enabled = false;
    detailView.show(spec, snaps);
  };

  const dismissSelection = () => {
    if (!isStarted || detailView.isOpen()) return;
    detailRequestSeq++;
    selectedId = null;
    radioHud.setInspecting(false);
    interaction.setSelected(null);
    interactionHint.hideHoverTooltip();
    interactionHint.hideInteriorHintIfActive();
    modal.hide();
    closeAllSheltersExcept();
    camCtrl.resetToOverview();
  };

  const focusVertex = (tier: SiteTier, immediateSnap = false, flyToHero = true): SiteSceneConfig => {
    stopFollowing();
    const updated = setSceneConfig({ tier, force: DEFAULT_FORCE_BY_TIER[tier] });
    selectedTier = tier;
    sceneManager.focusShadowOn(TIER_WORLD_OFFSETS[tier]);
    syncTopControls(updated);
    startMenu?.syncTier(tier);

    if (flyToHero) {
      detailRequestSeq++;
      if (detailView.isOpen()) detailView.close();
      selectedId = null;
      radioHud.setInspecting(false);
      interaction.setSelected(null);
      modal.hide();
      interactionHint.hideHoverTooltip();
      interactionHint.hideInteriorHintIfActive();
      closeAllSheltersExcept();

      // Voo vivo e contínuo pela cena acompanhando os enlaces do Rádio Enlace (05) e cobertura Omni (01)
    }
    camCtrl.applyScenarioPoses(
      getMenuCameraPose(tier, envPreset),
      getHeroCameraPose(tier, envPreset),
      tier,
      immediateSnap,
      flyToHero
    );

    return updated;
  };

  const selectEquipment = (id: EquipmentId, tier: SiteTier = getCurrentSiteTier()) => {
    if (!isStarted) return;
    detailRequestSeq++;
    stopFollowing();
    if (tier !== getCurrentSiteTier()) {
      // Atualiza o foco da estação/sombra/pills caso o usuário clique diretamente em outra torre do triângulo
      focusVertex(tier, false, false);
    }

    const vertex = vertices.get(tier)!;
    const siteConfig = getActiveSiteConfig(tier);
    const spec = getEquipmentById(id, tier);
    selectedId = id;
    selectedTier = tier;
    radioHud.setInspecting(true);

    interactionHint.hideHoverTooltip();
    interactionHint.markFirstInteraction();

    if (id === '02' || (!siteConfig.externalTeltronic && id === '03')) {
      interactionHint.markInteriorInteraction();
    }

    interaction.setSelected(id, tier);
    closeAllSheltersExcept(tier);

    if (spec.opensShelter) {
      const wasClosed = !vertex.station.shelter.isOpen();
      vertex.station.shelter.setOpen(true);

      if (id === '04' && wasClosed && !discoveredInteriorByTier.has(tier)) {
        discoveredInteriorByTier.add(tier);
        const hintMsg = siteConfig.externalTeltronic
          ? 'Selecione o rack para ver o que há dentro'
          : 'Selecione o rack ou o rádio para ver os detalhes';
        interactionHint.showInteriorHintOnce(0.5, hintMsg);
        interaction.playDiscoveryWave(
          siteConfig.externalTeltronic ? ['02'] : ['02', '03'],
          tier,
          0.56
        );
      }
    } else {
      interactionHint.hideInteriorHintIfActive();
      if (vertex.station.shelter.isOpen()) {
        vertex.station.shelter.setOpen(false);
      }
    }

    camCtrl.focusOn(spec.camera);
    modal.show(spec);
  };

  const modal = new EquipmentModal(dismissSelection, openLearnMore);

  const setRadioMode = (mode: RadioModeFilter, autoFollow = true): void => {
    if (selectedId && !detailView.isOpen()) dismissSelection();
    const followed = camCtrl.followedVtrId;
    if (followed && (mode === 'ALL' || vtrById.get(followed)?.scenario !== mode)) {
      stopFollowing();
    }
    const updated = setSceneConfig({ activeRadioMode: mode });
    rfSignal.setMode(updated.activeRadioMode);
    radioHud.setMode(updated.activeRadioMode);
    if (mode === 'ALL') {
      stopFollowing();
      radioHud.setFollow(null);
      focusVertex(getCurrentSiteTier());
      return;
    }
    if (!autoFollow || !isStarted) return;
    const candidates = allVtrAgents.filter((agent) => {
      if (agent.scenario !== mode) return false;
      if (mode === 'REPEATER') return agent.role === 'REPEATER_HUB';
      if (mode === 'GATEWAY') return agent.role === 'GATEWAY_HUB';
      if (mode === 'DMO') return agent.role === 'DMO_PAIR';
      return agent.role === 'TMO';
    });
    const stationOffset = TIER_WORLD_OFFSETS[getCurrentSiteTier()];
    const primary = candidates.sort((a, b) => {
      const da = mode === 'TMO'
        ? a.position.distanceToSquared(new THREE.Vector3(...stationOffset))
        : 0;
      const db = mode === 'TMO'
        ? b.position.distanceToSquared(new THREE.Vector3(...stationOffset))
        : 0;
      return da - db || a.id.localeCompare(b.id);
    })[0];
    if (primary) selectVtr(primary.id);
  };

  const stopFollowing = (): boolean => {
    if (!camCtrl.stopFollowing()) return false;
    radioHud.setFollow(null);
    return true;
  };

  const stopFollowingAndReturn = (): boolean => {
    if (!stopFollowing()) return false;
    focusVertex(getCurrentSiteTier());
    return true;
  };

  const selectVtr = (id: string): void => {
    const agent = vtrById.get(id);
    if (!agent || !isStarted || detailView.isOpen() || camCtrl.followedVtrId === id) return;
    detailRequestSeq++;
    selectedId = null;
    radioHud.setInspecting(false);
    interaction.setSelected(null);
    interactionHint.hideHoverTooltip();
    interactionHint.hideInteriorHintIfActive();
    interactionHint.markFirstInteraction();
    modal.hide();
    closeAllSheltersExcept();
    stopFollowing();
    setRadioMode(agent.scenario, false);
    camCtrl.followVtr(agent);
    radioHud.setFollow(agent);
  };

  const radioHud = new RadioModeHud(allVtrAgents, {
    onMode: setRadioMode,
    onSelectVtr: selectVtr,
    onStop: stopFollowingAndReturn,
    getTower: (agent) => rfSignal.getConnectedTower(agent, true),
  });

  const interaction = new InteractionManager(
    sceneManager.camera,
    sceneManager.renderer.domElement,
    stationsByTier,
    allVtrAgents,
    {
      onSelect: selectEquipment,
      onDismiss: dismissSelection,
      onSelectVtr: selectVtr,
      onStopFollowing: stopFollowingAndReturn,
      isShelterOpen: (tier) => vertices.get(tier)?.station.shelter.isOpen() ?? false,
      onHoverChange: (hoveredId, hoveredTier, clientX, clientY) => {
        if (!isStarted || detailView.isOpen() || modal.isVisible()) {
          interactionHint.hideHoverTooltip();
          return;
        }
        if (hoveredId && hoveredTier && (hoveredId !== selectedId || hoveredTier !== selectedTier)) {
          const spec = getEquipmentById(hoveredId, hoveredTier);
          interactionHint.updateHoverTooltip(spec.shortName, clientX, clientY);
        } else {
          interactionHint.hideHoverTooltip();
        }
      },
    }
  );
  interaction.setEnabled(false);

  /**
   * Contrato orientado a dados: alternar tier apenas desloca suavemente a câmera GSAP até o vértice
   * (sem destruir nem remontar os mundos já carregados).
   */
  const applySceneConfig = (next: Partial<SiteSceneConfig>): SiteSceneConfig => {
    const prev = getSceneConfig();
    const updated = setSceneConfig(next);
    rfSignal.setVisible(updated.showRFSignals);
    if (updated.tier !== prev.tier && !startTransitionTl) {
      focusVertex(updated.tier, false, true);
    } else {
      syncTopControls(updated);
    }
    if (updated.activeRadioMode !== prev.activeRadioMode) setRadioMode(updated.activeRadioMode);
    return updated;
  };

  const switchTier = (tier: SiteTier): void => {
    if (startTransitionTl) return;
    if (tier === getCurrentSiteTier() && !camCtrl.followedVtrId) return;
    focusVertex(tier, false, true);
  };

  // 7. Menu Inicial + Timeline GSAP de Transição Cinematográfica (Entrada e Retorno)
  const beginExperience = () => {
    if (isStarted || startTransitionTl) return;

    const menuExitTl = startMenu!.createExitTimeline();
    const cameraZoomTl = camCtrl.createStartZoomTimeline();

    startTransitionTl = gsap.timeline({
      onComplete: () => {
        startTransitionTl = null;
        isStarted = true;
        interaction.setEnabled(true);
        setTopBarVisible(true);
        interactionHint.showInitialHint(0.2);
        const tier = getCurrentSiteTier();
        const cfg = getActiveSiteConfig(tier);
        interaction.playDiscoveryWave(
          cfg.externalTeltronic
            ? ['04', '03', '06', '05', '01']
            : ['04', '06', '05', '01'],
          tier,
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

    stopFollowing();
    detailRequestSeq++;
    isStarted = false;
    setTopBarVisible(false);
    interaction.setEnabled(false);
    interactionHint.hideAll();

    if (detailView.isOpen()) {
      detailView.close();
    }

    selectedId = null;
    radioHud.setInspecting(false);
    interaction.setSelected(null);
    modal.hide();
    closeAllSheltersExcept();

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
  }, listenerOptions);

  topTierPills.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetTier = btn.dataset.tier as SiteTier | undefined;
      if (targetTier) {
        switchTier(targetTier);
      }
    }, listenerOptions);
  });

  tierDrawerCards.forEach((card) => {
    card.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetTier = card.dataset.tier as SiteTier | undefined;
      if (targetTier) {
        switchTier(targetTier);
      }
    }, listenerOptions);
  });

  topTierModeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    setTierPanelExpanded(!isTierPanelExpanded);
  }, listenerOptions);

  tierDrawerCollapseBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    setTierPanelExpanded(false);
  }, listenerOptions);

  startMenu = new StartMenu(beginExperience, switchTier, getCurrentSiteTier());

  // 8. Loop único de animação para os 3 mundos simultâneos (pausa automática em background)
  sceneManager.addFrameCallback((elapsed, delta) => {
    unifiedVegetation.update(elapsed);
    cityInfill.update(elapsed, delta);
    btTraffic.update(elapsed, delta);
    mtTraffic.update(elapsed, delta);
    atTraffic.update(elapsed, delta);
    rfSignal.update(elapsed);
    camCtrl.update(elapsed, delta);
    radioHud.update(sceneManager.camera, elapsed);

    for (let i = 0; i < allIndicators.length; i++) {
      const ind = allIndicators[i];
      const mat = ind.mesh.material as THREE.MeshStandardMaterial;
      const wave = 0.5 + 0.5 * Math.sin(elapsed * ind.speed + ind.phase);
      mat.emissiveIntensity = ind.minIntensity + wave * (ind.maxIntensity - ind.minIntensity);
    }
  });

  sceneManager.start();

  const handleExternalConfigEvent = (ev: Event) => {
    const customEv = ev as CustomEvent<Partial<SiteSceneConfig>>;
    if (customEv.detail && typeof customEv.detail === 'object') {
      applySceneConfig(customEv.detail);
    }
  };
  window.addEventListener('sbs:set-config', handleExternalConfigEvent, listenerOptions);

  const cleanupAll = () => {
    if (listeners.signal.aborted) return;
    listeners.abort();
    isStarted = false;
    detailRequestSeq++;
    delete window.SBSViewer;
    delete (window as unknown as Record<string, unknown>).__SBS_STATE__;
    topBarTween?.kill();
    drawerTween?.kill();
    if (bootCurtain) gsap.killTweensOf(bootCurtain);
    startTransitionTl?.kill();
    startMenu?.dispose();
    detailView.dispose();
    radioHud.dispose();
    interaction.dispose();
    snapshotters.forEach((s) => s.dispose());
    snapshotters.clear();

    sceneManager.scene.remove(rfSignal.group);
    rfSignal.dispose();

    sceneManager.scene.remove(unifiedVegetation.group);
    unifiedVegetation.dispose();

    vertices.forEach((v) => {
      sceneManager.scene.remove(v.rootGroup);
      v.traffic.dispose();
      v.station.dispose();
      disposeSubtree(v.station.root, sharedPbr);
      v.vegetation?.dispose();
      v.facility?.dispose();
      v.ruralHighway?.dispose();
      v.urbanEnv?.dispose();
      if (v.btEnvGroup) disposeSubtree(v.btEnvGroup, sharedPbr);
    });
    vertices.clear();
    stationsByTier.clear();

    cityInfill.dispose();
    sceneManager.scene.remove(chunkBaseGroup);
    baseHorizonGeo.dispose();

    interactionHint.dispose();
    modal.dispose();
    camCtrl.dispose();
    pbr.dispose();
    sceneManager.dispose();
  };

  window.addEventListener('beforeunload', cleanupAll, listenerOptions);
  if (import.meta.hot) {
    import.meta.hot.dispose(cleanupAll);
  }

  window.SBSViewer = {
    setSceneConfig: applySceneConfig,
    getSceneConfig,
    getRenderInfo: () => ({
      calls: sceneManager.renderer.info.render.calls,
      fps: sceneManager.getFps(),
      triangles: sceneManager.renderer.info.render.triangles,
      geometries: sceneManager.renderer.info.memory.geometries,
      textures: sceneManager.renderer.info.memory.textures,
      paused: sceneManager.isPaused(),
    }),
    dispose: cleanupAll,
  };

  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__SBS_STATE__ = {
      isStarted: () => isStarted,
      getSceneConfig,
      setSceneConfig: applySceneConfig,
      getCurrentTier: () => getCurrentSiteTier(),
      getCurrentEnv: () => ACTIVE_ENVIRONMENT,
      switchTier,
      beginExperience,
      returnToMenu,
      getSelectedId: () => selectedId,
      isShelterOpen: (tier: SiteTier = getCurrentSiteTier()) =>
        vertices.get(tier)?.station.shelter.isOpen() ?? false,
      getConnectedVtrCount: () => rfSignal.getConnectedVtrCount(),
      getFollowedVtrId: () => camCtrl.followedVtrId,
      getCameraPose: () => ({
        position: sceneManager.camera.position.toArray(),
        target: camCtrl.controls.target.toArray(),
      }),
      getVtrAgents: (): readonly VtrAgent[] => allVtrAgents,
      getConnectedTower: (id: string) => {
        const agent = vtrById.get(id);
        return agent && rfSignal.getConnectedTower(agent);
      },
      getRenderInfo: () => window.SBSViewer?.getRenderInfo(),
      selectEquipment,
      openLearnMore: (id: EquipmentId) =>
        openLearnMore(getEquipmentById(id, getCurrentSiteTier())),
      dismissSelection,
    };
  }
}

bootstrap();
