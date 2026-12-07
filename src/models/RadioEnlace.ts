import * as THREE from 'three';
import { PBRLibrary, createCable, createStrut } from '../materials/pbrLibrary';

/**
 * [05] RÁDIO ENLACE
 * Antena parabólica de micro-ondas compacta, sólida em 360° e baixa contagem poligonal (<= 16 segmentos):
 * - Montada em trecho livre acima do guarda-corpo da plataforma intermediária (sem clipping)
 * - Diâmetro proporcional (~45% da largura da seção da torre)
 * - Radome frontal branco fosco convexo + rebordo fino de vedação cinzento-escuro
 * - Casca traseira parabólica sólida em alumínio cinzento-claro (DoubleSide)
 * - Caixa ODU e suporte de ajuste de azimute/elevação posicionados atrás da casca
 * - Cabo coaxial/guia de onda conectado da ODU até o esteiramento central
 */
export function buildRadioEnlace(pbr: PBRLibrary, remoteTarget: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Equipment_05_RadioEnlace';

  // Trecho livre acima do guarda-corpo da plataforma de nível 6 (guarda-corpo termina em y = 23.55)
  const mountY = 24.75;
  const towerEdgeX = 0.91; // Meia-largura exata da torre em y = 24.75 (~0.92m)
  const mastX = 1.48;      // Afastado da perna da torre com folga limpa
  const mountZ = 0.25;

  const dishRadius = 0.42; // Diâmetro 0.84m (~45% da largura de 1.84m da torre neste nível)
  const radialSegs = 16;

  // Materiais dedicados DoubleSide para garantir solidez total em 360°
  const radomeMat = new THREE.MeshStandardMaterial({
    color: 0xe6e8ea,
    roughness: 0.56,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const rearShellMat = new THREE.MeshStandardMaterial({
    color: 0xcfd4d9,
    roughness: 0.5,
    metalness: 0.34,
    side: THREE.DoubleSide,
  });

  const gasketMat = new THREE.MeshStandardMaterial({
    color: 0x3b4149,
    roughness: 0.78,
    metalness: 0.08,
  });

  // ---------------------------------------------------------------------------
  // 1. Suporte Lateral Afastado + Duas Abraçadeiras Horizontais na Perna da Torre
  // ---------------------------------------------------------------------------
  const armOffsets = [0.36, -0.36];
  armOffsets.forEach((dy) => {
    const y = mountY + dy;
    group.add(
      createStrut(
        new THREE.Vector3(towerEdgeX - 0.04, y, mountZ),
        new THREE.Vector3(mastX, y, mountZ),
        0.028,
        pbr.galvanized,
        8
      )
    );

    // Abraçadeira na perna da torre
    const towerClamp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.13), pbr.darkSteel);
    towerClamp.position.set(towerEdgeX, y, mountZ);
    group.add(towerClamp);

    // Abraçadeira no mastro da antena
    const mastClamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.08, 10),
      pbr.darkSteel
    );
    mastClamp.position.set(mastX, y, mountZ);
    group.add(mastClamp);
  });

  // Pequeno mastro metálico vertical lateral
  const pipeMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.038, 1.15, 10),
    pbr.galvanized
  );
  pipeMast.position.set(mastX, mountY, mountZ);
  pipeMast.castShadow = true;
  group.add(pipeMast);

  // ---------------------------------------------------------------------------
  // 2. Conjunto da Parabólica (+Z local aponta para fora, rumo à torre remota)
  // ---------------------------------------------------------------------------
  const dishPivot = new THREE.Group();
  dishPivot.position.set(mastX + 0.24, mountY, mountZ);
  dishPivot.lookAt(remoteTarget);

  // 2a. Suporte traseiro de ajuste (azimute/elevação) e caixa ODU — atrás da casca (-Z)
  const clampCollar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.12), pbr.galvanized);
  clampCollar.position.set(0, 0, -0.2);
  clampCollar.castShadow = true;
  dishPivot.add(clampCollar);

  // Caixa do rádio (ODU) acoplada atrás do refletor
  const oduHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.13), rearShellMat);
  oduHousing.position.set(0, -0.02, -0.1);
  oduHousing.castShadow = true;
  dishPivot.add(oduHousing);

  // Fuso fino de ajuste de elevação (traseiro)
  const elevRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.28, 6),
    pbr.chromeFastener
  );
  elevRod.rotation.x = Math.PI * 0.32;
  elevRod.position.set(0, 0.17, -0.11);
  dishPivot.add(elevRod);

  // Haste fina de ajuste fino de azimute (traseira, sem atravessar o prato)
  const azimRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.01, 0.34, 6),
    pbr.chromeFastener
  );
  azimRod.rotation.z = Math.PI / 2;
  azimRod.rotation.y = 0.28;
  azimRod.position.set(-0.2, -0.1, -0.15);
  dishPivot.add(azimRod);

  // 2b. Casca traseira parabólica sólida (LatheGeometry fechada do centro até a borda)
  // Nota: LatheGeometry gira em torno de +Y; após rotateX(+PI/2), +Y vira +Z (frente)
  const backProfile: THREE.Vector2[] = [];
  const backSteps = 6;
  for (let i = 0; i <= backSteps; i++) {
    const t = i / backSteps;
    const r = t * dishRadius;
    const z = -0.03 + t * t * 0.19; // Centro em z=-0.03, borda em z=+0.16
    backProfile.push(new THREE.Vector2(r, z));
  }
  const backShellGeo = new THREE.LatheGeometry(backProfile, radialSegs);
  backShellGeo.rotateX(Math.PI / 2);
  const backShell = new THREE.Mesh(backShellGeo, rearShellMat);
  backShell.castShadow = true;
  backShell.receiveShadow = true;
  dishPivot.add(backShell);

  // 2c. Carenagem cilíndrica fechando a lateral entre a casca traseira (z=0.16) e o radome (z=0.25)
  const shroudDepth = 0.095;
  const shroud = new THREE.Mesh(
    new THREE.CylinderGeometry(dishRadius, dishRadius, shroudDepth, radialSegs, 1, true),
    radomeMat
  );
  shroud.rotation.x = Math.PI / 2;
  shroud.position.z = 0.16 + shroudDepth * 0.5;
  shroud.castShadow = true;
  dishPivot.add(shroud);

  // 2d. Radome frontal branco fosco ligeiramente convexo (z=0.255 na borda até z=0.315 no centro)
  const radomeProfile: THREE.Vector2[] = [];
  const radSteps = 5;
  for (let i = 0; i <= radSteps; i++) {
    const t = i / radSteps;
    const r = t * dishRadius;
    const z = 0.255 + Math.cos(t * Math.PI * 0.5) * 0.06;
    radomeProfile.push(new THREE.Vector2(r, z));
  }
  const radomeGeo = new THREE.LatheGeometry(radomeProfile, radialSegs);
  radomeGeo.rotateX(Math.PI / 2);
  const radome = new THREE.Mesh(radomeGeo, radomeMat);
  radome.castShadow = true;
  radome.receiveShadow = true;
  dishPivot.add(radome);

  // 2e. Rebordo fino de vedação em borracha cinzento-escuro (proporção sutil e realista)
  const rimGasket = new THREE.Mesh(
    new THREE.TorusGeometry(dishRadius, 0.013, 6, radialSegs),
    gasketMat
  );
  rimGasket.position.z = 0.255;
  dishPivot.add(rimGasket);

  group.add(dishPivot);

  // ---------------------------------------------------------------------------
  // 3. Cabo coaxial fino / guia de onda da caixa traseira (ODU) ao feixe central
  // ---------------------------------------------------------------------------
  group.add(
    createCable(
      [
        new THREE.Vector3(mastX + 0.14, mountY - 0.16, mountZ),
        new THREE.Vector3(mastX - 0.04, mountY - 0.42, mountZ + 0.1),
        new THREE.Vector3(0.68, mountY - 0.58, mountZ + 0.12),
        new THREE.Vector3(-0.34, mountY - 0.72, 0.16),
      ],
      0.022,
      pbr.blackCable,
      14,
      6
    )
  );

  // Zona clicável cobrindo toda a seção branca do Rádio Enlace (da plataforma ao topo do módulo + parabólica e cabo)
  const hitProxy = new THREE.Mesh(new THREE.BoxGeometry(3.55, 3.35, 2.35), pbr.hitProxyMaterial);
  hitProxy.position.set(0.55, 24.22, 0.05);
  hitProxy.userData.isHitProxy = true;
  group.add(hitProxy);

  return group;
}
