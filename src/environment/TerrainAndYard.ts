import * as THREE from 'three';
import { PBRLibrary, createCable, createStrut } from '../materials/pbrLibrary';

export const COMPOUND_BOUNDS = {
  xMin: -14.6,
  xMax: 9.8,
  zMin: -9.2,
  zMax: 9.2,
};

export const REMOTE_TOWER_POS = new THREE.Vector3(145, 0, 14);

/**
 * Função determinística de elevação do terreno:
 * - Platô plano no perímetro da estação (raio ~17m)
 * - Colinas suaves e morros naturais no horizonte
 * - Elevação dedicada ao leste (+X) para a torre ERB remota do Rádio Enlace
 */
export function getTerrainHeight(x: number, z: number): number {
  const dist = Math.hypot(x + 2.0, z);
  const flatFactor = THREE.MathUtils.smoothstep(dist, 16.5, 40.0);

  const macroHills =
    Math.sin(x * 0.019 + 0.4) * Math.cos(z * 0.017 - 0.3) * 9.5 +
    Math.cos((x - z) * 0.013) * 5.2;
  const mesoUndulation =
    Math.sin(x * 0.048 + 1.1) * Math.sin(z * 0.044 + 0.7) * 2.4 +
    Math.sin(x * 0.092) * Math.cos(z * 0.088) * 0.65;

  // Cadeia de morros distantes para profundidade natural de horizonte
  const horizonRing = THREE.MathUtils.smoothstep(dist, 85, 175) * 12.0;
  const ridgeMod = 0.55 + 0.45 * Math.sin(Math.atan2(z, x) * 5.0 + 0.9);

  // Colina leste da ERB remota
  const remoteDist = Math.hypot(x - REMOTE_TOWER_POS.x, z - REMOTE_TOWER_POS.z);
  const remoteHill = Math.pow(Math.max(0, 1 - remoteDist / 52), 1.6) * 16.0;

  return (macroHills + mesoUndulation) * flatFactor + horizonRing * ridgeMod + remoteHill;
}

/**
 * Centro da estrada de terra saindo do portão frontal (+Z) em curva orgânica.
 */
export function getDirtRoadCenterX(z: number): number {
  return -2.2 + Math.sin((z - 9.2) * 0.032) * 7.5 + Math.sin((z - 9.2) * 0.014) * 3.5;
}

export interface EnvironmentBuildResult {
  group: THREE.Group;
  remoteBeacon: THREE.Mesh;
  remoteDishTarget: THREE.Vector3;
}

