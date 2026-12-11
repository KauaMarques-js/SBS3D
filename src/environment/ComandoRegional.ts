import * as THREE from 'three';
import { addFixedRadioTerminal } from './facilities/FixedRadioTerminal';
import { PBRLibrary } from '../materials/pbrLibrary';
import { getCurrentSecurityForce } from '../presets/siteConfig';
import { getTerrainHeight } from './TerrainAndYard';

/**
 * Retângulo do terreno do COMANDO REGIONAL (CR) posicionado logo à direita do cercado da SBS BT,
 * compartilhando a margem da rodovia rural (`refs/conceito-cr-sbs.jpg`).
 */
export const CR_BOUNDS = {
  xMin: 6.4,
  xMax: 30.0,
  zMin: -10.2,
  zMax: 8.8,
} as const;

export const SISPEN_PRISON_BOUNDS = {
  xMin: 5.4,
  xMax: 37.8,
  zMin: -34.8,
  zMax: -10.2,
} as const;

export const CR_DRIVEWAY_BOUNDS = {
  xMin: 9.5,
  xMax: 16.5,
  zMin: 8.6,
  zMax: 19.8,
} as const;

/**
 * Máscara espacial do COMANDO REGIONAL + acesso pavimentado à rodovia
 * (usada por TerrainAndYard.ts e Vegetation.ts para nivelar e limpar grama/árvores).
 */
export function isInsideComandoRegional(x: number, z: number, margin = 0): boolean {
  const inLot =
    x > CR_BOUNDS.xMin - margin &&
    x < CR_BOUNDS.xMax + margin &&
    z > CR_BOUNDS.zMin - margin &&
    z < CR_BOUNDS.zMax + margin;
  if (inLot) return true;

  if (getCurrentSecurityForce() === 'SISPEN') {
    const inPrison =
      x > SISPEN_PRISON_BOUNDS.xMin - margin &&
      x < SISPEN_PRISON_BOUNDS.xMax + margin &&
      z > SISPEN_PRISON_BOUNDS.zMin - margin &&
      z < SISPEN_PRISON_BOUNDS.zMax + margin;
    if (inPrison) return true;
  }

  return (
    x > CR_DRIVEWAY_BOUNDS.xMin - margin &&
    x < CR_DRIVEWAY_BOUNDS.xMax + margin &&
    z > CR_DRIVEWAY_BOUNDS.zMin - margin &&
    z < CR_DRIVEWAY_BOUNDS.zMax + margin
  );
}

/**
 * Distância mínima externa até o perímetro do COMANDO REGIONAL (para planificação suave).
 */
export function distanceToComandoRegional(x: number, z: number): number {
  const dx = Math.max(0, Math.max(CR_BOUNDS.xMin - x, x - CR_BOUNDS.xMax));
  const dz = Math.max(0, Math.max(CR_BOUNDS.zMin - z, z - CR_BOUNDS.zMax));
  const dLot = Math.hypot(dx, dz);

  // Mantém sempre o platô traseiro SISPEN nivelado no terreno BT (mesmo quando foco muda para MT/AT)
  const pdx = Math.max(0, Math.max(SISPEN_PRISON_BOUNDS.xMin - x, x - SISPEN_PRISON_BOUNDS.xMax));
  const pdz = Math.max(0, Math.max(SISPEN_PRISON_BOUNDS.zMin - z, z - SISPEN_PRISON_BOUNDS.zMax));
  return Math.min(dLot, Math.hypot(pdx, pdz));
}

export interface ComandoRegionalOptions {
  /** 1 pavimento (BT / MT) ou 2 pavimentos urbanos (AT) */
  floors?: 1 | 2;
  /** Extensão frontal (+Z) da alça de entrada em bloquete (rodovia rural: 19.8; avenida urbana: 15.2) */
  drivewayZMax?: number;
}

export interface ComandoRegionalBuildResult {
  group: THREE.Group;
  fixedRadioAntenna: THREE.Object3D;
  dispose(): void;
}

/**
 * Constrói o módulo plugável do COMANDO REGIONAL (CR) com 100% de microdetalhes em texturas PBR
 * sobre volumes geométricos limpos (~1.080 triângulos totais, matrixAutoUpdate = false em estáticos).
 */
