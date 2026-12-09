import * as THREE from 'three';
import { PBRLibrary, createCable, createStrut } from '../materials/pbrLibrary';
import {
  ACTIVE_ENVIRONMENT,
  ACTIVE_SITE_TIER,
  EnvironmentPreset,
  SiteTier,
  getActiveSiteConfig,
  hasComandoRegional,
  hasRuralHighway,
} from '../presets/siteConfig';
import { distanceToComandoRegional } from './ComandoRegional';
import { getHighwayCenterZ, getHighwayExclusionInfo } from './RuralHighway';

export const COMPOUND_BOUNDS = getActiveSiteConfig().compoundBounds;

export const REMOTE_TOWER_POS = new THREE.Vector3(145, 0, 14);

/**
 * Função determinística de elevação do terreno:
 * - Platô plano no perímetro da estação
 * - Colinas suaves e morros naturais no horizonte
 * - Elevação dedicada ao leste (+X) para a torre ERB remota do Rádio Enlace
 */
export function getTerrainHeight(x: number, z: number): number {
  const dist = Math.hypot(x + 1.5, z);

  if (hasRuralHighway(ACTIVE_ENVIRONMENT)) {
    // Terraplenagem realista para rodovia rural (+ platô nivelado do COMANDO REGIONAL quando ativo):
    // - Planície nivelada ao redor da estação (r <= 42m), da faixa de domínio da rodovia (±14m) e do terreno do CR
    // - Colinas suaves e baixas apenas ao fundo/horizonte, preservando a elevação suave da torre remota
    const stationFlat = THREE.MathUtils.smoothstep(dist, 42.0, 96.0);
    const dHighway = Math.abs(z - getHighwayCenterZ(x));
    const corridorFlat = THREE.MathUtils.smoothstep(dHighway, 14.0, 40.0);
    const crFlat = hasComandoRegional(ACTIVE_ENVIRONMENT)
      ? THREE.MathUtils.smoothstep(distanceToComandoRegional(x, z), 12.0, 36.0)
      : 1.0;
    const plainMask = stationFlat * corridorFlat * crFlat;

    const macroHills =
      Math.sin(x * 0.017 + 0.4) * Math.cos(z * 0.015 - 0.3) * 4.4 +
      Math.cos((x - z) * 0.012) * 2.4;
    const mesoUndulation =
      Math.sin(x * 0.042 + 1.1) * Math.sin(z * 0.038 + 0.7) * 0.85 +
      Math.sin(x * 0.082) * Math.cos(z * 0.078) * 0.25;

    const horizonRing = THREE.MathUtils.smoothstep(dist, 92, 185) * 7.2 * corridorFlat * crFlat;
    const ridgeMod = 0.58 + 0.42 * Math.sin(Math.atan2(z, x) * 5.0 + 0.9);

    const remoteDist = Math.hypot(x - REMOTE_TOWER_POS.x, z - REMOTE_TOWER_POS.z);
    const remoteHill = Math.pow(Math.max(0, 1 - remoteDist / 58), 1.8) * 10.5 * corridorFlat;

    return (macroHills + mesoUndulation) * plainMask + horizonRing * ridgeMod + remoteHill;
  }

  // Relevo original preservado integralmente para o preset 'campo-aberto'
  const flatFactor = THREE.MathUtils.smoothstep(dist, 12.5, 34.0);

  const macroHills =
    Math.sin(x * 0.019 + 0.4) * Math.cos(z * 0.017 - 0.3) * 9.5 +
    Math.cos((x - z) * 0.013) * 5.2;
  const mesoUndulation =
    Math.sin(x * 0.048 + 1.1) * Math.sin(z * 0.044 + 0.7) * 2.4 +
    Math.sin(x * 0.092) * Math.cos(z * 0.088) * 0.65;

  const horizonRing = THREE.MathUtils.smoothstep(dist, 85, 175) * 12.0;
  const ridgeMod = 0.55 + 0.45 * Math.sin(Math.atan2(z, x) * 5.0 + 0.9);

  const remoteDist = Math.hypot(x - REMOTE_TOWER_POS.x, z - REMOTE_TOWER_POS.z);
  const remoteHill = Math.pow(Math.max(0, 1 - remoteDist / 52), 1.6) * 16.0;

  return (macroHills + mesoUndulation) * flatFactor + horizonRing * ridgeMod + remoteHill;
}

