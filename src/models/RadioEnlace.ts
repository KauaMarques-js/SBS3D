import * as THREE from 'three';
import { PBRLibrary, createCable, createStrut } from '../materials/pbrLibrary';
import {
  TOWER_LINK_MOUNT_Y,
  TOWER_TRAY_X,
  getTowerHalfWidthAtY,
} from './TorreTransmissao';

/**
 * [05] RÁDIO ENLACE
 * Antena parabólica aberta de micro-ondas fiel às referências reais:
 * - Refletor parabólico côncavo metálico em alumínio cinza-claro fosco (parede dupla sólida em 360°)
 * - Alimentador central (feed horn / guia de onda) projetado no foco da parábola + 3 hastes tripé finas
 * - Caixa transceptora traseira (ODU) e suporte de ajuste fino de azimute/elevação
 * - Montada em trecho livre acima do guarda-corpo da plataforma intermediária, sem clipping
 */
export function buildRadioEnlace(pbr: PBRLibrary, remoteTarget: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Equipment_05_RadioEnlace';

  const mountY = TOWER_LINK_MOUNT_Y;
  const towerEdgeX = getTowerHalfWidthAtY(mountY);
  const mastX = towerEdgeX + 0.56;
  const mountZ = 0.28;

  const dishRadius = 0.56; // Diâmetro 1.12m proporcional à torre alargada
  const radialSegs = 24;

  // Materiais metálicos foscamente anodizados (zero aspecto de luminária branca!)
  const dishMetalMat = new THREE.MeshStandardMaterial({
    color: 0xbec5cd,
    roughness: 0.46,
    metalness: 0.48,
    side: THREE.DoubleSide,
  });

  const rimMetalMat = new THREE.MeshStandardMaterial({
    color: 0x56606b,
    roughness: 0.54,
    metalness: 0.52,
  });

  const feedCapMat = new THREE.MeshStandardMaterial({
    color: 0xd0d5dc,
    roughness: 0.5,
    metalness: 0.12,
  });

  // ---------------------------------------------------------------------------
  // 1. Suporte Lateral Afastado + Duas Abraçadeiras Horizontais na Perna da Torre
  // ---------------------------------------------------------------------------
  const armOffsets = [0.42, -0.42];
  armOffsets.forEach((dy) => {
    const y = mountY + dy;
    const edgeAtY = getTowerHalfWidthAtY(y);
    group.add(
      createStrut(
        new THREE.Vector3(edgeAtY - 0.05, y, mountZ),
        new THREE.Vector3(mastX, y, mountZ),
        0.03,
        pbr.galvanized,
        8
      )
    );

    const towerClamp = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.14), pbr.darkSteel);
    towerClamp.position.set(edgeAtY, y, mountZ);
    group.add(towerClamp);

    const mastClamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, 0.085, 10),
      pbr.darkSteel
    );
    mastClamp.position.set(mastX, y, mountZ);
    group.add(mastClamp);
  });

  // Mastro metálico vertical lateral
  const pipeMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 1.32, 10),
    pbr.galvanized
  );
  pipeMast.position.set(mastX, mountY, mountZ);
  pipeMast.castShadow = true;
  group.add(pipeMast);

  // ---------------------------------------------------------------------------
  // 2. Conjunto da Antena Parabólica Côncava (+Z local aponta à torre remota)
  // ---------------------------------------------------------------------------
  const dishPivot = new THREE.Group();
  dishPivot.position.set(mastX + 0.28, mountY, mountZ);
  dishPivot.lookAt(remoteTarget);

  // 2a. Suporte traseiro de ajuste (azimute/elevação) e caixa transceptora ODU (-Z)
  const clampCollar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.14), pbr.galvanized);
  clampCollar.position.set(0, 0, -0.22);
  clampCollar.castShadow = true;
  dishPivot.add(clampCollar);

  // Caixa do rádio (ODU) acoplada atrás do refletor
  const oduHousing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.14), dishMetalMat);
  oduHousing.position.set(0, -0.02, -0.11);
  oduHousing.castShadow = true;
  dishPivot.add(oduHousing);

  // Anel estrutural traseiro de reforço no dorso do prato
  const rearRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 6, 18), rimMetalMat);
  rearRing.position.z = -0.01;
  dishPivot.add(rearRing);

  // Fuso fino de ajuste de elevação (traseiro)
  const elevRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6),
    pbr.chromeFastener
  );
  elevRod.rotation.x = Math.PI * 0.32;
  elevRod.position.set(0, 0.2, -0.12);
  dishPivot.add(elevRod);

  // Haste fina de ajuste fino de azimute (traseira)
  const azimRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.38, 6),
    pbr.chromeFastener
  );
  azimRod.rotation.z = Math.PI / 2;
  azimRod.rotation.y = 0.28;
  azimRod.position.set(-0.22, -0.12, -0.16);
  dishPivot.add(azimRod);

  // 2b. Refletor Parabólico Côncavo Sólido (parede dupla contínua: frente côncava + borda + dorso convexo)
  // Nota: LatheGeometry gira em torno de +Y; após rotateX(+PI/2), +Y vira +Z (frente)
  const dishProfile: THREE.Vector2[] = [];
  const steps = 8;
  // Face frontal côncava: centro em z = +0.02 -> borda em z = +0.24
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = Math.max(0.002, t * dishRadius);
    const z = 0.02 + t * t * 0.22;
    dishProfile.push(new THREE.Vector2(r, z));
  }
  // Borda dobrada (lábio estrutural da antena)
  dishProfile.push(new THREE.Vector2(dishRadius + 0.012, 0.232));
  dishProfile.push(new THREE.Vector2(dishRadius, 0.214));
  // Face traseira convexa retornando ao cubo central em z = -0.015
  for (let i = steps - 1; i >= 0; i--) {
    const t = i / steps;
    const r = Math.max(0.002, t * dishRadius);
    const z = -0.015 + t * t * 0.225;
    dishProfile.push(new THREE.Vector2(r, z));
  }

  const dishGeo = new THREE.LatheGeometry(dishProfile, radialSegs);
  dishGeo.rotateX(Math.PI / 2);
  dishGeo.computeVertexNormals();
  const dishMesh = new THREE.Mesh(dishGeo, dishMetalMat);
  dishMesh.castShadow = true;
  dishMesh.receiveShadow = true;
  dishPivot.add(dishMesh);

  // Rebordo metálico escuro fino na borda da parábola
  const rimTorus = new THREE.Mesh(
    new THREE.TorusGeometry(dishRadius + 0.006, 0.013, 8, radialSegs),
    rimMetalMat
  );
  rimTorus.position.z = 0.232;
  dishPivot.add(rimTorus);

  // 2c. Alimentador Central (Feed Horn / Guia de Onda) + 3 Hastes Tripé no Foco da Parábola
  const centerHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.09, 0.036, 14),
    pbr.darkSteel
  );
  centerHub.rotation.x = Math.PI / 2;
  centerHub.position.z = 0.036;
  dishPivot.add(centerHub);

  // Haste central do guia de onda projetando-se para a frente até o foco (z = 0.40)
  const feedStalk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.026, 0.35, 10),
    pbr.galvanized
  );
  feedStalk.rotation.x = Math.PI / 2;
  feedStalk.position.z = 0.21;
  feedStalk.castShadow = true;
  dishPivot.add(feedStalk);

  // Cabeçote alimentador (feed horn / sub-refletor) no foco da antena
  const feedCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.034, 0.065, 14),
    pbr.darkSteel
  );
  feedCollar.rotation.x = Math.PI / 2;
  feedCollar.position.z = 0.39;
  feedCollar.castShadow = true;
  dishPivot.add(feedCollar);

  const feedCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.056, 0.046, 14),
    feedCapMat
  );
  feedCap.rotation.x = Math.PI / 2;
  feedCap.position.z = 0.442;
  dishPivot.add(feedCap);

  // 3 hastes tripé finas ligando a borda interna do prato ao colar do alimentador
  for (let s = 0; s < 3; s++) {
    const ang = (s / 3) * Math.PI * 2 + Math.PI / 6;
    const baseR = dishRadius * 0.8;
    const baseZ = 0.02 + Math.pow(baseR / dishRadius, 2) * 0.22;
    const startPt = new THREE.Vector3(Math.cos(ang) * baseR, Math.sin(ang) * baseR, baseZ);
    const endPt = new THREE.Vector3(Math.cos(ang) * 0.042, Math.sin(ang) * 0.042, 0.375);
    dishPivot.add(createStrut(startPt, endPt, 0.0085, pbr.galvanized, 6));
  }

  group.add(dishPivot);

  // ---------------------------------------------------------------------------
  // 3. Cabo coaxial / guia de onda da caixa traseira (ODU) ao esteiramento central
  // ---------------------------------------------------------------------------
  group.add(
    createCable(
      [
        new THREE.Vector3(mastX + 0.16, mountY - 0.18, mountZ),
        new THREE.Vector3(mastX - 0.06, mountY - 0.46, mountZ + 0.1),
        new THREE.Vector3(0.82, mountY - 0.62, mountZ + 0.12),
        new THREE.Vector3(TOWER_TRAY_X, mountY - 0.78, 0.14),
      ],
      0.022,
      pbr.blackCable,
      16,
      6
    )
  );

  // Zona clicável cobrindo a parabólica, suporte e mastro lateral
  const hitProxy = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.4, 2.5), pbr.hitProxyMaterial);
  hitProxy.position.set(towerEdgeX + 0.25, mountY - 0.2, 0.15);
  hitProxy.userData.isHitProxy = true;
  group.add(hitProxy);

  return group;
}
