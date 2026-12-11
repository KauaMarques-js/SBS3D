import * as THREE from 'three';
import { PBRLibrary } from '../../materials/pbrLibrary';
import { SecurityForce, SiteTier } from '../../presets/siteConfig';
import {
  CR_BOUNDS,
  CR_DRIVEWAY_BOUNDS,
  SISPEN_PRISON_BOUNDS,
  buildComandoRegional,
} from '../ComandoRegional';
import { getTerrainHeight } from '../TerrainAndYard';
import { addFixedRadioTerminal } from './FixedRadioTerminal';

export interface SecurityFacilityOptions {
  tier: SiteTier;
  force: SecurityForce;
  drivewayZMax?: number;
}

export interface SecurityFacilityBuildResult {
  group: THREE.Group;
  fixedRadioAntenna: THREE.Object3D;
  dispose(): void;
}

/**
 * Fábrica Modular de Forças de Segurança Pública (SISPEN / CBMT / PM_CR):
 * - Reaproveita a mesma base arquitetônica (lote em paver, guarita, muro baixo + gradil alphaTest, 3 mastros)
 * - 100% volumes geométricos limpos (BoxGeometry / PlaneGeometry / cilindros 6-10 segs) + texturas PBR 1024x1024
 * - Zero deformações de malha e `matrixAutoUpdate = false` em toda geometria estática
 */