export function buildTerrainAndYard(pbr: PBRLibrary): EnvironmentBuildResult {
  const root = new THREE.Group();
  root.name = 'EnvironmentTerrainAndYard';

  // ===========================================================================
  // 1. TERRENO RURAL LEVE COM TEXTURA PNG DE GRAMA + RELEVO SUAVE
  // ===========================================================================
  const terrainSize = 380;
  const segs = 64;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const colPasture = new THREE.Color(0x637b3d);
  const colCerrado = new THREE.Color(0x9a8f52);
  const colDryPatch = new THREE.Color(0xb19c5e);
  const colDirtEdge = new THREE.Color(0x7c6445);
  const colDirtRoad = new THREE.Color(0x9b6d48);
  const colWheelRut = new THREE.Color(0x785035);
  const colDistantHill = new THREE.Color(0x526b3e);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    let y = getTerrainHeight(x, z);

    // Leve depressão nos trilhos da estrada de terra
    const roadX = getDirtRoadCenterX(z);
    const dxRoad = Math.abs(x - roadX);
    const onRoadZ = z > COMPOUND_BOUNDS.zMax + 0.5;
    if (onRoadZ && dxRoad < 3.6) {
      const rut = Math.exp(-Math.pow((dxRoad - 1.05) / 0.42, 2));
      y -= rut * 0.09 * THREE.MathUtils.smoothstep(z, 9.5, 14.0);
    }
    pos.setY(i, y);

    // Mistura orgânica de pasto oliva, manchas suaves de relva seca e trilhas de terra batida
    const nMacro = 0.5 + 0.5 * Math.sin(x * 0.036 + 0.5) * Math.cos(z * 0.032 - 0.8);
    const nMeso = 0.5 + 0.5 * Math.sin((x + z) * 0.085) * Math.cos((x - z) * 0.075);
    const dryMask = THREE.MathUtils.smoothstep(nMacro * 0.65 + nMeso * 0.35, 0.45, 0.82);
    tmp.copy(colPasture).lerp(colCerrado, nMacro * 0.58 + nMeso * 0.2);
    tmp.lerp(colDryPatch, dryMask * 0.42);

    // Trilho secundário sutil de serviço contornando a lateral oeste do terreno
    const serviceTrackDist = Math.abs(x - (-17.5 + Math.sin(z * 0.08) * 1.8));
    if (z > -8 && z < 18 && serviceTrackDist < 1.9) {
      const tr = (1 - THREE.MathUtils.smoothstep(serviceTrackDist, 0.6, 1.9)) * 0.45;
      tmp.lerp(colDirtEdge, tr);
    }

    // Faixa suave de terra batida e sombra de contacto à volta do perímetro exterior da mureta
    const distYard = Math.max(
      0,
      Math.max(COMPOUND_BOUNDS.xMin - x, x - COMPOUND_BOUNDS.xMax),
      Math.max(COMPOUND_BOUNDS.zMin - z, z - COMPOUND_BOUNDS.zMax)
    );
    if (distYard < 4.2) {
      const edgeBlend = 1 - THREE.MathUtils.smoothstep(distYard, 0.2, 4.2);
      tmp.lerp(colDirtEdge, edgeBlend * 0.68);
    }

    // Estrada de terra com marcas de pneu e faixa central de mato ralo
    if (onRoadZ && dxRoad < 4.2) {
      const roadFade = 1 - THREE.MathUtils.smoothstep(dxRoad, 2.0, 4.2);
      const startFade = THREE.MathUtils.smoothstep(z, 9.2, 11.2);
      const blend = roadFade * startFade;
      tmp.lerp(colDirtRoad, blend * 0.9);

      const rutMask = Math.exp(-Math.pow((dxRoad - 1.05) / 0.55, 2));
      tmp.lerp(colWheelRut, rutMask * startFade * 0.45);

      // Faixa sutil de capim no meio da estrada de terra
      const centerGrass = Math.exp(-Math.pow(dxRoad / 0.45, 2));
      tmp.lerp(colCerrado, centerGrass * startFade * 0.35);
    }

    // Colinas distantes levemente mais frias/escuras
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
  // 2. PÁTIO DE BRITA + MURETA PERIMETRAL DE CONCRETO + RAMPA DE ACESSO
  // ===========================================================================
  const yardW = COMPOUND_BOUNDS.xMax - COMPOUND_BOUNDS.xMin;
  const yardD = COMPOUND_BOUNDS.zMax - COMPOUND_BOUNDS.zMin;
  const yardCenterX = (COMPOUND_BOUNDS.xMin + COMPOUND_BOUNDS.xMax) * 0.5;
  const yardCenterZ = (COMPOUND_BOUNDS.zMin + COMPOUND_BOUNDS.zMax) * 0.5;

  // Piso único ultra-leve do pátio da torre (2 triângulos + textura PNG limpa com imperfeições sutis)
  const gravelBed = new THREE.Mesh(new THREE.PlaneGeometry(yardW, yardD), pbr.gravel);
  gravelBed.rotation.x = -Math.PI / 2;
  gravelBed.position.set(yardCenterX, 0.12, yardCenterZ);
  gravelBed.receiveShadow = true;
  root.add(gravelBed);

  // Mureta de concreto ao redor do perímetro (abertura no portão frontal)
  const curbH = 0.34;
  const curbT = 0.24;
  const addCurb = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(z2 - z1, x2 - x1);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(len, curbH, curbT), pbr.concrete);
    curb.position.set((x1 + x2) * 0.5, curbH * 0.5 - 0.02, (z1 + z2) * 0.5);
    curb.rotation.y = -angle;
    curb.castShadow = true;
    curb.receiveShadow = true;
    root.add(curb);

    // Pingadeira/chapim sutil no topo da mureta
    const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.04, curbT + 0.06), pbr.concreteDark);
    cap.position.set((x1 + x2) * 0.5, curbH - 0.01, (z1 + z2) * 0.5);
    cap.rotation.y = -angle;
    cap.receiveShadow = true;
    root.add(cap);
  };

  const gateLeftX = -4.6;
  const gateRightX = 0.2;
  addCurb(COMPOUND_BOUNDS.xMin, COMPOUND_BOUNDS.zMin, COMPOUND_BOUNDS.xMax, COMPOUND_BOUNDS.zMin);
  addCurb(COMPOUND_BOUNDS.xMin, COMPOUND_BOUNDS.zMin, COMPOUND_BOUNDS.xMin, COMPOUND_BOUNDS.zMax);
  addCurb(COMPOUND_BOUNDS.xMax, COMPOUND_BOUNDS.zMin, COMPOUND_BOUNDS.xMax, COMPOUND_BOUNDS.zMax);
  addCurb(COMPOUND_BOUNDS.xMin, COMPOUND_BOUNDS.zMax, gateLeftX, COMPOUND_BOUNDS.zMax);
  addCurb(gateRightX, COMPOUND_BOUNDS.zMax, COMPOUND_BOUNDS.xMax, COMPOUND_BOUNDS.zMax);

  // Soleira/rampa de concreto no portão ligando o pátio de brita à estrada de terra
  const apron = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.14, 2.2), pbr.concrete);
  apron.position.set((gateLeftX + gateRightX) * 0.5, 0.05, COMPOUND_BOUNDS.zMax + 0.65);
  apron.receiveShadow = true;
  root.add(apron);

  // ===========================================================================
  // 2b. AMBIENT OCCLUSION PINTADO (Sombra de contacto sob abrigo, degraus, torre e muretas)
  //     + Faixa exterior suave de terra batida abraçando o lado de fora da mureta
  // ===========================================================================
  const aoY = 0.125; // Logo acima do topo da brita (0.12)
  const addRectAO = (x: number, z: number, w: number, d: number, y = aoY) => {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(w, d), pbr.contactAORect);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(x, y, z);
    decal.renderOrder = 1;
    root.add(decal);
  };

  // AO sob o Abrigo Técnico (04) e seus degraus frontais
  addRectAO(-7.25, 0.0, 7.2, 5.0);
  addRectAO(-7.2, 2.08, 2.35, 1.45);
  // AO sob o bloco e sapatas da Torre (06)
  addRectAO(0.0, 0.0, 8.2, 8.2);
  // AO sob as sapatas da ponte de cabos
  addRectAO(-1.9, 0.0, 0.85, 1.65);
  addRectAO(-3.45, 0.0, 0.85, 1.65);

  // AO encostado às 4 muretas internas (assenta o perímetro da brita)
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

  const innerDepth = 0.85;
  addEdgeStrip(yardCenterX, COMPOUND_BOUNDS.zMin + innerDepth * 0.5 + 0.08, yardW - 0.2, innerDepth, 0, pbr.contactAOEdge, aoY);
  addEdgeStrip(yardCenterX, COMPOUND_BOUNDS.zMax - innerDepth * 0.5 - 0.08, yardW - 0.2, innerDepth, Math.PI, pbr.contactAOEdge, aoY);
  addEdgeStrip(COMPOUND_BOUNDS.xMin + innerDepth * 0.5 + 0.08, yardCenterZ, yardD - 0.2, innerDepth, Math.PI / 2, pbr.contactAOEdge, aoY);
  addEdgeStrip(COMPOUND_BOUNDS.xMax - innerDepth * 0.5 - 0.08, yardCenterZ, yardD - 0.2, innerDepth, -Math.PI / 2, pbr.contactAOEdge, aoY);

  // Faixa externa suave de terra batida e sombra de contacto contornando fora da mureta
  const outerDirtW = 1.65;
  const outerY = 0.025;
  addEdgeStrip(yardCenterX, COMPOUND_BOUNDS.zMin - outerDirtW * 0.5 - 0.06, yardW + outerDirtW, outerDirtW, Math.PI, pbr.exteriorDirtEdge, outerY);
  addEdgeStrip(COMPOUND_BOUNDS.xMin - outerDirtW * 0.5 - 0.06, yardCenterZ, yardD + outerDirtW, outerDirtW, -Math.PI / 2, pbr.exteriorDirtEdge, outerY);
  addEdgeStrip(COMPOUND_BOUNDS.xMax + outerDirtW * 0.5 + 0.06, yardCenterZ, yardD + outerDirtW, outerDirtW, Math.PI / 2, pbr.exteriorDirtEdge, outerY);
  // Lado frontal dividido nos dois lados do portão
  const frontLeftLen = gateLeftX - COMPOUND_BOUNDS.xMin;
  addEdgeStrip(COMPOUND_BOUNDS.xMin + frontLeftLen * 0.5, COMPOUND_BOUNDS.zMax + outerDirtW * 0.5 + 0.06, frontLeftLen + 0.4, outerDirtW, 0, pbr.exteriorDirtEdge, outerY);
  const frontRightLen = COMPOUND_BOUNDS.xMax - gateRightX;
  addEdgeStrip(gateRightX + frontRightLen * 0.5, COMPOUND_BOUNDS.zMax + outerDirtW * 0.5 + 0.06, frontRightLen + 0.4, outerDirtW, 0, pbr.exteriorDirtEdge, outerY);

  // ===========================================================================
  // 3. CERCADO DE ALAMBRADO COM MOURÕES, BRAÇOS EM Y E CONCERTINA METÁLICA
  // ===========================================================================
  const fenceGroup = new THREE.Group();
  const fenceH = 2.35;
  const fenceBaseY = curbH - 0.02;

  // InstancedMesh de espirais de concertina metálica ao longo de todo o topo do cercado
  const concertinaCoilMatrices: THREE.Matrix4[] = [];
  const coilDummy = new THREE.Object3D();

  const addFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const angle = Math.atan2(z2 - z1, x2 - x1);

    // Tela de alambrado
    const meshPanel = new THREE.Mesh(new THREE.PlaneGeometry(len, fenceH), pbr.chainLink);
    meshPanel.position.set(midX, fenceBaseY + fenceH * 0.5, midZ);
    meshPanel.rotation.y = -angle;
    fenceGroup.add(meshPanel);

    // Barras horizontais superior e intermediária
    const pStart = new THREE.Vector3(x1, fenceBaseY + fenceH, z1);
    const pEnd = new THREE.Vector3(x2, fenceBaseY + fenceH, z2);
    fenceGroup.add(createStrut(pStart, pEnd, 0.024, pbr.galvanized, 6));

    // Mourões com braço inclinado para concertina
    const steps = Math.max(2, Math.round(len / 3.1));
    const dirX = (x2 - x1) / len;
    const dirZ = (z2 - z1) / len;
    const outX = -dirZ;
    const outZ = dirX;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = THREE.MathUtils.lerp(x1, x2, t);
      const pz = THREE.MathUtils.lerp(z1, z2, t);

      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.052, fenceH + 0.12, 8),
        pbr.galvanized
      );
      post.position.set(px, fenceBaseY + (fenceH + 0.12) * 0.5, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      fenceGroup.add(post);

      // Braço em Y superior para sustentar concertina
      const topPt = new THREE.Vector3(px, fenceBaseY + fenceH + 0.06, pz);
      const armA = new THREE.Vector3(px + outX * 0.24, fenceBaseY + fenceH + 0.44, pz + outZ * 0.24);
      const armB = new THREE.Vector3(px - outX * 0.2, fenceBaseY + fenceH + 0.42, pz - outZ * 0.2);
      fenceGroup.add(createStrut(topPt, armA, 0.022, pbr.galvanized, 6));
      fenceGroup.add(createStrut(topPt, armB, 0.022, pbr.galvanized, 6));
    }

    // Espirais de concertina (otimizadas para leveza)
    const coilStep = 0.38;
    const coilCount = Math.floor(len / coilStep);
    for (let c = 0; c < coilCount; c++) {
      const distAlong = (c + 0.5) * coilStep;
      const cx = x1 + dirX * distAlong;
      const cz = z1 + dirZ * distAlong;
      coilDummy.position.set(cx, fenceBaseY + fenceH + 0.26, cz);
      coilDummy.rotation.set(0.22, -angle + Math.PI / 2 + (c % 2 === 0 ? 0.28 : -0.28), 0.15);
      coilDummy.scale.set(1, 1, 1);
      coilDummy.updateMatrix();
      concertinaCoilMatrices.push(coilDummy.matrix.clone());
    }
  };

  addFenceSpan(COMPOUND_BOUNDS.xMin, COMPOUND_BOUNDS.zMin, COMPOUND_BOUNDS.xMax, COMPOUND_BOUNDS.zMin);
  addFenceSpan(COMPOUND_BOUNDS.xMin, COMPOUND_BOUNDS.zMin, COMPOUND_BOUNDS.xMin, COMPOUND_BOUNDS.zMax);
  addFenceSpan(COMPOUND_BOUNDS.xMax, COMPOUND_BOUNDS.zMin, COMPOUND_BOUNDS.xMax, COMPOUND_BOUNDS.zMax);
  addFenceSpan(COMPOUND_BOUNDS.xMin, COMPOUND_BOUNDS.zMax, gateLeftX, COMPOUND_BOUNDS.zMax);
  addFenceSpan(gateRightX, COMPOUND_BOUNDS.zMax, COMPOUND_BOUNDS.xMax, COMPOUND_BOUNDS.zMax);

  // InstancedMesh único para toda a concertina metálica
  const coilGeo = new THREE.TorusGeometry(0.22, 0.011, 4, 10);
  const concertinaMesh = new THREE.InstancedMesh(
    coilGeo,
    pbr.concertinaSteel,
    concertinaCoilMatrices.length
  );
  concertinaCoilMatrices.forEach((mat, idx) => concertinaMesh.setMatrixAt(idx, mat));
  concertinaMesh.castShadow = false;
  fenceGroup.add(concertinaMesh);

  // Portão duplo estruturado em aço galvanizado (entreaberto convidativamente)
  const buildGateLeaf = (hingeX: number, dir: 1 | -1, openAngle: number) => {
    const leafW = 2.34;
    const leafH = 2.25;
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, fenceBaseY - 0.18, COMPOUND_BOUNDS.zMax);
    pivot.rotation.y = openAngle;

    const meshPanel = new THREE.Mesh(new THREE.PlaneGeometry(leafW, leafH), pbr.chainLink);
    meshPanel.position.set(dir * leafW * 0.5, leafH * 0.5, 0);
    pivot.add(meshPanel);

    // Moldura tubular do portão + diagonal de reforço
    const corners = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(dir * leafW, 0, 0),
      new THREE.Vector3(dir * leafW, leafH, 0),
      new THREE.Vector3(0, leafH, 0),
    ];
    pivot.add(createStrut(corners[0], corners[1], 0.032, pbr.galvanized, 6));
    pivot.add(createStrut(corners[1], corners[2], 0.032, pbr.galvanized, 6));
    pivot.add(createStrut(corners[2], corners[3], 0.032, pbr.galvanized, 6));
    pivot.add(createStrut(corners[3], corners[0], 0.032, pbr.galvanized, 6));
    pivot.add(createStrut(corners[0], corners[2], 0.022, pbr.galvanized, 6));

    fenceGroup.add(pivot);
  };

  buildGateLeaf(gateLeftX, 1, 0.36);
  buildGateLeaf(gateRightX, -1, -0.22);
  root.add(fenceGroup);

  // ===========================================================================
  // 4. POSTES DE ENTRADA DE ENERGIA, TRANSFORMADOR E CABOS AÉREOS
  // ===========================================================================
  const poleCoords = [
    new THREE.Vector3(-17.8, 0, 12.2),
    new THREE.Vector3(-34.5, 0, 25.0),
    new THREE.Vector3(-55.0, 0, 41.0),
  ];

  // Ponto de ancoragem do ramal de entrada no abrigo (-9.95, 3.85, 0.85)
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

    // Cruzeta + mãos-francesas galvanizadas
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

    // Transformador de distribuição no poste mais próximo da estação
    if (idx === 0) {
      const txGroup = new THREE.Group();
      txGroup.position.set(p.x + 0.42, py + 6.3, p.z - 0.15);
      const txTank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.92, 14),
        pbr.cabinetGray
      );
      txTank.castShadow = true;
      txGroup.add(txTank);
      const txCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.35, 0.08, 14),
        pbr.darkSteel
      );
      txCap.position.y = 0.48;
      txGroup.add(txCap);
      [-0.14, 0.14].forEach((bx) => {
        const bushing = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.05, 0.24, 8),
          pbr.ceramicInsulator
        );
        bushing.position.set(bx, 0.62, 0);
        txGroup.add(bushing);
      });
      root.add(txGroup);
    }

    // 3 cabos aéreos em catenária natural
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

  // ===========================================================================
  // 5. TORRE ERB REMOTA NO HORIZONTE LESTE (ALVO VISUAL DO RÁDIO ENLACE 05)
  // ===========================================================================
  const rx = REMOTE_TOWER_POS.x;
  const rz = REMOTE_TOWER_POS.z;
  const ry = getTerrainHeight(rx, rz);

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

  // Parabólica receptora voltada para nossa SBS (-X)
  const remoteDish = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.9, 0.35, 16),
    pbr.radomeWhite
  );
  remoteDish.rotation.z = Math.PI / 2;
  remoteDish.position.set(-1.1, 21.5, 0);
  remoteGroup.add(remoteDish);

  // Pequeno abrigo junto à torre remota
  const remoteCab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.5, 2.6), pbr.corrugatedShelter);
  remoteCab.position.set(-4.2, 1.25, 0);
  remoteGroup.add(remoteCab);

  // Luz balizadora aeronáutica remota
  const remoteBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 10, 10),
    pbr.beaconRed.clone()
  );
  remoteBeacon.position.y = rtH + 0.65;
  remoteGroup.add(remoteBeacon);

  root.add(remoteGroup);

  return {
    group: root,
    remoteBeacon,
    remoteDishTarget: new THREE.Vector3(rx - 1.1, ry + 21.5, rz),
  };
}