export function buildComandoRegional(
  pbr: PBRLibrary,
  options: ComandoRegionalOptions = {}
): ComandoRegionalBuildResult {
  const floors = options.floors ?? 1;
  const drivewayZMax = options.drivewayZMax ?? CR_DRIVEWAY_BOUNDS.zMax;
  const root = new THREE.Group();
  root.name = `EnvironmentComandoRegional_${floors}F`;

  const disposables: Array<{ dispose(): void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const lockStatic = (obj: THREE.Object3D): void => {
    obj.updateMatrix();
    obj.matrixAutoUpdate = false;
  };

  const lotW = CR_BOUNDS.xMax - CR_BOUNDS.xMin; // 23.6m
  const lotD = CR_BOUNDS.zMax - CR_BOUNDS.zMin; // 19.0m
  const lotCx = (CR_BOUNDS.xMin + CR_BOUNDS.xMax) * 0.5; // 18.2
  const lotCz = (CR_BOUNDS.zMin + CR_BOUNDS.zMax) * 0.5; // -0.7
  const isUrban = drivewayZMax < 16.5;
  const baseY = isUrban ? 0 : Math.max(0, getTerrainHeight(lotCx, lotCz));
  // Em cenários urbanos (calçada topo = 0.08), mantém o piso intertravado bem acima (0.118) sem z-fighting!
  const floorY = baseY + (isUrban ? 0.118 : 0.085);

  // ===========================================================================
  // 1. PÁTIO PAVIMENTADO EM PISO INTERTRAVADO + ACESSO À RODOVIA + FAIXAS
  // ===========================================================================
  const paverGeo = trackGeo(new THREE.PlaneGeometry(lotW, lotD));
  const paverMesh = new THREE.Mesh(paverGeo, pbr.crPaver);
  paverMesh.rotation.x = -Math.PI / 2;
  paverMesh.position.set(lotCx, floorY, lotCz);
  paverMesh.castShadow = false;
  paverMesh.receiveShadow = true;
  lockStatic(paverMesh);
  root.add(paverMesh);

  // Rampa/alça pavimentada ligando o portão do CR diretamente à rodovia ou avenida frontal
  const driveW = CR_DRIVEWAY_BOUNDS.xMax - CR_DRIVEWAY_BOUNDS.xMin;
  const driveD = Math.max(2.0, drivewayZMax - CR_DRIVEWAY_BOUNDS.zMin);
  const driveCx = (CR_DRIVEWAY_BOUNDS.xMin + CR_DRIVEWAY_BOUNDS.xMax) * 0.5;
  const driveCz = (CR_DRIVEWAY_BOUNDS.zMin + drivewayZMax) * 0.5;
  const driveGeo = trackGeo(new THREE.PlaneGeometry(driveW, driveD));
  const driveMesh = new THREE.Mesh(driveGeo, pbr.crPaver);
  driveMesh.rotation.x = -Math.PI / 2;
  driveMesh.position.set(driveCx, isUrban ? 0.102 : floorY - 0.008, driveCz);
  driveMesh.castShadow = false;
  driveMesh.receiveShadow = true;
  lockStatic(driveMesh);
  root.add(driveMesh);

  // Guias de concreto laterais da entrada pavimentada
  [CR_DRIVEWAY_BOUNDS.xMin, CR_DRIVEWAY_BOUNDS.xMax].forEach((cx) => {
    const curbGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.16, driveD));
    const curb = new THREE.Mesh(curbGeo, pbr.concrete);
    curb.position.set(cx, floorY + 0.04, driveCz);
    curb.castShadow = false;
    curb.receiveShadow = true;
    lockStatic(curb);
    root.add(curb);
  });

  // Faixas brancas de estacionamento e faixa zebrada pintadas em plano único decalque
  const parkingGeo = trackGeo(new THREE.PlaneGeometry(lotW - 0.5, lotD - 0.5));
  const parkingMesh = new THREE.Mesh(parkingGeo, pbr.crParkingDecal);
  parkingMesh.rotation.x = -Math.PI / 2;
  parkingMesh.position.set(lotCx, floorY + 0.012, lotCz);
  parkingMesh.castShadow = false;
  parkingMesh.receiveShadow = false;
  parkingMesh.renderOrder = 2;
  lockStatic(parkingMesh);
  root.add(parkingMesh);

  // ===========================================================================
  // 2. EDIFÍCIO PRINCIPAL DO COMANDO REGIONAL (1 Pavimento em BT/MT | 2 Pavimentos em AT)
  // ===========================================================================
  const bW = 14.0;
  const bH = floors === 2 ? 7.35 : 4.35;
  const bD = 7.4;
  const bCx = 21.6;
  const bCz = -4.9;

  const frontMat = floors === 2 ? pbr.crFacadeFront2F : pbr.crFacadeFront;
  const sideMat = floors === 2 ? pbr.crFacadeSide2F : pbr.crFacadeSide;

  // Corpo principal (fachada +Z com "COMANDO REGIONAL", laterais com janelas e faixa azul)
  const buildingMats: THREE.Material[] = [
    sideMat,      // +X
    sideMat,      // -X
    pbr.crStucco, // +Y (coberto pela platibanda + telhado metálico)
    pbr.crStucco, // -Y
    frontMat,     // +Z (frente principal voltada para o pátio e câmera)
    sideMat,      // -Z (fundos)
  ];
  const buildingGeo = trackGeo(new THREE.BoxGeometry(bW, bH, bD));
  const building = new THREE.Mesh(buildingGeo, buildingMats);
  building.position.set(bCx, floorY + bH * 0.5, bCz);
  building.castShadow = true;
  building.receiveShadow = true;
  lockStatic(building);
  root.add(building);
  const fixedRadioAntenna = addFixedRadioTerminal(root, pbr, disposables, bCx, floorY, bCz, floorY + bH + 0.08);

  // Platibanda limpa (4 faixas de borda superior emoldurando a cobertura metálica)
  const parH = 0.42;
  const parT = 0.28;
  const parY = floorY + bH + parH * 0.5;
  const parSpecs: Array<[number, number, number, number, number]> = [
    [bCx, bCz + bD * 0.5 - parT * 0.5, bW, parH, parT],
    [bCx, bCz - bD * 0.5 + parT * 0.5, bW, parH, parT],
    [bCx - bW * 0.5 + parT * 0.5, bCz, parT, parH, bD - parT * 2],
    [bCx + bW * 0.5 - parT * 0.5, bCz, parT, parH, bD - parT * 2],
  ];
  parSpecs.forEach(([px, pz, pw, ph, pd]) => {
    const pGeo = trackGeo(new THREE.BoxGeometry(pw, ph, pd));
    const pMesh = new THREE.Mesh(pGeo, pbr.crStucco);
    pMesh.position.set(px, parY, pz);
    pMesh.castShadow = true;
    pMesh.receiveShadow = true;
    lockStatic(pMesh);
    root.add(pMesh);
  });

  // Cobertura metálica trapezoidal interna (plano único)
  const roofGeo = trackGeo(new THREE.PlaneGeometry(bW - parT * 2, bD - parT * 2));
  const roofMesh = new THREE.Mesh(roofGeo, pbr.crMetalRoof);
  roofMesh.rotation.x = -Math.PI / 2;
  roofMesh.position.set(bCx, floorY + bH + 0.08, bCz);
  roofMesh.castShadow = false;
  roofMesh.receiveShadow = true;
  lockStatic(roofMesh);
  root.add(roofMesh);

  // Marquise frontal + 4 pilares quadrados simples + degrau de entrada
  const porchW = 5.4;
  const porchD = 2.15;
  const porchZ = bCz + bD * 0.5 + porchD * 0.5;
  const canopyGeo = trackGeo(new THREE.BoxGeometry(porchW, 0.34, porchD));
  const canopy = new THREE.Mesh(canopyGeo, pbr.crStucco);
  canopy.position.set(bCx, floorY + 3.12, porchZ);
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  lockStatic(canopy);
  root.add(canopy);

  const stepGeo = trackGeo(new THREE.BoxGeometry(porchW + 0.25, 0.14, porchD + 0.2));
  const step = new THREE.Mesh(stepGeo, pbr.concrete);
  step.position.set(bCx, floorY + 0.07, porchZ);
  step.castShadow = false;
  step.receiveShadow = true;
  lockStatic(step);
  root.add(step);

  const pillarGeo = trackGeo(new THREE.BoxGeometry(0.24, 2.86, 0.24));
  const pillarXs = [-2.35, -0.82, 0.82, 2.35];
  pillarXs.forEach((dx) => {
    const pil = new THREE.Mesh(pillarGeo, pbr.crStucco);
    pil.position.set(bCx + dx, floorY + 0.14 + 1.43, porchZ + porchD * 0.5 - 0.18);
    pil.castShadow = true;
    pil.receiveShadow = true;
    lockStatic(pil);
    root.add(pil);
  });

  // 2 condensadoras de ar-condicionado simples na parede lateral leste (+X)
  const acMats: THREE.Material[] = [
    pbr.crAcCondenser, // +X (grade/hélice visível)
    pbr.cabinetGray,
    pbr.cabinetGray,
    pbr.cabinetGray,
    pbr.cabinetGray,
    pbr.cabinetGray,
  ];
  const acGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.58, 0.82));
  [-3.4, -6.1].forEach((az) => {
    const ac = new THREE.Mesh(acGeo, acMats);
    ac.position.set(bCx + bW * 0.5 + 0.16, floorY + 1.68, az);
    ac.castShadow = false;
    ac.receiveShadow = true;
    lockStatic(ac);
    root.add(ac);
  });

  // Sombra de contato (AO) sob o edifício principal
  const bAoGeo = trackGeo(new THREE.PlaneGeometry(bW + 1.4, bD + 1.4));
  const bAo = new THREE.Mesh(bAoGeo, pbr.contactAORect);
  bAo.rotation.x = -Math.PI / 2;
  bAo.position.set(bCx, floorY + 0.008, bCz);
  bAo.renderOrder = 1;
  lockStatic(bAo);
  root.add(bAo);

  // ===========================================================================
  // 3. GUARITA DE ENTRADA (na frente +Z, junto ao portão voltado para a rodovia)
  // ===========================================================================
  const gW = 2.9;
  const gH = 2.85;
  const gD = 2.45;
  const gCx = 7.95;
  const gCz = 7.35;

  const guaritaMats: THREE.Material[] = [
    pbr.crGuaritaFacade, // +X (voltada para a pista de entrada)
    pbr.crStucco,        // -X
    pbr.crStucco,        // +Y
    pbr.crStucco,        // -Y
    pbr.crGuaritaFacade, // +Z (voltada para a rodovia e câmera)
    pbr.crGuaritaFacade, // -Z (voltada para o pátio interno)
  ];
  const gBodyGeo = trackGeo(new THREE.BoxGeometry(gW, gH, gD));
  const gBody = new THREE.Mesh(gBodyGeo, guaritaMats);
  gBody.position.set(gCx, floorY + gH * 0.5, gCz);
  gBody.castShadow = true;
  gBody.receiveShadow = true;
  lockStatic(gBody);
  root.add(gBody);

  const gRoofGeo = trackGeo(new THREE.BoxGeometry(gW + 0.65, 0.24, gD + 0.65));
  const gRoof = new THREE.Mesh(gRoofGeo, pbr.crStucco);
  gRoof.position.set(gCx, floorY + gH + 0.12, gCz);
  gRoof.castShadow = true;
  gRoof.receiveShadow = true;
  lockStatic(gRoof);
  root.add(gRoof);

  // ===========================================================================
  // 4. MURO PERIMETRAL + GRADIL alphaTest + PILARES INSTANCIADOS (InstancedMesh)
  // ===========================================================================
  const wallH = 0.86;
  const wallT = 0.22;
  const railH = 1.28;

  const addLowWallWithRailing = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    withRailing = true,
    fullHeight = false
  ) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const angle = Math.atan2(z2 - z1, x2 - x1);
    const h = fullHeight ? 2.15 : wallH;

    const wGeo = trackGeo(new THREE.BoxGeometry(len, h, wallT));
    const wMesh = new THREE.Mesh(wGeo, pbr.crStucco);
    wMesh.position.set(midX, floorY + h * 0.5 - 0.04, midZ);
    wMesh.rotation.y = -angle;
    wMesh.castShadow = true;
    wMesh.receiveShadow = true;
    lockStatic(wMesh);
    root.add(wMesh);

    if (withRailing && !fullHeight) {
      const rGeo = trackGeo(new THREE.PlaneGeometry(len, railH));
      // Ajusta repetição UV proporcional ao comprimento do vão para barras uniformes
      const uvAttr = rGeo.attributes.uv;
      const reps = Math.max(1, len / 2.6);
      for (let i = 0; i < uvAttr.count; i++) {
        uvAttr.setX(i, uvAttr.getX(i) * reps);
      }
      const rMesh = new THREE.Mesh(rGeo, pbr.crRailing);
      rMesh.position.set(midX, floorY + wallH + railH * 0.5 - 0.04, midZ);
      rMesh.rotation.y = -angle;
      rMesh.castShadow = false;
      rMesh.receiveShadow = true;
      lockStatic(rMesh);
      root.add(rMesh);
    }
  };

  // Muro de divisa sólido entre a SBS BT e o CR (-X) + muro sólido nos fundos (-Z)
  addLowWallWithRailing(CR_BOUNDS.xMin, CR_BOUNDS.zMin, CR_BOUNDS.xMin, CR_BOUNDS.zMax, false, true);
  addLowWallWithRailing(CR_BOUNDS.xMin, CR_BOUNDS.zMin, CR_BOUNDS.xMax, CR_BOUNDS.zMin, false, true);
  // Mureta + gradil frontal (+Z, à direita do portão de entrada) e lateral leste (+X)
  addLowWallWithRailing(CR_DRIVEWAY_BOUNDS.xMax, CR_BOUNDS.zMax, CR_BOUNDS.xMax, CR_BOUNDS.zMax, true);
  addLowWallWithRailing(CR_BOUNDS.xMax, CR_BOUNDS.zMin, CR_BOUNDS.xMax, CR_BOUNDS.zMax, true);

  // Portão metálico de correr (gradil alphaTest semiaberto voltado para a rodovia frontal)
  const gateGeo = trackGeo(new THREE.PlaneGeometry(3.8, 2.05));
  const gateMesh = new THREE.Mesh(gateGeo, pbr.crRailing);
  gateMesh.position.set(CR_DRIVEWAY_BOUNDS.xMax - 1.9, floorY + 1.02, CR_BOUNDS.zMax - 0.14);
  gateMesh.castShadow = false;
  gateMesh.receiveShadow = true;
  lockStatic(gateMesh);
  root.add(gateMesh);

  // Pilares de concreto perimetrais instanciados (1 único draw call InstancedMesh)
  const pillarCoords: Array<[number, number]> = [];
  const samplePillars = (x1: number, z1: number, x2: number, z2: number, spacing = 3.9) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(1, Math.round(len / spacing));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pillarCoords.push([THREE.MathUtils.lerp(x1, x2, t), THREE.MathUtils.lerp(z1, z2, t)]);
    }
  };
  samplePillars(CR_DRIVEWAY_BOUNDS.xMax, CR_BOUNDS.zMax, CR_BOUNDS.xMax, CR_BOUNDS.zMax);
  samplePillars(CR_BOUNDS.xMax, CR_BOUNDS.zMin, CR_BOUNDS.xMax, CR_BOUNDS.zMax - 3.8);
  pillarCoords.push([CR_DRIVEWAY_BOUNDS.xMin, CR_BOUNDS.zMax]);

  const wallPillarGeo = trackGeo(new THREE.BoxGeometry(0.28, 2.22, 0.28));
  const wallPillarsMesh = new THREE.InstancedMesh(wallPillarGeo, pbr.crStucco, pillarCoords.length);
  wallPillarsMesh.castShadow = false;
  wallPillarsMesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  pillarCoords.forEach(([px, pz], idx) => {
    dummy.position.set(px, floorY + 1.08, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    wallPillarsMesh.setMatrixAt(idx, dummy.matrix);
  });
  wallPillarsMesh.computeBoundingSphere();
  lockStatic(wallPillarsMesh);
  root.add(wallPillarsMesh);

  // ===========================================================================
  // 5. 2 MASTROS DE BANDEIRA OFICIAIS (BRASIL + MATO GROSSO — TECIDO ONDULADO REALISTA)
  // ===========================================================================
  const flagBaseGeo = trackGeo(new THREE.BoxGeometry(3.2, 0.16, 0.85));
  const flagBase = new THREE.Mesh(flagBaseGeo, pbr.concrete);
  flagBase.position.set(11.65, floorY + 0.08, -1.6);
  flagBase.castShadow = false;
  flagBase.receiveShadow = true;
  lockStatic(flagBase);
  root.add(flagBase);

  // Geometria de tecido ondulado presa ao mastro (u=0 fixo -> ondas naturais ao vento + caimento)
  const flagW = 1.52;
  const flagH = 1.02;
  const flagClothGeo = trackGeo(new THREE.PlaneGeometry(flagW, flagH, 14, 6));
  const fPos = flagClothGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const lx = fPos.getX(i); // -flagW/2 .. +flagW/2
    const ly = fPos.getY(i);
    const u = (lx + flagW * 0.5) / flagW; // 0 junto ao mastro -> 1 na ponta livre
    const wave =
      Math.sin(u * Math.PI * 2.5 + ly * 1.4) * 0.095 * u +
      Math.cos(u * Math.PI * 4.2 - ly * 2.1) * 0.032 * u * u;
    const drape = -0.055 * u * u;
    fPos.setZ(i, wave);
    fPos.setY(i, ly + drape);
  }
  flagClothGeo.computeVertexNormals();

  const finialGeo = trackGeo(new THREE.SphereGeometry(0.068, 8, 8));
  const flagSpecs = [
    { x: 10.65, h: 6.35, mat: pbr.crFlagBrazil },
    { x: 12.65, h: 5.95, mat: pbr.crFlagMT },
  ];

  flagSpecs.forEach((f) => {
    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.048, f.h, 8));
    const pole = new THREE.Mesh(poleGeo, pbr.galvanized);
    pole.position.set(f.x, floorY + 0.16 + f.h * 0.5, -1.6);
    pole.castShadow = false;
    pole.receiveShadow = true;
    lockStatic(pole);
    root.add(pole);

    const finial = new THREE.Mesh(finialGeo, pbr.chromeFastener);
    finial.position.set(f.x, floorY + 0.16 + f.h + 0.05, -1.6);
    lockStatic(finial);
    root.add(finial);

    const flag = new THREE.Mesh(flagClothGeo, f.mat);
    flag.position.set(f.x + flagW * 0.5 + 0.03, floorY + 0.16 + f.h - flagH * 0.5 - 0.08, -1.56);
    flag.rotation.y = 0.14;
    flag.castShadow = true;
    flag.receiveShadow = true;
    lockStatic(flag);
    root.add(flag);
  });

  // ===========================================================================
  // 6. 2 VIATURAS PICKUP ESTILIZADAS ULTRA LOW-POLY (< 260 TRIS CADA)
  // ===========================================================================
  const darkGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161f2a,
      roughness: 0.16,
      metalness: 0.25,
      envMapIntensity: 0.75,
    })
  );
  const wheelTireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f2328,
      roughness: 0.88,
      metalness: 0.05,
    })
  );
  const lightbarRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9362b,
      emissive: 0x7a1610,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    })
  );
  const lightbarBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x133280,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    })
  );
  const whiteRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xebedf0,
      roughness: 0.48,
      metalness: 0.2,
    })
  );

  // Geometrias compartilhadas entre as 2 viaturas (258 triângulos por viatura!)
  const bodyGeo = trackGeo(new THREE.BoxGeometry(1.9, 0.64, 4.75));
  const cabinGeo = trackGeo(new THREE.BoxGeometry(1.76, 0.64, 2.05));
  const bedFloorGeo = trackGeo(new THREE.BoxGeometry(1.68, 0.08, 1.52));
  const bumperGeo = trackGeo(new THREE.BoxGeometry(1.94, 0.24, 0.18));
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10));
  wheelGeo.rotateZ(Math.PI / 2);
  const barHalfGeo = trackGeo(new THREE.BoxGeometry(0.52, 0.11, 0.22));
  const vShadowGeo = trackGeo(new THREE.PlaneGeometry(2.75, 5.45));

  const bodyMats: THREE.Material[] = [
    pbr.crPoliceSide,  // +X
    pbr.crPoliceSide,  // -X
    whiteRoofMat,      // +Y
    pbr.darkSteel,     // -Y
    pbr.crPoliceFront, // +Z (frente)
    pbr.crPoliceRear,  // -Z (traseira)
  ];
  const cabinMats: THREE.Material[] = [
    pbr.crPoliceSide,  // +X (vidros laterais)
    pbr.crPoliceSide,  // -X
    whiteRoofMat,      // +Y
    pbr.darkSteel,     // -Y
    darkGlassMat,      // +Z (para-brisa)
    darkGlassMat,      // -Z (vidro traseiro)
  ];

  const addPolicePickup = (px: number, pz: number, rotY: number) => {
    const vGroup = new THREE.Group();
    vGroup.position.set(px, floorY, pz);
    vGroup.rotation.y = rotY;

    // Carroceria principal
    const body = new THREE.Mesh(bodyGeo, bodyMats);
    body.position.set(0, 0.64, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    lockStatic(body);
    vGroup.add(body);

    // Cabine dupla
    const cabin = new THREE.Mesh(cabinGeo, cabinMats);
    cabin.position.set(0, 1.26, 0.16);
    cabin.castShadow = true;
    cabin.receiveShadow = true;
    lockStatic(cabin);
    vGroup.add(cabin);

    // Rebaixo visual da caçamba traseira (lona marítima escura)
    const bedCover = new THREE.Mesh(bedFloorGeo, pbr.darkSteel);
    bedCover.position.set(0, 0.96, -1.56);
    bedCover.castShadow = false;
    bedCover.receiveShadow = true;
    lockStatic(bedCover);
    vGroup.add(bedCover);

    // Para-choques dianteiro e traseiro
    [2.38, -2.38].forEach((bz) => {
      const bumper = new THREE.Mesh(bumperGeo, pbr.darkSteel);
      bumper.position.set(0, 0.42, bz);
      bumper.castShadow = false;
      lockStatic(bumper);
      vGroup.add(bumper);
    });

    // Giroflex discreto no teto (vermelho / azul)
    const barL = new THREE.Mesh(barHalfGeo, lightbarRedMat);
    barL.position.set(-0.26, 1.635, 0.36);
    barL.castShadow = false;
    lockStatic(barL);
    vGroup.add(barL);

    const barR = new THREE.Mesh(barHalfGeo, lightbarBlueMat);
    barR.position.set(0.26, 1.635, 0.36);
    barR.castShadow = false;
    lockStatic(barR);
    vGroup.add(barR);

    // 4 rodas simples de 10 segmentos
    const wheelOffsets: Array<[number, number]> = [
      [-0.92, 1.44],
      [0.92, 1.44],
      [-0.92, -1.44],
      [0.92, -1.44],
    ];
    wheelOffsets.forEach(([wx, wz]) => {
      const wheel = new THREE.Mesh(wheelGeo, wheelTireMat);
      wheel.position.set(wx, 0.36, wz);
      wheel.castShadow = false;
      wheel.receiveShadow = true;
      lockStatic(wheel);
      vGroup.add(wheel);
    });

    // Sombra de contato suave sob a viatura
    const shadow = new THREE.Mesh(vShadowGeo, pbr.contactAORect);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.018, 0);
    shadow.renderOrder = 2;
    lockStatic(shadow);
    vGroup.add(shadow);

    lockStatic(vGroup);
    root.add(vGroup);
  };

  // Duas viaturas estacionadas nas vagas pintadas do pátio frontal do CR
  addPolicePickup(22.4, 4.95, 0.04);
  addPolicePickup(25.9, 4.95, -0.03);

  lockStatic(root);

  return {
    group: root,
    fixedRadioAntenna,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