export function buildSecurityFacility(
  pbr: PBRLibrary,
  options: SecurityFacilityOptions
): SecurityFacilityBuildResult {
  const { tier, force } = options;
  const drivewayZMax = options.drivewayZMax ?? (tier === 'BT' ? CR_DRIVEWAY_BOUNDS.zMax : 14.8);

  // PM_CR: reaproveita diretamente o módulo existente ComandoRegional (2 pavimentos na AT; térreo na BT/MT)
  if (force === 'PM_CR') {
    return buildComandoRegional(pbr, {
      floors: tier === 'AT' ? 2 : 1,
      drivewayZMax,
    });
  }

  const root = new THREE.Group();
  root.name = `SecurityFacility_${force}_${tier}`;

  const disposables: Array<{ dispose(): void }> = [];
  let fixedRadioAntenna: THREE.Object3D;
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
  const isUrban = tier !== 'BT';
  const baseY = isUrban ? 0 : Math.max(0, getTerrainHeight(lotCx, lotCz));
  // Em cenários urbanos (calçada topo = 0.08), mantém o piso do pátio bem acima (0.118) eliminando z-fighting!
  const floorY = baseY + (isUrban ? 0.118 : 0.085);

  // ===========================================================================
  // 1. BASE ARQUITETÔNICA COMPARTILHADA (Paver, Acesso, Guarita, Muro/Gradil, Mastros)
  // ===========================================================================
  const paverGeo = trackGeo(new THREE.PlaneGeometry(lotW, lotD));
  const paverMesh = new THREE.Mesh(paverGeo, pbr.crPaver);
  paverMesh.rotation.x = -Math.PI / 2;
  paverMesh.position.set(lotCx, floorY, lotCz);
  paverMesh.castShadow = false;
  paverMesh.receiveShadow = true;
  lockStatic(paverMesh);
  root.add(paverMesh);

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

  [CR_DRIVEWAY_BOUNDS.xMin, CR_DRIVEWAY_BOUNDS.xMax].forEach((cx) => {
    const curbGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.16, driveD));
    const curb = new THREE.Mesh(curbGeo, pbr.concrete);
    curb.position.set(cx, floorY + 0.04, driveCz);
    curb.castShadow = false;
    curb.receiveShadow = true;
    lockStatic(curb);
    root.add(curb);
  });

  const parkingGeo = trackGeo(new THREE.PlaneGeometry(lotW - 0.5, lotD - 0.5));
  const parkingMesh = new THREE.Mesh(parkingGeo, pbr.crParkingDecal);
  parkingMesh.rotation.x = -Math.PI / 2;
  parkingMesh.position.set(lotCx, floorY + 0.012, lotCz);
  parkingMesh.renderOrder = 2;
  lockStatic(parkingMesh);
  root.add(parkingMesh);

  // Guarita de entrada compartilhada
  const gW = 2.9;
  const gH = 2.85;
  const gD = 2.45;
  const gCx = 7.95;
  const gCz = 7.35;
  const guaritaMats: THREE.Material[] = [
    pbr.crGuaritaFacade,
    pbr.crStucco,
    pbr.crStucco,
    pbr.crStucco,
    pbr.crGuaritaFacade,
    pbr.crGuaritaFacade,
  ];
  const gBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(gW, gH, gD)), guaritaMats);
  gBody.position.set(gCx, floorY + gH * 0.5, gCz);
  gBody.castShadow = true;
  gBody.receiveShadow = true;
  lockStatic(gBody);
  root.add(gBody);

  const gRoof = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(gW + 0.65, 0.24, gD + 0.65)),
    pbr.crStucco
  );
  gRoof.position.set(gCx, floorY + gH + 0.12, gCz);
  gRoof.castShadow = true;
  gRoof.receiveShadow = true;
  lockStatic(gRoof);
  root.add(gRoof);

  // Muro perimetral + gradil alphaTest + pilares instanciados
  const wallH = 0.86;
  const wallT = 0.22;
  const railH = 1.28;

  const addPerimeterEdge = (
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

    const wMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, h, wallT)), pbr.crStucco);
    wMesh.position.set(midX, floorY + h * 0.5 - 0.04, midZ);
    wMesh.rotation.y = -angle;
    wMesh.castShadow = true;
    wMesh.receiveShadow = true;
    lockStatic(wMesh);
    root.add(wMesh);

    if (withRailing && !fullHeight) {
      const rGeo = trackGeo(new THREE.PlaneGeometry(len, railH));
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

  addPerimeterEdge(CR_BOUNDS.xMin, CR_BOUNDS.zMin, CR_BOUNDS.xMin, CR_BOUNDS.zMax, false, true);
  addPerimeterEdge(CR_BOUNDS.xMin, CR_BOUNDS.zMin, CR_BOUNDS.xMax, CR_BOUNDS.zMin, false, true);
  addPerimeterEdge(CR_DRIVEWAY_BOUNDS.xMax, CR_BOUNDS.zMax, CR_BOUNDS.xMax, CR_BOUNDS.zMax, true);
  addPerimeterEdge(CR_BOUNDS.xMax, CR_BOUNDS.zMin, CR_BOUNDS.xMax, CR_BOUNDS.zMax, true);

  const gateMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.8, 2.05)), pbr.crRailing);
  gateMesh.position.set(CR_DRIVEWAY_BOUNDS.xMax - 1.9, floorY + 1.02, CR_BOUNDS.zMax - 0.14);
  gateMesh.receiveShadow = true;
  lockStatic(gateMesh);
  root.add(gateMesh);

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

  const wallPillarsMesh = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(0.28, 2.22, 0.28)),
    pbr.crStucco,
    pillarCoords.length
  );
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

  // 2 Mastros de Bandeira Oficiais (Brasil + Mato Grosso — tecido ondulado realista)
  const flagBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.16, 0.85)), pbr.concrete);
  flagBase.position.set(11.65, floorY + 0.08, -1.6);
  flagBase.receiveShadow = true;
  lockStatic(flagBase);
  root.add(flagBase);

  const flagW = 1.52;
  const flagH = 1.02;
  const flagClothGeo = trackGeo(new THREE.PlaneGeometry(flagW, flagH, 14, 6));
  const fPos = flagClothGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const lx = fPos.getX(i);
    const ly = fPos.getY(i);
    const u = (lx + flagW * 0.5) / flagW;
    const wave =
      Math.sin(u * Math.PI * 2.5 + ly * 1.4) * 0.095 * u +
      Math.cos(u * Math.PI * 4.2 - ly * 2.1) * 0.032 * u * u;
    const drape = -0.055 * u * u;
    fPos.setZ(i, wave);
    fPos.setY(i, ly + drape);
  }
  flagClothGeo.computeVertexNormals();

  const finialGeo = trackGeo(new THREE.SphereGeometry(0.068, 8, 8));
  [
    { x: 10.65, h: 6.35, mat: pbr.crFlagBrazil },
    { x: 12.65, h: 5.95, mat: pbr.crFlagMT },
  ].forEach((f) => {
    const pole = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.048, f.h, 8)),
      pbr.galvanized
    );
    pole.position.set(f.x, floorY + 0.16 + f.h * 0.5, -1.6);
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

  // Materiais auxiliares compartilhados entre veículos estacionados
  const darkGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161f2a,
      roughness: 0.16,
      metalness: 0.25,
      envMapIntensity: 0.75,
    })
  );
  const wheelTireMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1f2328, roughness: 0.88, metalness: 0.05 })
  );
  const lightbarRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9362b,
      emissive: 0x8a1812,
      emissiveIntensity: 0.45,
      roughness: 0.22,
    })
  );
  const lightbarBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x153a94,
      emissiveIntensity: 0.4,
      roughness: 0.22,
    })
  );

  // ===========================================================================
  // 2A. MÓDULO SISPEN — UNIDADE PRISIONAL (Admin + Complexo Traseiro + Viaturas)
  // ===========================================================================
  if (force === 'SISPEN') {
    const bW = 14.0;
    const bH = 4.35;
    const bD = 7.4;
    const bCx = 21.6;
    const bCz = -4.9;

    const adminMats: THREE.Material[] = [
      pbr.sispenFacadeSide,
      pbr.sispenFacadeSide,
      pbr.crStucco,
      pbr.crStucco,
      pbr.sispenFacadeFront,
      pbr.sispenFacadeSide,
    ];
    const admin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bW, bH, bD)), adminMats);
    admin.position.set(bCx, floorY + bH * 0.5, bCz);
    admin.castShadow = true;
    admin.receiveShadow = true;
    lockStatic(admin);
    root.add(admin);

    // Platibanda + cobertura metálica
    const parH = 0.4;
    const parT = 0.28;
    const parY = floorY + bH + parH * 0.5;
    [
      [bCx, bCz + bD * 0.5 - parT * 0.5, bW, parH, parT],
      [bCx, bCz - bD * 0.5 + parT * 0.5, bW, parH, parT],
      [bCx - bW * 0.5 + parT * 0.5, bCz, parT, parH, bD - parT * 2],
      [bCx + bW * 0.5 - parT * 0.5, bCz, parT, parH, bD - parT * 2],
    ].forEach(([px, pz, pw, ph, pd]) => {
      const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw, ph, pd)), pbr.crStucco);
      m.position.set(px, parY, pz);
      m.castShadow = true;
      m.receiveShadow = true;
      lockStatic(m);
      root.add(m);
    });

    const roof = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(bW - parT * 2, bD - parT * 2)),
      pbr.crMetalRoof
    );
    roof.rotation.x = -Math.PI / 2;
    roof.position.set(bCx, floorY + bH + 0.08, bCz);
    roof.receiveShadow = true;
    lockStatic(roof);
    root.add(roof);

    // Marquise frontal + 4 pilares + degrau
    const porchW = 5.4;
    const porchD = 2.15;
    const porchZ = bCz + bD * 0.5 + porchD * 0.5;
    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(porchW, 0.34, porchD)), pbr.crStucco);
    canopy.position.set(bCx, floorY + 3.12, porchZ);
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    lockStatic(canopy);
    root.add(canopy);

    const step = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(porchW + 0.25, 0.14, porchD + 0.2)),
      pbr.concrete
    );
    step.position.set(bCx, floorY + 0.07, porchZ);
    step.receiveShadow = true;
    lockStatic(step);
    root.add(step);

    const pilGeo = trackGeo(new THREE.BoxGeometry(0.24, 2.86, 0.24));
    [-2.35, -0.82, 0.82, 2.35].forEach((dx) => {
      const p = new THREE.Mesh(pilGeo, pbr.crStucco);
      p.position.set(bCx + dx, floorY + 1.57, porchZ + porchD * 0.5 - 0.18);
      p.castShadow = true;
      p.receiveShadow = true;
      lockStatic(p);
      root.add(p);
    });

    const bAo = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(bW + 1.4, bD + 1.4)), pbr.contactAORect);
    bAo.rotation.x = -Math.PI / 2;
    bAo.position.set(bCx, floorY + 0.008, bCz);
    bAo.renderOrder = 1;
    lockStatic(bAo);
    root.add(bAo);

    // Complexo Prisional Traseiro (muralha + concertina alphaTest + 4 torres de vigia InstancedMesh + 2 pavilhões)
    // Em BT ocupa toda a área aberta traseira; em MT/AT fica compacto sem invadir a avenida traseira (z = -19.5)
    const pBounds =
      tier === 'BT'
        ? { xMin: SISPEN_PRISON_BOUNDS.xMin + 1.0, xMax: SISPEN_PRISON_BOUNDS.xMax - 0.8, zMin: -33.6, zMax: -12.4 }
        : { xMin: 6.8, xMax: 29.6, zMin: -14.2, zMax: -10.3 };

    const pw = pBounds.xMax - pBounds.xMin;
    const pd = pBounds.zMax - pBounds.zMin;
    const pcx = (pBounds.xMin + pBounds.xMax) * 0.5;
    const pcz = (pBounds.zMin + pBounds.zMax) * 0.5;
    const prisonY = tier === 'BT' ? Math.max(0, getTerrainHeight(pcx, pcz)) + 0.07 : floorY;

    // Pátio de concreto interno da unidade prisional
    const prisonFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(pw, pd)), pbr.concrete);
    prisonFloor.rotation.x = -Math.PI / 2;
    prisonFloor.position.set(pcx, prisonY, pcz);
    prisonFloor.receiveShadow = true;
    lockStatic(prisonFloor);
    root.add(prisonFloor);

    // Muralha perimetral alta (4.8m em BT; 3.8m compacto em MT/AT) + concertina dupla alphaTest no topo
    const mH = tier === 'BT' ? 4.8 : 3.8;
    const mT = 0.42;
    const addPrisonWallSegment = (x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      const ang = Math.atan2(z2 - z1, x2 - x1);

      const wall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, mH, mT)), pbr.sispenPrisonWall);
      wall.position.set(mx, prisonY + mH * 0.5, mz);
      wall.rotation.y = -ang;
      wall.castShadow = true;
      wall.receiveShadow = true;
      lockStatic(wall);
      root.add(wall);

      // Concertina dupla em plano alphaTest (zero polígonos de arame)
      const cGeo = trackGeo(new THREE.PlaneGeometry(len, 0.72));
      const cUv = cGeo.attributes.uv;
      const reps = Math.max(1, len / 3.8);
      for (let i = 0; i < cUv.count; i++) {
        cUv.setX(i, cUv.getX(i) * reps);
      }
      const conc = new THREE.Mesh(cGeo, pbr.sispenConcertina);
      conc.position.set(mx, prisonY + mH + 0.34, mz);
      conc.rotation.y = -ang;
      conc.castShadow = false;
      lockStatic(conc);
      root.add(conc);
    };

    addPrisonWallSegment(pBounds.xMin, pBounds.zMin, pBounds.xMax, pBounds.zMin);
    addPrisonWallSegment(pBounds.xMin, pBounds.zMax, pBounds.xMax, pBounds.zMax);
    addPrisonWallSegment(pBounds.xMin, pBounds.zMin, pBounds.xMin, pBounds.zMax);
    addPrisonWallSegment(pBounds.xMax, pBounds.zMin, pBounds.xMax, pBounds.zMax);

    // Portão blindado metálico na muralha frontal voltada para o bloco administrativo
    const prisonGate = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.8, 3.6, 0.52)),
      pbr.darkSteel
    );
    prisonGate.position.set(pcx - 4.5, prisonY + 1.8, pBounds.zMax);
    prisonGate.receiveShadow = true;
    lockStatic(prisonGate);
    root.add(prisonGate);

    // 4 Torres de Vigia nos cantos da muralha via InstancedMesh (3 draw calls para todas as 4 torres!)
    const wtCorners: Array<[number, number]> = [
      [pBounds.xMin, pBounds.zMin],
      [pBounds.xMax, pBounds.zMin],
      [pBounds.xMin, pBounds.zMax],
      [pBounds.xMax, pBounds.zMax],
    ];
    const wtShaftH = mH + 1.1;
    const wtShaftMesh = new THREE.InstancedMesh(
      trackGeo(new THREE.BoxGeometry(1.15, wtShaftH, 1.15)),
      pbr.concreteDark,
      4
    );
    const wtCabinMesh = new THREE.InstancedMesh(
      trackGeo(new THREE.BoxGeometry(2.15, 2.05, 2.15)),
      pbr.sispenWatchtowerCabin,
      4
    );
    const wtRoofMesh = new THREE.InstancedMesh(
      trackGeo(new THREE.BoxGeometry(2.65, 0.24, 2.65)),
      pbr.concrete,
      4
    );
    wtShaftMesh.castShadow = true;
    wtCabinMesh.castShadow = true;
    wtShaftMesh.receiveShadow = true;
    wtCabinMesh.receiveShadow = true;

    wtCorners.forEach(([wx, wz], idx) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(wx, prisonY + wtShaftH * 0.5, wz);
      dummy.updateMatrix();
      wtShaftMesh.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(wx, prisonY + wtShaftH + 1.02, wz);
      dummy.updateMatrix();
      wtCabinMesh.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(wx, prisonY + wtShaftH + 2.16, wz);
      dummy.updateMatrix();
      wtRoofMesh.setMatrixAt(idx, dummy.matrix);
    });
    wtShaftMesh.computeBoundingSphere();
    wtCabinMesh.computeBoundingSphere();
    wtRoofMesh.computeBoundingSphere();
    lockStatic(wtShaftMesh);
    lockStatic(wtCabinMesh);
    lockStatic(wtRoofMesh);
    root.add(wtShaftMesh, wtCabinMesh, wtRoofMesh);

    // Posto interno da Polícia Penal.
    const postX = tier === 'BT' ? pBounds.xMax - 5.2 : pBounds.xMax - 2.5;
    const postZ = tier === 'BT' ? pcz - 1 : pcz;
    const postHeight = tier === 'BT' ? 3.4 : 2.7;
    const post = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(tier === 'BT' ? 6.8 : 3.4, postHeight, tier === 'BT' ? 11.4 : 2.8)),
      pbr.crStucco
    );
    post.position.set(postX, prisonY + postHeight * 0.5, postZ);
    post.castShadow = true;
    post.receiveShadow = true;
    lockStatic(post);
    root.add(post);
    fixedRadioAntenna = addFixedRadioTerminal(root, pbr, disposables, postX, prisonY, postZ, prisonY + postHeight);

    // 2 Pavilhões Internos em BoxGeometry cinza-claro com janelas gradeadas pintadas na textura
    if (tier === 'BT') {
      const pavMats: THREE.Material[] = [
        pbr.sispenPavilionWall,
        pbr.sispenPavilionWall,
        pbr.crMetalRoof,
        pbr.concrete,
        pbr.sispenPavilionWall,
        pbr.sispenPavilionWall,
      ];
      const pavGeo = trackGeo(new THREE.BoxGeometry(16.8, 5.4, 5.8));
      const pavAoGeo = trackGeo(new THREE.PlaneGeometry(18.0, 6.8));
      [-18.8, -26.8].forEach((pz) => {
        const pav = new THREE.Mesh(pavGeo, pavMats);
        pav.position.set(pcx - 1.2, prisonY + 2.7, pz);
        pav.castShadow = true;
        pav.receiveShadow = true;
        lockStatic(pav);
        root.add(pav);

        const pao = new THREE.Mesh(pavAoGeo, pbr.contactAORect);
        pao.rotation.x = -Math.PI / 2;
        pao.position.set(pcx - 1.2, prisonY + 0.015, pz);
        pao.renderOrder = 1;
        lockStatic(pao);
        root.add(pao);
      });

    }

    // 2 Viaturas POLÍCIA PENAL estacionadas no pátio frontal (< 260 tris cada)
    const darkRoofMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.56, metalness: 0.22 })
    );
    const bodyGeo = trackGeo(new THREE.BoxGeometry(1.9, 0.64, 4.75));
    const cabinGeo = trackGeo(new THREE.BoxGeometry(1.76, 0.64, 2.05));
    const bedGeo = trackGeo(new THREE.BoxGeometry(1.68, 0.08, 1.52));
    const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10));
    wheelGeo.rotateZ(Math.PI / 2);
    const barGeo = trackGeo(new THREE.BoxGeometry(0.52, 0.11, 0.22));
    const vShadowGeo = trackGeo(new THREE.PlaneGeometry(2.75, 5.45));

    const spBodyMats: THREE.Material[] = [
      pbr.sispenVtrSide,
      pbr.sispenVtrSide,
      darkRoofMat,
      pbr.darkSteel,
      pbr.sispenVtrFront,
      pbr.sispenVtrRear,
    ];
    const spCabinMats: THREE.Material[] = [
      pbr.sispenVtrSide,
      pbr.sispenVtrSide,
      darkRoofMat,
      pbr.darkSteel,
      darkGlassMat,
      darkGlassMat,
    ];

    const addSispenPickup = (px: number, pz: number, rotY: number) => {
      const vg = new THREE.Group();
      vg.position.set(px, floorY, pz);
      vg.rotation.y = rotY;

      const body = new THREE.Mesh(bodyGeo, spBodyMats);
      body.position.set(0, 0.64, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      lockStatic(body);
      vg.add(body);

      const cabin = new THREE.Mesh(cabinGeo, spCabinMats);
      cabin.position.set(0, 1.26, 0.16);
      cabin.castShadow = true;
      lockStatic(cabin);
      vg.add(cabin);

      const bed = new THREE.Mesh(bedGeo, pbr.darkSteel);
      bed.position.set(0, 0.96, -1.56);
      lockStatic(bed);
      vg.add(bed);

      const bL = new THREE.Mesh(barGeo, lightbarRedMat);
      bL.position.set(-0.26, 1.635, 0.36);
      lockStatic(bL);
      vg.add(bL);

      const bR = new THREE.Mesh(barGeo, lightbarBlueMat);
      bR.position.set(0.26, 1.635, 0.36);
      lockStatic(bR);
      vg.add(bR);

      [
        [-0.92, 1.44],
        [0.92, 1.44],
        [-0.92, -1.44],
        [0.92, -1.44],
      ].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(wheelGeo, wheelTireMat);
        w.position.set(wx, 0.36, wz);
        lockStatic(w);
        vg.add(w);
      });

      const sh = new THREE.Mesh(vShadowGeo, pbr.contactAORect);
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(0, 0.018, 0);
      sh.renderOrder = 2;
      lockStatic(sh);
      vg.add(sh);

      lockStatic(vg);
      root.add(vg);
    };

    addSispenPickup(22.4, 4.95, 0.05);
    addSispenPickup(25.9, 4.95, -0.04);
  }

  // ===========================================================================
  // 2B. MÓDULO CBMT — CORPO DE BOMBEIROS MILITAR (Quartel 3 Baias + ABT + UR)
  // ===========================================================================
  else {
    const bW = 14.6;
    const bH = 5.15;
    const bD = 7.8;
    const bCx = 21.5;
    const bCz = -4.9;
    const frontZ = bCz + bD * 0.5; // -1.0
    const backZ = bCz - bD * 0.5;  // -8.8

    const fireRedMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.48, metalness: 0.16 })
    );
    const bayDarkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.92, metalness: 0.02 })
    );

    // 1. Bloco superior (faixa vermelha CBMT + platibanda) cobrindo toda a largura acima das 3 baias
    const bayH = 3.35;
    const upperH = bH - bayH; // 1.80m
    const upperMats: THREE.Material[] = [
      pbr.cbmtFacadeSide,
      pbr.cbmtFacadeSide,
      pbr.crMetalRoof,
      bayDarkMat,
      pbr.cbmtFacadeFront,
      pbr.cbmtFacadeSide,
    ];
    // Ajusta UV da face frontal superior para exibir a faixa CBMT • CORPO DE BOMBEIROS nítida
    const upperGeo = trackGeo(new THREE.BoxGeometry(bW, upperH, bD));
    const uUv = upperGeo.attributes.uv;
    // Face +Z em BoxGeometry ocupa vértices 16..19: mapeia V para a faixa superior [0.68..1.0] da textura!
    for (let vi = 16; vi < 20; vi++) {
      const origV = uUv.getY(vi);
      uUv.setY(vi, 0.67 + origV * 0.33);
    }
    const upperBlock = new THREE.Mesh(upperGeo, upperMats);
    upperBlock.position.set(bCx, floorY + bayH + upperH * 0.5, bCz);
    upperBlock.castShadow = true;
    upperBlock.receiveShadow = true;
    lockStatic(upperBlock);
    root.add(upperBlock);

    // 2. Ala administrativa sólida à esquerda (largura 3.4m) + paredes traseira e lateral direita da garagem
    const officeW = 3.4;
    const officeX = bCx - bW * 0.5 + officeW * 0.5; // 15.9
    fixedRadioAntenna = addFixedRadioTerminal(root, pbr, disposables, officeX, floorY, bCz, floorY + bH);
    const officeGeo = trackGeo(new THREE.BoxGeometry(officeW, bayH, bD));
    const oUv = officeGeo.attributes.uv;
    for (let vi = 16; vi < 20; vi++) {
      const origU = oUv.getX(vi);
      const origV = oUv.getY(vi);
      oUv.setX(vi, origU * 0.22);
      oUv.setY(vi, origV * 0.66);
    }
    const officeBlock = new THREE.Mesh(officeGeo, [
      bayDarkMat,
      pbr.cbmtFacadeSide,
      pbr.crStucco,
      pbr.crStucco,
      pbr.cbmtFacadeFront,
      pbr.cbmtFacadeSide,
    ]);
    officeBlock.position.set(officeX, floorY + bayH * 0.5, bCz);
    officeBlock.castShadow = true;
    officeBlock.receiveShadow = true;
    lockStatic(officeBlock);
    root.add(officeBlock);

    // Parede traseira e lateral direita das 3 baias abertas (interior sombreado real!)
    const garageW = bW - officeW; // 11.2m
    const garageStartX = bCx - bW * 0.5 + officeW; // 17.6
    const backWall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(garageW, bayH, 0.32)),
      [pbr.cbmtFacadeSide, bayDarkMat, pbr.crStucco, pbr.crStucco, bayDarkMat, pbr.cbmtFacadeSide]
    );
    backWall.position.set(garageStartX + garageW * 0.5, floorY + bayH * 0.5, backZ + 0.16);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    lockStatic(backWall);
    root.add(backWall);

    const rightWall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, bayH, bD)),
      [pbr.cbmtFacadeSide, bayDarkMat, pbr.crStucco, pbr.crStucco, pbr.crStucco, pbr.crStucco]
    );
    rightWall.position.set(bCx + bW * 0.5 - 0.16, floorY + bayH * 0.5, bCz);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    lockStatic(rightWall);
    root.add(rightWall);

    // Piso contínuo interno das baias em concreto/paver sombreado
    const bayFloor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(garageW, bD)),
      pbr.concreteDark
    );
    bayFloor.rotation.x = -Math.PI / 2;
    bayFloor.position.set(garageStartX + garageW * 0.5, floorY + 0.015, bCz);
    bayFloor.receiveShadow = true;
    lockStatic(bayFloor);
    root.add(bayFloor);

    // 3 Vãos Frontais com Pilares Intermediários e Batentes Vermelhos (#b91c1c)
    const bayCount = 3;
    const baySpan = garageW / bayCount; // ~3.73m cada vão
    const pierGeo = trackGeo(new THREE.BoxGeometry(0.36, bayH, 0.42));
    for (let b = 0; b <= bayCount; b++) {
      const px = garageStartX + b * baySpan - (b === bayCount ? 0.18 : b === 0 ? -0.18 : 0);
      const pier = new THREE.Mesh(pierGeo, pbr.crStucco);
      pier.position.set(px, floorY + bayH * 0.5, frontZ - 0.21);
      pier.castShadow = true;
      pier.receiveShadow = true;
      lockStatic(pier);
      root.add(pier);

      // Moldura vermelha fina no batente frontal
      const trim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, bayH, 0.46)), fireRedMat);
      trim.position.set(px, floorY + bayH * 0.5, frontZ - 0.2);
      lockStatic(trim);
      root.add(trim);
    }

    // Verga vermelha contínua sobre as 3 baias
    const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(garageW, 0.22, 0.48)), fireRedMat);
    lintel.position.set(garageStartX + garageW * 0.5, floorY + bayH - 0.11, frontZ - 0.2);
    lockStatic(lintel);
    root.add(lintel);

    // Platibanda superior limpa
    const parH = 0.36;
    const parT = 0.28;
    const parY = floorY + bH + parH * 0.5;
    [
      [bCx, frontZ - parT * 0.5, bW, parH, parT],
      [bCx, backZ + parT * 0.5, bW, parH, parT],
      [bCx - bW * 0.5 + parT * 0.5, bCz, parT, parH, bD - parT * 2],
      [bCx + bW * 0.5 - parT * 0.5, bCz, parT, parH, bD - parT * 2],
    ].forEach(([px, pz, pw, ph, pd]) => {
      const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw, ph, pd)), pbr.crStucco);
      m.position.set(px, parY, pz);
      m.castShadow = true;
      lockStatic(m);
      root.add(m);
    });

    // 3. Frota Estacionada CBMT (< 260 tris por veículo, 100% blocos limpos + textura nítida)
    const truckWheelGeo = trackGeo(new THREE.CylinderGeometry(0.44, 0.44, 0.3, 10));
    truckWheelGeo.rotateZ(Math.PI / 2);
    const abtBodyGeo = trackGeo(new THREE.BoxGeometry(2.38, 2.28, 6.2));
    const abtLadderGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.16, 4.4));
    const abtBarGeo = trackGeo(new THREE.BoxGeometry(1.25, 0.14, 0.26));
    const abtShadowGeo = trackGeo(new THREE.PlaneGeometry(3.2, 6.9));
    const abtMats: THREE.Material[] = [
      pbr.cbmtAbtSide,
      pbr.cbmtAbtSide,
      fireRedMat,
      pbr.darkSteel,
      pbr.cbmtAbtFront,
      pbr.cbmtAbtRear,
    ];

    const addAbtTruck = (px: number, pz: number, rotY: number) => {
      const tg = new THREE.Group();
      tg.position.set(px, floorY, pz);
      tg.rotation.y = rotY;

      const body = new THREE.Mesh(abtBodyGeo, abtMats);
      body.position.set(0, 1.54, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      lockStatic(body);
      tg.add(body);

      const ladder = new THREE.Mesh(abtLadderGeo, pbr.galvanized);
      ladder.position.set(0.38, 2.76, -0.4);
      lockStatic(ladder);
      tg.add(ladder);

      const lightBar = new THREE.Mesh(abtBarGeo, lightbarRedMat);
      lightBar.position.set(0, 2.75, 2.55);
      lockStatic(lightBar);
      tg.add(lightBar);

      [
        [-1.12, 2.05],
        [1.12, 2.05],
        [-1.12, -1.85],
        [1.12, -1.85],
      ].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(truckWheelGeo, wheelTireMat);
        w.position.set(wx, 0.44, wz);
        lockStatic(w);
        tg.add(w);
      });

      const sh = new THREE.Mesh(abtShadowGeo, pbr.contactAORect);
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(0, 0.02, 0);
      sh.renderOrder = 2;
      lockStatic(sh);
      tg.add(sh);

      lockStatic(tg);
      root.add(tg);
    };

    // 1 ABT estacionado em destaque no pátio + 1 ABT pronto na Baia 1
    addAbtTruck(23.2, 4.35, -0.34);
    addAbtTruck(garageStartX + baySpan * 0.5, -3.5, 0.0);

    // 1 Unidade de Resgate / Ambulância branca na Baia 2 (apontando para fora do vão)
    const ambWhiteMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf3f5f8, roughness: 0.44, metalness: 0.16 })
    );
    const ambGeo = trackGeo(new THREE.BoxGeometry(2.08, 1.98, 5.15));
    const ambWheelGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10));
    ambWheelGeo.rotateZ(Math.PI / 2);
    const ambMats: THREE.Material[] = [
      pbr.cbmtAmbulanceSide,
      pbr.cbmtAmbulanceSide,
      ambWhiteMat,
      pbr.darkSteel,
      pbr.cbmtAmbulanceFront,
      pbr.cbmtAmbulanceSide,
    ];
    const ambGroup = new THREE.Group();
    ambGroup.position.set(garageStartX + baySpan * 1.5, floorY, -2.55);

    const ambBody = new THREE.Mesh(ambGeo, ambMats);
    ambBody.position.set(0, 1.34, 0);
    ambBody.castShadow = true;
    ambBody.receiveShadow = true;
    lockStatic(ambBody);
    ambGroup.add(ambBody);

    const ambBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.12, 0.24)), lightbarRedMat);
    ambBar.position.set(0, 2.38, 1.9);
    lockStatic(ambBar);
    ambGroup.add(ambBar);

    [
      [-0.98, 1.55],
      [0.98, 1.55],
      [-0.98, -1.55],
      [0.98, -1.55],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(ambWheelGeo, wheelTireMat);
      w.position.set(wx, 0.36, wz);
      lockStatic(w);
      ambGroup.add(w);
    });

    const ambSh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.8, 5.7)), pbr.contactAORect);
    ambSh.rotation.x = -Math.PI / 2;
    ambSh.position.set(0, 0.02, 0);
    ambSh.renderOrder = 2;
    lockStatic(ambSh);
    ambGroup.add(ambSh);

    lockStatic(ambGroup);
    root.add(ambGroup);
  }

  lockStatic(root);

  return {
    group: root,
    fixedRadioAntenna,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