/**
 * Centro da trilha de terra batida saindo do portão frontal (+Z) rumo ao campo aberto.
 */
export function getDirtRoadCenterX(z: number): number {
  const cfg = getActiveSiteConfig();
  const gateCenterX = (cfg.gateXMin + cfg.gateXMax) * 0.5;
  const z0 = cfg.compoundBounds.zMax;
  return gateCenterX + Math.sin((z - z0) * 0.032) * 7.2 + Math.sin((z - z0) * 0.015) * 3.2;
}

export interface EnvironmentBuildResult {
  group: THREE.Group;
  remoteBeacon: THREE.Mesh | null;
  remoteDishTarget: THREE.Vector3;
}

export function buildTerrainAndYard(
  pbr: PBRLibrary,
  tier: SiteTier = ACTIVE_SITE_TIER,
  envPreset: EnvironmentPreset = ACTIVE_ENVIRONMENT,
  includeRemoteTower = true
): EnvironmentBuildResult {
  const cfg = getActiveSiteConfig(tier);
  const bounds = cfg.compoundBounds;
  const isBT = tier === 'BT';
  const isHighway = hasRuralHighway(envPreset);

  const root = new THREE.Group();
  root.name = `EnvironmentTerrainAndYard_${tier}_${envPreset}`;

  // ===========================================================================
  // 1. TERRENO RURAL COM MICRODETALHE NÍTIDO + ESTRADA DE TERRA BEM DEFINIDA
  // ===========================================================================
  const terrainSize = 380;
  const segs = 96;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const colPasture = new THREE.Color(0x5f763a);
  const colCerrado = new THREE.Color(0x8e864c);
  const colDryPatch = new THREE.Color(0xaa955a);
  const colRedEarth = new THREE.Color(0x8e5d40);
  const colDirtEdge = new THREE.Color(0x846c4d);
  const colDirtTrack = new THREE.Color(0x9b7450);
  const colWheelRut = new THREE.Color(0x735238);
  const colTrackShoulder = new THREE.Color(0x8f7d52);
  const colDistantHill = new THREE.Color(0x50683c);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    let y = getTerrainHeight(x, z);

    // Estrada rural original (preservada no preset 'campo-aberto')
    const roadX = getDirtRoadCenterX(z);
    const edgeJitter =
      Math.sin(z * 0.42 + x * 0.25) * 0.34 + Math.cos(z * 1.08 - x * 0.35) * 0.16;
    const dxRoad = Math.abs(x - roadX);
    const effDx = Math.max(0, dxRoad + edgeJitter * 0.45);
    const onRoadZ = !isHighway && z > bounds.zMax - 0.6;

    if (onRoadZ && dxRoad < 3.4) {
      const rut = Math.exp(-Math.pow((dxRoad - 0.92) / 0.34, 2));
      const startSmooth = THREE.MathUtils.smoothstep(z, bounds.zMax + 0.4, bounds.zMax + 4.5);
      y -= rut * 0.08 * startSmooth;
    }
    pos.setY(i, y);

    const nMacro = 0.5 + 0.5 * Math.sin(x * 0.036 + 0.5) * Math.cos(z * 0.032 - 0.8);
    const nMeso = 0.5 + 0.5 * Math.sin((x + z) * 0.085) * Math.cos((x - z) * 0.075);
    const dryMask = THREE.MathUtils.smoothstep(nMacro * 0.65 + nMeso * 0.35, 0.45, 0.82);
    tmp.copy(colPasture).lerp(colCerrado, nMacro * 0.56 + nMeso * 0.2);
    tmp.lerp(colDryPatch, dryMask * 0.42);
    if (isHighway) {
      // Sutil harmonia de cerrado/terra avermelhada nas manchas secas e sob o corredor da rodovia
      tmp.lerp(colRedEarth, dryMask * 0.14);
      const hw = getHighwayExclusionInfo(x, z);
      if (hw.distToHighway < 9.5) {
        const hwBlend = 1 - THREE.MathUtils.smoothstep(hw.distToHighway, 4.8, 9.5);
        tmp.lerp(colRedEarth, hwBlend * 0.72);
      }
      if (hw.distToAccess < 4.6) {
        const acBlend = 1 - THREE.MathUtils.smoothstep(hw.distToAccess, 1.8, 4.6);
        tmp.lerp(colRedEarth, acBlend * 0.68);
      }
    }

    // Faixa suave de terra batida ao redor da mureta externa
    const distYard = Math.max(
      0,
      Math.max(bounds.xMin - x, x - bounds.xMax),
      Math.max(bounds.zMin - z, z - bounds.zMax)
    );
    if (distYard < 3.4) {
      const edgeBlend = 1 - THREE.MathUtils.smoothstep(distYard, 0.15, 3.4);
      tmp.lerp(colDirtEdge, edgeBlend * 0.62);
    }

    // Trilha de terra batida definida chegando ao portão:
    // 2 marcas de rodado marcadas + centro levemente com mato baixo + acostamento irregular
    if (onRoadZ && effDx < 3.2) {
      const startFade = THREE.MathUtils.smoothstep(z, bounds.zMax - 0.4, bounds.zMax + 1.0);
      const shoulderMask = (1 - THREE.MathUtils.smoothstep(effDx, 1.55, 3.15)) * startFade;
      tmp.lerp(colTrackShoulder, shoulderMask * 0.55);

      const trackMask = (1 - THREE.MathUtils.smoothstep(effDx, 1.25, 2.25)) * startFade;
      tmp.lerp(colDirtTrack, trackMask * 0.88);

      // Duas faixas de rodado em terra batida/cascalho mais escuro
      const rutMask = Math.exp(-Math.pow((dxRoad - 0.92) / 0.36, 2)) * startFade;
      tmp.lerp(colWheelRut, rutMask * 0.72);

      // Faixa central estreita com relva/capim baixo entre os pneus
      const centerGrass = Math.exp(-Math.pow(dxRoad / 0.34, 2)) * startFade;
      tmp.lerp(colCerrado, centerGrass * 0.62);
    }

    const distOrigin = Math.hypot(x, z);
    if (distOrigin > 80) {
      tmp.lerp(colDistantHill, THREE.MathUtils.smoothstep(distOrigin, 80, 175) * 0.35);
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMesh = new THREE.Mesh(terrainGeo, pbr.terrain);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // ===========================================================================
  // 2. PÁTIO PROPORCIONAL DE BRITA CINZA NATURAL + MURETA DE CONTENÇÃO SIMPLES
  // ===========================================================================
  const yardW = bounds.xMax - bounds.xMin;
  const yardD = bounds.zMax - bounds.zMin;
  const yardCenterX = (bounds.xMin + bounds.xMax) * 0.5;
  const yardCenterZ = (bounds.zMin + bounds.zMax) * 0.5;

  const gravelBed = new THREE.Mesh(new THREE.PlaneGeometry(yardW, yardD), pbr.gravel);
  gravelBed.rotation.x = -Math.PI / 2;
  gravelBed.position.set(yardCenterX, 0.08, yardCenterZ);
  gravelBed.receiveShadow = true;
  root.add(gravelBed);

  // Mureta perimetral simples de concreto contendo a brita
  const curbH = 0.28;
  const curbT = 0.2;
  const addCurb = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(z2 - z1, x2 - x1);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(len, curbH, curbT), pbr.concrete);
    curb.position.set((x1 + x2) * 0.5, curbH * 0.5 - 0.02, (z1 + z2) * 0.5);
    curb.rotation.y = -angle;
    curb.castShadow = true;
    curb.receiveShadow = true;
    root.add(curb);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.03, 0.035, curbT + 0.04), pbr.concreteDark);
    cap.position.set((x1 + x2) * 0.5, curbH - 0.01, (z1 + z2) * 0.5);
    cap.rotation.y = -angle;
    cap.receiveShadow = true;
    root.add(cap);
  };

  const gateLeftX = cfg.gateXMin;
  const gateRightX = cfg.gateXMax;
  addCurb(bounds.xMin, bounds.zMin, bounds.xMax, bounds.zMin);
  addCurb(bounds.xMin, bounds.zMin, bounds.xMin, bounds.zMax);
  addCurb(bounds.xMax, bounds.zMin, bounds.xMax, bounds.zMax);
  addCurb(bounds.xMin, bounds.zMax, gateLeftX, bounds.zMax);
  addCurb(gateRightX, bounds.zMax, bounds.xMax, bounds.zMax);

  // Variante MT/AT preservada mantém soleira de concreto; BT rural conecta direto na trilha de terra!
  if (cfg.hasConcreteGateApron) {
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(gateRightX - gateLeftX + 0.3, 0.14, 2.2),
      pbr.concrete
    );
    apron.position.set((gateLeftX + gateRightX) * 0.5, 0.05, bounds.zMax + 0.65);
    apron.receiveShadow = true;
    root.add(apron);
  }

  // ===========================================================================
  // 2b. AMBIENT OCCLUSION PINTADO (Sombra de contacto sob equipamentos e muretas)
  // ===========================================================================
  const aoY = 0.088;
  const addRectAO = (x: number, z: number, w: number, d: number, y = aoY) => {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(w, d), pbr.contactAORect);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(x, y, z);
    decal.renderOrder = 1;
    root.add(decal);
  };

  if (isBT) {
    // AO sob o pedestal compacto compartilhado pelo Gabinete Outdoor (04) e ERB BT (03)
    addRectAO(-5.6, 0.0, 4.15, 2.35);
    // AO sob as sapatas da ponte enxuta BT
    addRectAO(-2.2, 0.0, 0.65, 1.0);
    addRectAO(-3.7, 0.0, 0.65, 1.0);
  } else {
    // AO preservado para container MT/AT
    addRectAO(-7.25, 0.0, 7.2, 5.0);
    addRectAO(-7.2, 2.08, 2.35, 1.45);
    addRectAO(-1.9, 0.0, 0.85, 1.65);
    addRectAO(-3.45, 0.0, 0.85, 1.65);
  }
  // AO sob o bloco da Torre (06)
  addRectAO(0.0, 0.0, 8.1, 8.1);

  const addEdgeStrip = (
    x: number,
    z: number,
    length: number,
    depth: number,
    rotZ: number,
    mat: THREE.Material,
    y: number
  ) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(length, depth), mat);
    strip.rotation.x = -Math.PI / 2;
    strip.rotation.z = rotZ;
    strip.position.set(x, y, z);
    strip.renderOrder = 1;
    root.add(strip);
  };

  const innerDepth = 0.72;
  addEdgeStrip(yardCenterX, bounds.zMin + innerDepth * 0.5 + 0.06, yardW - 0.16, innerDepth, 0, pbr.contactAOEdge, aoY);
  addEdgeStrip(yardCenterX, bounds.zMax - innerDepth * 0.5 - 0.06, yardW - 0.16, innerDepth, Math.PI, pbr.contactAOEdge, aoY);
  addEdgeStrip(bounds.xMin + innerDepth * 0.5 + 0.06, yardCenterZ, yardD - 0.16, innerDepth, Math.PI / 2, pbr.contactAOEdge, aoY);
  addEdgeStrip(bounds.xMax - innerDepth * 0.5 - 0.06, yardCenterZ, yardD - 0.16, innerDepth, -Math.PI / 2, pbr.contactAOEdge, aoY);

  // Faixa externa suave de terra batida e sombra de contacto contornando fora da mureta
  const outerDirtW = 1.45;
  const outerY = 0.022;
  addEdgeStrip(yardCenterX, bounds.zMin - outerDirtW * 0.5 - 0.05, yardW + outerDirtW, outerDirtW, Math.PI, pbr.exteriorDirtEdge, outerY);
  addEdgeStrip(bounds.xMin - outerDirtW * 0.5 - 0.05, yardCenterZ, yardD + outerDirtW, outerDirtW, -Math.PI / 2, pbr.exteriorDirtEdge, outerY);
  addEdgeStrip(bounds.xMax + outerDirtW * 0.5 + 0.05, yardCenterZ, yardD + outerDirtW, outerDirtW, Math.PI / 2, pbr.exteriorDirtEdge, outerY);

  const frontLeftLen = gateLeftX - bounds.xMin;
  addEdgeStrip(bounds.xMin + frontLeftLen * 0.5, bounds.zMax + outerDirtW * 0.5 + 0.05, frontLeftLen + 0.35, outerDirtW, 0, pbr.exteriorDirtEdge, outerY);
  const frontRightLen = bounds.xMax - gateRightX;
  addEdgeStrip(gateRightX + frontRightLen * 0.5, bounds.zMax + outerDirtW * 0.5 + 0.05, frontRightLen + 0.35, outerDirtW, 0, pbr.exteriorDirtEdge, outerY);

  // ===========================================================================
  // 3. CERCADO DE ALAMBRADO COM MOURÕES, BRAÇOS EM Y E CONCERTINA METÁLICA
  // ===========================================================================
  const fenceGroup = new THREE.Group();
  const fenceH = 2.25;
  const fenceBaseY = curbH - 0.02;

  const concertinaCoilMatrices: THREE.Matrix4[] = [];
  const coilDummy = new THREE.Object3D();

  const addFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const angle = Math.atan2(z2 - z1, x2 - x1);

    const meshPanel = new THREE.Mesh(new THREE.PlaneGeometry(len, fenceH), pbr.chainLink);
    meshPanel.position.set(midX, fenceBaseY + fenceH * 0.5, midZ);
    meshPanel.rotation.y = -angle;
    fenceGroup.add(meshPanel);

    const pStart = new THREE.Vector3(x1, fenceBaseY + fenceH, z1);
    const pEnd = new THREE.Vector3(x2, fenceBaseY + fenceH, z2);
    fenceGroup.add(createStrut(pStart, pEnd, 0.022, pbr.galvanized, 6));

    const steps = Math.max(2, Math.round(len / 2.8));
    const dirX = (x2 - x1) / len;
    const dirZ = (z2 - z1) / len;
    const outX = -dirZ;
    const outZ = dirX;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = THREE.MathUtils.lerp(x1, x2, t);
      const pz = THREE.MathUtils.lerp(z1, z2, t);

      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044, 0.048, fenceH + 0.1, 8),
        pbr.galvanized
      );
      post.position.set(px, fenceBaseY + (fenceH + 0.1) * 0.5, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      fenceGroup.add(post);

      const topPt = new THREE.Vector3(px, fenceBaseY + fenceH + 0.05, pz);
      const armA = new THREE.Vector3(px + outX * 0.22, fenceBaseY + fenceH + 0.4, pz + outZ * 0.22);
      const armB = new THREE.Vector3(px - outX * 0.18, fenceBaseY + fenceH + 0.38, pz - outZ * 0.18);
      fenceGroup.add(createStrut(topPt, armA, 0.02, pbr.galvanized, 6));
      fenceGroup.add(createStrut(topPt, armB, 0.02, pbr.galvanized, 6));
    }

    const coilStep = 0.38;
    const coilCount = Math.floor(len / coilStep);
    for (let c = 0; c < coilCount; c++) {
      const distAlong = (c + 0.5) * coilStep;
      const cx = x1 + dirX * distAlong;
      const cz = z1 + dirZ * distAlong;
      coilDummy.position.set(cx, fenceBaseY + fenceH + 0.24, cz);
      coilDummy.rotation.set(0.22, -angle + Math.PI / 2 + (c % 2 === 0 ? 0.28 : -0.28), 0.15);
      coilDummy.scale.set(1, 1, 1);
      coilDummy.updateMatrix();
      concertinaCoilMatrices.push(coilDummy.matrix.clone());
    }
  };

  addFenceSpan(bounds.xMin, bounds.zMin, bounds.xMax, bounds.zMin);
  addFenceSpan(bounds.xMin, bounds.zMin, bounds.xMin, bounds.zMax);
  addFenceSpan(bounds.xMax, bounds.zMin, bounds.xMax, bounds.zMax);
  addFenceSpan(bounds.xMin, bounds.zMax, gateLeftX, bounds.zMax);
  addFenceSpan(gateRightX, bounds.zMax, bounds.xMax, bounds.zMax);

  const coilGeo = new THREE.TorusGeometry(0.21, 0.011, 4, 10);
  const concertinaMesh = new THREE.InstancedMesh(
    coilGeo,
    pbr.concertinaSteel,
    concertinaCoilMatrices.length
  );
  fenceGroup.add(concertinaMesh);
  concertinaCoilMatrices.forEach((mat, idx) => concertinaMesh.setMatrixAt(idx, mat));

  // Portão duplo estruturado em aço galvanizado
  const gateSpan = gateRightX - gateLeftX;
  const leafW = gateSpan * 0.48;
  const leafH = 2.15;
  const buildGateLeaf = (hingeX: number, dir: 1 | -1, openAngle: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, fenceBaseY - 0.14, bounds.zMax);
    pivot.rotation.y = openAngle;

    const meshPanel = new THREE.Mesh(new THREE.PlaneGeometry(leafW, leafH), pbr.chainLink);
    meshPanel.position.set(dir * leafW * 0.5, leafH * 0.5, 0);
    pivot.add(meshPanel);

    const corners = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(dir * leafW, 0, 0),
      new THREE.Vector3(dir * leafW, leafH, 0),
      new THREE.Vector3(0, leafH, 0),
    ];
    pivot.add(createStrut(corners[0], corners[1], 0.028, pbr.galvanized, 6));
    pivot.add(createStrut(corners[1], corners[2], 0.028, pbr.galvanized, 6));
    pivot.add(createStrut(corners[2], corners[3], 0.028, pbr.galvanized, 6));
    pivot.add(createStrut(corners[3], corners[0], 0.028, pbr.galvanized, 6));
    pivot.add(createStrut(corners[0], corners[2], 0.02, pbr.galvanized, 6));

    fenceGroup.add(pivot);
  };

  buildGateLeaf(gateLeftX, 1, 0.32);
  buildGateLeaf(gateRightX, -1, -0.18);
  root.add(fenceGroup);

  // ===========================================================================
  // 4. ENTRADA DE ENERGIA: PADRÃO RURAL SUBTERRÂNEO (BT) vs REDE AÉREA (MT/AT preservada)
  // ===========================================================================
  if (cfg.useRuralPowerStandard) {
    // Padrão de entrada rural simples encostado na lateral oeste do cercado,
    // com caixa de medição e eletroduto descendo ao solo (alimentação subterrânea até o Gabinete 04)
    const stdGroup = new THREE.Group();
    const px = bounds.xMin + 0.34;
    const pz = 2.85;
    stdGroup.position.set(px, 0.08, pz);

    // Poste simples de concreto/aço do padrão rural (4.2m)
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.2, 0.16), pbr.concrete);
    post.position.y = 2.1;
    post.castShadow = true;
    post.receiveShadow = true;
    stdGroup.add(post);

    // Pequena sapata de concreto na base do padrão
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.48), pbr.concreteDark);
    pad.position.y = 0.08;
    stdGroup.add(pad);

    // Caixa de medição / disjuntor geral padrão concessionária rural
    const meterBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.26), pbr.cabinetGray);
    meterBox.position.set(0.16, 1.48, 0);
    meterBox.castShadow = true;
    stdGroup.add(meterBox);

    // Visor escuro de leitura do medidor
    const meterGlass = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.14), pbr.darkSteel);
    meterGlass.position.set(0.32, 1.56, 0);
    stdGroup.add(meterGlass);

    // Isolador + bengala superior no topo do poste padrão
    const topIns = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.044, 0.12, 8),
      pbr.ceramicInsulator
    );
    topIns.position.set(-0.08, 4.18, 0);
    stdGroup.add(topIns);

    // Eletroduto galvanizado descendo do topo -> caixa de medição -> subsolo (alimentação enterrada)
    stdGroup.add(
      createCable(
        [
          new THREE.Vector3(-0.06, 4.1, 0.09),
          new THREE.Vector3(0.06, 4.02, 0.09),
          new THREE.Vector3(0.12, 2.8, 0.09),
          new THREE.Vector3(0.14, 1.74, 0.08),
        ],
        0.022,
        pbr.galvanized,
        12,
        6
      )
    );
    stdGroup.add(
      createCable(
        [
          new THREE.Vector3(0.16, 1.22, 0.04),
          new THREE.Vector3(0.16, 0.52, 0.04),
          new THREE.Vector3(0.18, 0.0, 0.04),
        ],
        0.025,
        pbr.galvanized,
        10,
        6
      )
    );

    // Haste e caixa de inspeção de aterramento no solo junto ao padrão
    const groundBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.24), pbr.darkSteel);
    groundBox.position.set(0.36, 0.03, 0.18);
    stdGroup.add(groundBox);

    root.add(stdGroup);
  } else {
    // Postes aéreos preservados para variante MT/AT
    const poleCoords = [
      new THREE.Vector3(-17.8, 0, 12.2),
      new THREE.Vector3(-34.5, 0, 25.0),
      new THREE.Vector3(-55.0, 0, 41.0),
    ];

    let prevAnchorL = new THREE.Vector3(-10.05, 3.88, 0.72);
    let prevAnchorC = new THREE.Vector3(-10.05, 3.88, 0.92);
    let prevAnchorR = new THREE.Vector3(-10.05, 3.88, 1.12);

    poleCoords.forEach((p, idx) => {
      const py = getTerrainHeight(p.x, p.z);
      const poleH = 9.0;
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.21, poleH, 10),
        pbr.woodPole
      );
      pole.position.set(p.x, py + poleH * 0.5 - 0.15, p.z);
      pole.castShadow = true;
      pole.receiveShadow = true;
      root.add(pole);

      const crossY = py + poleH - 0.85;
      const crossArm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.12), pbr.woodPole);
      crossArm.position.set(p.x, crossY, p.z);
      crossArm.rotation.y = 0.65;
      crossArm.castShadow = true;
      root.add(crossArm);

      const dirArm = new THREE.Vector3(Math.cos(0.65), 0, -Math.sin(0.65));
      const anchorOffsets = [-0.82, 0, 0.82];
      const currentAnchors: THREE.Vector3[] = [];

      anchorOffsets.forEach((off) => {
        const ix = p.x + dirArm.x * off;
        const iz = p.z + dirArm.z * off;
        const ins = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.065, 0.16, 10),
          pbr.ceramicInsulator
        );
        ins.position.set(ix, crossY + 0.12, iz);
        root.add(ins);
        currentAnchors.push(new THREE.Vector3(ix, crossY + 0.19, iz));
      });

      const prevs = [prevAnchorL, prevAnchorC, prevAnchorR];
      currentAnchors.forEach((cur, cIdx) => {
        const prev = prevs[cIdx];
        const sag = idx === 0 ? 0.65 : 1.35;
        const mid = prev.clone().lerp(cur, 0.5);
        mid.y -= sag;
        root.add(createCable([prev, mid, cur], 0.022, pbr.blackCable, 16, 6));
      });

      [prevAnchorL, prevAnchorC, prevAnchorR] = currentAnchors;
    });
  }

  // ===========================================================================
  // 5. TORRE ERB REMOTA OPCIONAL (omitida no chunk triangular onde BT/MT/AT se ligam diretamente)
  // ===========================================================================
  const rx = REMOTE_TOWER_POS.x;
  const rz = REMOTE_TOWER_POS.z;
  const ry = getTerrainHeight(rx, rz);
  let remoteBeacon: THREE.Mesh | null = null;

  if (includeRemoteTower) {
    const remoteGroup = new THREE.Group();
    remoteGroup.position.set(rx, ry - 0.1, rz);

    const rtTiers = 6;
    const rtH = 26;
    for (let s = 0; s < rtTiers; s++) {
      const t0 = s / rtTiers;
      const t1 = (s + 1) / rtTiers;
      const r0 = THREE.MathUtils.lerp(2.1, 0.45, t0);
      const r1 = THREE.MathUtils.lerp(2.1, 0.45, t1);
      const segH = rtH / rtTiers;
      const mat = s % 2 === 0 ? pbr.towerOrange : pbr.towerWhite;
      const shell = new THREE.Mesh(
        new THREE.CylinderGeometry(r1, r0, segH, 4, 1, true),
        new THREE.MeshStandardMaterial({
          color: mat === pbr.towerOrange ? 0xc85d24 : 0xe2e8f0,
          wireframe: true,
          roughness: 0.7,
        })
      );
      shell.position.y = t0 * rtH + segH * 0.5;
      remoteGroup.add(shell);
    }

    const remoteDish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 0.9, 0.35, 14),
      pbr.radomeWhite
    );
    remoteDish.rotation.z = Math.PI / 2;
    remoteDish.position.set(-1.1, 21.5, 0);
    remoteGroup.add(remoteDish);

    remoteBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 10, 10),
      pbr.beaconRed.clone()
    );
    remoteBeacon.position.y = rtH + 0.65;
    remoteGroup.add(remoteBeacon);

    root.add(remoteGroup);
  }

  return {
    group: root,
    remoteBeacon,
    remoteDishTarget: new THREE.Vector3(rx - 1.1, ry + 21.5, rz),
  };
}
