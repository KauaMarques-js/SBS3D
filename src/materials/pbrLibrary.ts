import * as THREE from 'three';

/**
 * Gerador determinístico (Mulberry32) para ruído procedural consistente entre sessões.
 */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Converte um campo de altura em float [0..1] para um NormalMap (DataTexture linear) via filtro Sobel.
 * Segue img2threejs: mapas de dados SEMPRE em THREE.NoColorSpace.
 */
function heightFieldToNormalTexture(
  height: Float32Array,
  size: number,
  strength: number,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Gera mapa de rugosidade linear independente (THREE.NoColorSpace).
 */
function createRoughnessTexture(
  values: Float32Array,
  size: number,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    const idx = i * 4;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Value noise 2D tileable (periódico) com fBm para texturas contínuas sem emendas.
 */
function buildTileableNoise(size: number, grid: number, seed: number): Float32Array {
  const rng = createRng(seed);
  const lattice = new Float32Array(grid * grid);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rng();

  const out = new Float32Array(size * size);
  const fade = (t: number) => t * t * (3 - 2 * t);

  for (let y = 0; y < size; y++) {
    const gy = (y / size) * grid;
    const y0 = Math.floor(gy) % grid;
    const y1 = (y0 + 1) % grid;
    const ty = fade(gy - Math.floor(gy));
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * grid;
      const x0 = Math.floor(gx) % grid;
      const x1 = (x0 + 1) % grid;
      const tx = fade(gx - Math.floor(gx));

      const v00 = lattice[y0 * grid + x0];
      const v10 = lattice[y0 * grid + x1];
      const v01 = lattice[y1 * grid + x0];
      const v11 = lattice[y1 * grid + x1];

      const a = v00 + (v10 - v00) * tx;
      const b = v01 + (v11 - v01) * tx;
      out[y * size + x] = a + (b - a) * ty;
    }
  }
  return out;
}

function buildFbm(size: number, seed: number): Float32Array {
  const n1 = buildTileableNoise(size, 6, seed);
  const n2 = buildTileableNoise(size, 14, seed + 17);
  const n3 = buildTileableNoise(size, 32, seed + 53);
  const n4 = buildTileableNoise(size, 64, seed + 109);
  const out = new Float32Array(size * size);
  for (let i = 0; i < out.length; i++) {
    out[i] = n1[i] * 0.48 + n2[i] * 0.27 + n3[i] * 0.16 + n4[i] * 0.09;
  }
  return out;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível');
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface PBRLibrary {
  towerOrange: THREE.MeshStandardMaterial;
  towerWhite: THREE.MeshStandardMaterial;
  galvanized: THREE.MeshStandardMaterial;
  platformGrating: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  contactAORect: THREE.MeshBasicMaterial;
  contactAOEdge: THREE.MeshBasicMaterial;
  exteriorDirtEdge: THREE.MeshBasicMaterial;
  chromeFastener: THREE.MeshStandardMaterial;
  blackCable: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  concreteDark: THREE.MeshStandardMaterial;
  gravel: THREE.MeshStandardMaterial;
  terrain: THREE.MeshStandardMaterial;
  corrugatedShelter: THREE.MeshStandardMaterial;
  shelterInteriorWall: THREE.MeshStandardMaterial;
  shelterFloor: THREE.MeshStandardMaterial;
  whiteFiberglass: THREE.MeshPhysicalMaterial;
  radomeWhite: THREE.MeshPhysicalMaterial;
  cabinetGray: THREE.MeshStandardMaterial;
  teltronicFront: THREE.MeshStandardMaterial;
  perforatedRail: THREE.MeshStandardMaterial;
  batteryBody: THREE.MeshStandardMaterial;
  batteryTop: THREE.MeshStandardMaterial;
  copperBusbar: THREE.MeshStandardMaterial;
  breakerBody: THREE.MeshStandardMaterial;
  breakerBlue: THREE.MeshStandardMaterial;
  breakerBlack: THREE.MeshStandardMaterial;
  redWire: THREE.MeshStandardMaterial;
  blueWire: THREE.MeshStandardMaterial;
  yellowFiber: THREE.MeshStandardMaterial;
  chainLink: THREE.MeshStandardMaterial;
  concertinaSteel: THREE.MeshStandardMaterial;
  woodPole: THREE.MeshStandardMaterial;
  ceramicInsulator: THREE.MeshPhysicalMaterial;
  beaconRed: THREE.MeshStandardMaterial;
  lampGlassWarm: THREE.MeshStandardMaterial;
  hitProxyMaterial: THREE.MeshBasicMaterial;
  teltronicLogoReady: Promise<boolean>;
  dispose(): void;
}

export function createPBRLibrary(maxAnisotropy: number): PBRLibrary {
  const aniso = Math.min(maxAnisotropy, 16);
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  let disposed = false;

  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // ---------------------------------------------------------------------------
  // 1. Aço pintado desgastado (Torre Laranja-Sinalização e Branco Desgastado)
  // ---------------------------------------------------------------------------
  const buildPaintedSteelMaps = (
    baseHex: string,
    fadeHex: string,
    rustHex: string,
    seed: number,
    repeatX: number,
    repeatY: number
  ) => {
    const size = 256;
    const fbm = buildFbm(size, seed);
    const fine = buildTileableNoise(size, 64, seed + 31);
    const [canvas, ctx] = makeCanvas(size, size);
    const rng = createRng(seed + 7);

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    const img = ctx.getImageData(0, 0, size, size);
    const baseC = new THREE.Color(baseHex);
    const fadeC = new THREE.Color(fadeHex);
    const rustC = new THREE.Color(rustHex);
    const tmp = new THREE.Color();

    const height = new Float32Array(size * size);
    const rough = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const n = fbm[i];
        const f = fine[i];
        tmp.copy(baseC).lerp(fadeC, THREE.MathUtils.smoothstep(n, 0.35, 0.78) * 0.42);

        // Pontos sutis de oxidação/intemperismo
        const rustMask = THREE.MathUtils.smoothstep(n * 0.7 + f * 0.3, 0.68, 0.85);
        tmp.lerp(rustC, rustMask * 0.55);

        const p = i * 4;
        img.data[p] = Math.round(tmp.r * 255);
        img.data[p + 1] = Math.round(tmp.g * 255);
        img.data[p + 2] = Math.round(tmp.b * 255);
        img.data[p + 3] = 255;

        height[i] = f * 0.45 + n * 0.35 - rustMask * 0.25;
        rough[i] = 0.56 + (n - 0.5) * 0.16 + rustMask * 0.28;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Escorrimentos verticais sutis de chuva
    for (let s = 0; s < 26; s++) {
      const sx = rng() * size;
      const sy = rng() * size * 0.5;
      const sh = 40 + rng() * 140;
      const grad = ctx.createLinearGradient(sx, sy, sx, sy + sh);
      grad.addColorStop(0, 'rgba(55, 38, 28, 0.16)');
      grad.addColorStop(1, 'rgba(55, 38, 28, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(sx, sy, 1.5 + rng() * 2.5, sh);
    }

    return {
      map: trackTex(finalizeColorTexture(canvas, repeatX, repeatY, aniso)),
      normalMap: trackTex(heightFieldToNormalTexture(height, size, 0.9, repeatX, repeatY, aniso)),
      roughnessMap: trackTex(createRoughnessTexture(rough, size, repeatX, repeatY, aniso)),
    };
  };

  // Laranja-sinalização levemente queimado pelo sol (#c95a2b / #b85024) + branco fosco (#dcdcd6)
  const orangeSteel = buildPaintedSteelMaps('#c95a2b', '#d98552', '#7a3b1e', 101, 1, 2);
  const whiteSteel = buildPaintedSteelMaps('#dcdcd6', '#cbc8be', '#856248', 202, 1, 2);

  // ---------------------------------------------------------------------------
  // 2b. Grade Metálica Industrial (Bar Grating) para Plataformas da Torre
  // ---------------------------------------------------------------------------
  const gratSize = 256;
  const [gratCanvas, gratCtx] = makeCanvas(gratSize, gratSize);
  const gratHeight = new Float32Array(gratSize * gratSize);
  const gratRough = new Float32Array(gratSize * gratSize);

  // Fundo escuro das cavidades da grade metálica
  gratCtx.fillStyle = '#474e55';
  gratCtx.fillRect(0, 0, gratSize, gratSize);

  const cellX = 16;
  const cellY = 32;
  const barW = 4;
  const crossH = 3;

  // Barras principais longitudinais + barras transversais de amarração
  for (let y = 0; y < gratSize; y++) {
    const modY = y % cellY;
    const onCross = modY < crossH;
    for (let x = 0; x < gratSize; x++) {
      const modX = x % cellX;
      const onBar = modX < barW;
      const idx = y * gratSize + x;
      if (onBar) {
        // Sutil serrilhado antiderrapante no topo das barras
        const serrate = ((y >> 2) & 1) * 0.08;
        gratHeight[idx] = 0.85 + serrate;
        gratRough[idx] = 0.66 + serrate * 0.5;
      } else if (onCross) {
        gratHeight[idx] = 0.65;
        gratRough[idx] = 0.72;
      } else {
        gratHeight[idx] = 0.1;
        gratRough[idx] = 0.86;
      }
    }
  }

  // Pintura limpa das barras metálicas foscas com leve intemperismo
  gratCtx.fillStyle = '#7e868d';
  for (let y = 0; y < gratSize; y += cellY) {
    gratCtx.fillRect(0, y, gratSize, crossH);
  }
  gratCtx.fillStyle = '#929aa1';
  for (let x = 0; x < gratSize; x += cellX) {
    gratCtx.fillRect(x, 0, barW, gratSize);
    gratCtx.fillStyle = '#a4acb3';
    gratCtx.fillRect(x + 1, 0, 1, gratSize);
    gratCtx.fillStyle = '#929aa1';
  }

  const gratMap = trackTex(finalizeColorTexture(gratCanvas, 4, 4, aniso));
  const gratNorm = trackTex(heightFieldToNormalTexture(gratHeight, gratSize, 1.6, 4, 4, aniso));
  const gratRoughTex = trackTex(createRoughnessTexture(gratRough, gratSize, 4, 4, aniso));

  // ---------------------------------------------------------------------------
  // 2c. Texturas de Ambient Occlusion (sombra de contacto pintada) e borda de terra batida
  // ---------------------------------------------------------------------------
  const [aoRectCanvas, aoRectCtx] = makeCanvas(256, 256);
  aoRectCtx.clearRect(0, 0, 256, 256);
  const aoImg = aoRectCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    const ny = (y / 255) * 2 - 1;
    for (let x = 0; x < 256; x++) {
      const nx = (x / 255) * 2 - 1;
      // SDF de retângulo arredondado suave para sombra de contacto limpa sob caixas/sapatas
      const ax = Math.max(0, Math.abs(nx) - 0.52);
      const ay = Math.max(0, Math.abs(ny) - 0.52);
      const dist = Math.hypot(ax, ay) / 0.48;
      const alpha = Math.pow(Math.max(0, 1 - dist), 1.85);
      const p = (y * 256 + x) * 4;
      aoImg.data[p] = 22;
      aoImg.data[p + 1] = 20;
      aoImg.data[p + 2] = 17;
      aoImg.data[p + 3] = Math.round(alpha * 165);
    }
  }
  aoRectCtx.putImageData(aoImg, 0, 0);
  const aoRectTex = trackTex(new THREE.CanvasTexture(aoRectCanvas));
  aoRectTex.colorSpace = THREE.SRGBColorSpace;
  aoRectTex.needsUpdate = true;

  // Gradiente linear de AO para encostar nas muretas internas do pátio
  const [aoEdgeCanvas, aoEdgeCtx] = makeCanvas(64, 128);
  const edgeGrad = aoEdgeCtx.createLinearGradient(0, 0, 0, 128);
  edgeGrad.addColorStop(0, 'rgba(22, 20, 18, 0.52)');
  edgeGrad.addColorStop(0.45, 'rgba(22, 20, 18, 0.18)');
  edgeGrad.addColorStop(1, 'rgba(22, 20, 18, 0.0)');
  aoEdgeCtx.fillStyle = edgeGrad;
  aoEdgeCtx.fillRect(0, 0, 64, 128);
  const aoEdgeTex = trackTex(new THREE.CanvasTexture(aoEdgeCanvas));
  aoEdgeTex.colorSpace = THREE.SRGBColorSpace;
  aoEdgeTex.needsUpdate = true;

  // Faixa externa de terra batida + sombra de contacto encostada fora da mureta
  const [dirtEdgeCanvas, dirtEdgeCtx] = makeCanvas(128, 128);
  const dirtGrad = dirtEdgeCtx.createLinearGradient(0, 0, 0, 128);
  dirtGrad.addColorStop(0, 'rgba(56, 44, 30, 0.72)');
  dirtGrad.addColorStop(0.22, 'rgba(116, 92, 64, 0.62)');
  dirtGrad.addColorStop(0.6, 'rgba(128, 102, 70, 0.28)');
  dirtGrad.addColorStop(1, 'rgba(128, 102, 70, 0.0)');
  dirtEdgeCtx.fillStyle = dirtGrad;
  dirtEdgeCtx.fillRect(0, 0, 128, 128);
  const dirtEdgeTex = trackTex(new THREE.CanvasTexture(dirtEdgeCanvas));
  dirtEdgeTex.colorSpace = THREE.SRGBColorSpace;
  dirtEdgeTex.needsUpdate = true;

  // ---------------------------------------------------------------------------
  // 2. Aço Galvanizado (spangle cristalino + micro-arranhões)
  // ---------------------------------------------------------------------------
  const galvSize = 256;
  const galvFbm = buildFbm(galvSize, 303);
  const galvNoise = buildTileableNoise(galvSize, 48, 309);
  const [galvCanvas, galvCtx] = makeCanvas(galvSize, galvSize);
  const galvRng = createRng(311);
  galvCtx.fillStyle = '#9aa4ae';
  galvCtx.fillRect(0, 0, galvSize, galvSize);
  // Cristais spangle de zinco
  for (let i = 0; i < 420; i++) {
    const x = galvRng() * galvSize;
    const y = galvRng() * galvSize;
    const r = 3 + galvRng() * 11;
    const lum = 135 + Math.floor(galvRng() * 52);
    galvCtx.fillStyle = `rgba(${lum}, ${lum + 3}, ${lum + 8}, 0.34)`;
    galvCtx.beginPath();
    galvCtx.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + galvRng() * 0.5;
      galvCtx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    galvCtx.closePath();
    galvCtx.fill();
  }
  const galvHeight = new Float32Array(galvSize * galvSize);
  const galvRough = new Float32Array(galvSize * galvSize);
  for (let i = 0; i < galvHeight.length; i++) {
    galvHeight[i] = galvNoise[i] * 0.6 + galvFbm[i] * 0.4;
    galvRough[i] = 0.28 + galvFbm[i] * 0.24 + (galvNoise[i] - 0.5) * 0.08;
  }
  const galvMap = trackTex(finalizeColorTexture(galvCanvas, 2, 2, aniso));
  const galvNorm = trackTex(heightFieldToNormalTexture(galvHeight, galvSize, 0.9, 2, 2, aniso));
  const galvRoughTex = trackTex(createRoughnessTexture(galvRough, galvSize, 2, 2, aniso));

  // ---------------------------------------------------------------------------
  // 3. Container Corrugado Bege-Oliva com Intemperismo Realista (04)
  // ---------------------------------------------------------------------------
  const corrSize = 256;
  const corrFbm = buildFbm(corrSize, 404);
  const corrFine = buildTileableNoise(corrSize, 64, 419);
  const [corrCanvas, corrCtx] = makeCanvas(corrSize, corrSize);
  const corrRng = createRng(433);
  const corrHeight = new Float32Array(corrSize * corrSize);
  const corrRough = new Float32Array(corrSize * corrSize);
  const corrImg = corrCtx.createImageData(corrSize, corrSize);

  const cBase = new THREE.Color('#9e9d82');
  const cSun = new THREE.Color('#b4b399');
  const cMud = new THREE.Color('#5a4b38');
  const cRust = new THREE.Color('#6e3a20');
  const cTmp = new THREE.Color();

  for (let y = 0; y < corrSize; y++) {
    const v = y / corrSize; // 0 = topo, 1 = base
    for (let x = 0; x < corrSize; x++) {
      const i = y * corrSize + x;
      // Corrugação trapezoidal industrial (16 ondas)
      const phase = ((x / corrSize) * 16) % 1;
      let rib = 0;
      if (phase < 0.18) rib = phase / 0.18;
      else if (phase < 0.5) rib = 1;
      else if (phase < 0.68) rib = 1 - (phase - 0.5) / 0.18;
      else rib = 0;

      const n = corrFbm[i];
      const f = corrFine[i];

      // Variação natural de pintura + sombra suave de cavidade nos sulcos
      cTmp.copy(cBase).lerp(cSun, n * 0.35);
      const cavityShade = 0.88 + rib * 0.14;
      cTmp.multiplyScalar(cavityShade);

      // Respingos de lama/poeira na base (v > 0.72)
      const mudFactor = THREE.MathUtils.smoothstep(v, 0.7, 0.99) * (0.45 + n * 0.65);
      cTmp.lerp(cMud, Math.min(0.68, mudFactor));

      // Leve oxidação perto da calha superior e base
      const edgeRust =
        (THREE.MathUtils.smoothstep(0.08 - v, 0, 0.08) +
          THREE.MathUtils.smoothstep(v - 0.92, 0, 0.08)) *
        THREE.MathUtils.smoothstep(n, 0.45, 0.8);
      cTmp.lerp(cRust, Math.min(0.55, edgeRust));

      const p = i * 4;
      corrImg.data[p] = Math.round(cTmp.r * 255);
      corrImg.data[p + 1] = Math.round(cTmp.g * 255);
      corrImg.data[p + 2] = Math.round(cTmp.b * 255);
      corrImg.data[p + 3] = 255;

      corrHeight[i] = rib * 0.8 + f * 0.12 + n * 0.08;
      corrRough[i] = 0.54 + (1 - rib) * 0.1 + mudFactor * 0.32 + edgeRust * 0.25 + (f - 0.5) * 0.08;
    }
  }
  corrCtx.putImageData(corrImg, 0, 0);

  // Manchas verticais sutis de escorrimento de chuva abaixo do teto
  for (let s = 0; s < 42; s++) {
    const sx = corrRng() * corrSize;
    const len = 40 + corrRng() * 165;
    const w = 1.5 + corrRng() * 3.5;
    const g = corrCtx.createLinearGradient(sx, 0, sx, len);
    g.addColorStop(0, 'rgba(72, 54, 38, 0.22)');
    g.addColorStop(1, 'rgba(72, 54, 38, 0)');
    corrCtx.fillStyle = g;
    corrCtx.fillRect(sx, 0, w, len);
  }

  const corrMap = trackTex(finalizeColorTexture(corrCanvas, 2, 1, aniso));
  const corrNorm = trackTex(heightFieldToNormalTexture(corrHeight, corrSize, 2.4, 2, 1, aniso));
  const corrRoughTex = trackTex(createRoughnessTexture(corrRough, corrSize, 2, 1, aniso));

  // ---------------------------------------------------------------------------
  // 4, 5 e 6. Texturas PNG leves de Concreto, Pátio da Torre e Campo Aberto
  //    (zero cálculo de normalMap/roughnessMap por pixel nesses pisos -> GPU super leve!)
  // ---------------------------------------------------------------------------
  const texLoader = new THREE.TextureLoader();

  const concMap = trackTex(texLoader.load('./textures/concrete-pad.png'));
  concMap.colorSpace = THREE.SRGBColorSpace;
  concMap.wrapS = THREE.RepeatWrapping;
  concMap.wrapT = THREE.RepeatWrapping;
  concMap.repeat.set(2, 2);
  concMap.anisotropy = aniso;

  const gravMap = trackTex(texLoader.load('./textures/yard-floor.png'));
  gravMap.colorSpace = THREE.SRGBColorSpace;
  gravMap.wrapS = THREE.RepeatWrapping;
  gravMap.wrapT = THREE.RepeatWrapping;
  gravMap.repeat.set(5, 4);
  gravMap.anisotropy = aniso;

  const terrMap = trackTex(texLoader.load('./textures/grass-ground.png'));
  terrMap.colorSpace = THREE.SRGBColorSpace;
  terrMap.wrapS = THREE.RepeatWrapping;
  terrMap.wrapT = THREE.RepeatWrapping;
  terrMap.repeat.set(44, 44);
  terrMap.anisotropy = aniso;

  const terrBump = trackTex(texLoader.load('./textures/grass-ground-bump.png'));
  terrBump.colorSpace = THREE.NoColorSpace;
  terrBump.wrapS = THREE.RepeatWrapping;
  terrBump.wrapT = THREE.RepeatWrapping;
  terrBump.repeat.set(44, 44);
  terrBump.anisotropy = aniso;

  const terrRough = trackTex(texLoader.load('./textures/grass-ground-rough.png'));
  terrRough.colorSpace = THREE.NoColorSpace;
  terrRough.wrapS = THREE.RepeatWrapping;
  terrRough.wrapT = THREE.RepeatWrapping;
  terrRough.repeat.set(44, 44);
  terrRough.anisotropy = aniso;

  // ---------------------------------------------------------------------------
  // 7. Serigrafia Industrial Teltronic (03 — Rádio / ERB BT) 1024x1280
  // ---------------------------------------------------------------------------
  const [telCanvas, telCtx] = makeCanvas(1024, 1280);
  const telGrad = telCtx.createLinearGradient(0, 0, 1024, 1280);
  telGrad.addColorStop(0, '#dfe5ec');
  telGrad.addColorStop(0.55, '#cfd8e2');
  telGrad.addColorStop(1, '#bcc7d4');
  telCtx.fillStyle = telGrad;
  telCtx.fillRect(0, 0, 1024, 1280);

  // Micro-textura de pintura eletrostática (powder-coat)
  const telRng = createRng(808);
  for (let i = 0; i < 16000; i++) {
    const x = telRng() * 1024;
    const y = telRng() * 1280;
    const a = telRng() * 0.045;
    telCtx.fillStyle = telRng() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(30,41,59,${a})`;
    telCtx.fillRect(x, y, 2, 2);
  }

  // Moldura de porta frontal chanfrada + junta de vedação
  telCtx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
  telCtx.lineWidth = 10;
  telCtx.strokeRect(36, 36, 952, 1208);
  telCtx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  telCtx.lineWidth = 3;
  telCtx.strokeRect(46, 46, 932, 1188);

  // Venezianas superiores sutis de ventilação
  telCtx.fillStyle = '#334155';
  for (let r = 0; r < 5; r++) {
    telCtx.fillRect(140, 120 + r * 26, 744, 10);
  }

  // Etiqueta técnica superior direita (placa de identificação industrial)
  telCtx.fillStyle = '#1e293b';
  telCtx.fillRect(670, 290, 220, 96);
  telCtx.strokeStyle = '#94a3b8';
  telCtx.lineWidth = 3;
  telCtx.strokeRect(674, 294, 212, 88);
  telCtx.fillStyle = '#e2e8f0';
  telCtx.font = '700 18px Inter, sans-serif';
  telCtx.fillText('ERB BT — TETRA/LTE', 690, 326);
  telCtx.fillStyle = '#94a3b8';
  telCtx.font = '500 14px Inter, sans-serif';
  telCtx.fillText('48V DC • IP65 OUTDOOR', 690, 352);
  telCtx.fillText('RF CHASSIS UNIT', 690, 372);

  // Linha horizontal de divisão estética do chassi
  telCtx.fillStyle = 'rgba(71, 85, 105, 0.22)';
  telCtx.fillRect(72, 860, 880, 4);

  // Salva o fundo metálico limpo na área da marca para compor a logo oficial sem artefatos
  const logoAreaX = 148;
  const logoAreaY = 910;
  const logoAreaW = 728;
  const logoAreaH = 200;
  const cleanLogoBg = telCtx.getImageData(logoAreaX, logoAreaY, logoAreaW, logoAreaH);

  // Proporção física exata 1:1 compensada para o chassi 0.84m x 1.16m (canvas 1024x1280)
  const logoDrawW = 676;
  const logoDrawH = 152;
  const logoDrawX = Math.round((1024 - logoDrawW) * 0.5);
  const logoDrawY = 931;

  // Rodapé de indicação de portas inferiores (PWR / RF1 / RF2 / OPT)
  telCtx.fillStyle = '#475569';
  telCtx.font = '700 20px "IBM Plex Mono", sans-serif';
  ['DC PWR', 'RF ANT 1', 'RF ANT 2', 'FIBER / ETH'].forEach((label, idx) => {
    telCtx.fillText(label, 140 + idx * 205, 1185);
  });

  const telFrontMap = trackTex(finalizeColorTexture(telCanvas, 1, 1, aniso));

  // Carrega a logo oficial transparente da Teltronic e aplica nítida no painel frontal
  const telLogoImg = new Image();
  telLogoImg.decoding = 'async';
  const teltronicLogoReady = new Promise<boolean>((resolve) => {
    telLogoImg.onload = () => {
      if (disposed) {
        resolve(false);
        return;
      }
      telCtx.putImageData(cleanLogoBg, logoAreaX, logoAreaY);
      telCtx.imageSmoothingEnabled = true;
      telCtx.imageSmoothingQuality = 'high';
      telCtx.drawImage(telLogoImg, logoDrawX, logoDrawY, logoDrawW, logoDrawH);
      telFrontMap.needsUpdate = true;
      resolve(true);
    };
    telLogoImg.onerror = () => {
      if (disposed) {
        resolve(false);
        return;
      }
      console.warn('[pbrLibrary] Falha ao carregar ./textures/teltronic-logo.png; usando fallback tipográfico.');
      telCtx.putImageData(cleanLogoBg, logoAreaX, logoAreaY);
      telCtx.fillStyle = '#0f3d7a';
      telCtx.font = '700 72px "Space Grotesk", "IBM Plex Sans", sans-serif';
      telCtx.textAlign = 'center';
      telCtx.textBaseline = 'middle';
      telCtx.fillText('TELTRONIC', logoAreaX + logoAreaW * 0.5, logoAreaY + logoAreaH * 0.5);
      telCtx.textAlign = 'left';
      telCtx.textBaseline = 'alphabetic';
      telFrontMap.needsUpdate = true;
      resolve(false);
    };
  });
  telLogoImg.src = './textures/teltronic-logo.png';

  // ---------------------------------------------------------------------------
  // 8. Perfil Perfurado de Rack 19" (02)
  // ---------------------------------------------------------------------------
  const [railCanvas, railCtx] = makeCanvas(64, 512);
  railCtx.fillStyle = '#1f2937';
  railCtx.fillRect(0, 0, 64, 512);
  railCtx.fillStyle = '#475569';
  railCtx.fillRect(4, 0, 4, 512);
  railCtx.fillRect(56, 0, 4, 512);
  for (let y = 10; y < 512; y += 18) {
    railCtx.fillStyle = '#090d14';
    railCtx.fillRect(22, y, 20, 10);
    railCtx.strokeStyle = '#64748b';
    railCtx.lineWidth = 1.5;
    railCtx.strokeRect(22, y, 20, 10);
  }
  const railMap = trackTex(finalizeColorTexture(railCanvas, 1, 3, aniso));

  // ---------------------------------------------------------------------------
  // 9. Fibra de Vidro Branca Levemente Desgastada (01 Omni / 05 Radome)
  // ---------------------------------------------------------------------------
  const fgSize = 256;
  const fgFbm = buildFbm(fgSize, 909);
  const [fgCanvas, fgCtx] = makeCanvas(fgSize, fgSize);
  const fgImg = fgCtx.createImageData(fgSize, fgSize);
  const fgRough = new Float32Array(fgSize * fgSize);
  for (let i = 0; i < fgSize * fgSize; i++) {
    const n = fgFbm[i];
    const v = 228 + Math.round((n - 0.5) * 20);
    const p = i * 4;
    fgImg.data[p] = v;
    fgImg.data[p + 1] = v - 1;
    fgImg.data[p + 2] = v - 5;
    fgImg.data[p + 3] = 255;
    fgRough[i] = 0.24 + n * 0.22;
  }
  fgCtx.putImageData(fgImg, 0, 0);
  const fgMap = trackTex(finalizeColorTexture(fgCanvas, 1, 2, aniso));
  const fgRoughTex = trackTex(createRoughnessTexture(fgRough, fgSize, 1, 2, aniso));

  // ---------------------------------------------------------------------------
  // 10. Alambrado metálico (malha losangular alpha-tested)
  // ---------------------------------------------------------------------------
  const [fenceCanvas, fenceCtx] = makeCanvas(256, 256);
  fenceCtx.clearRect(0, 0, 256, 256);
  fenceCtx.strokeStyle = '#b9c4cf';
  fenceCtx.lineWidth = 4.2;
  for (let i = -256; i < 512; i += 32) {
    fenceCtx.beginPath();
    fenceCtx.moveTo(i, 0);
    fenceCtx.lineTo(i + 256, 256);
    fenceCtx.stroke();
    fenceCtx.beginPath();
    fenceCtx.moveTo(i + 256, 0);
    fenceCtx.lineTo(i, 256);
    fenceCtx.stroke();
  }
  const fenceMap = trackTex(finalizeColorTexture(fenceCanvas, 10, 2.2, aniso));

  // ---------------------------------------------------------------------------
  // 11. Madeira / Poste tratado de energia com veios verticais
  // ---------------------------------------------------------------------------
  const [woodCanvas, woodCtx] = makeCanvas(128, 256);
  const woodRng = createRng(1011);
  woodCtx.fillStyle = '#624b35';
  woodCtx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 160; i++) {
    const x = woodRng() * 128;
    woodCtx.fillStyle =
      woodRng() > 0.5 ? 'rgba(42, 30, 18, 0.28)' : 'rgba(128, 102, 74, 0.2)';
    woodCtx.fillRect(x, 0, 1 + woodRng() * 3, 256);
  }
  const woodMap = trackTex(finalizeColorTexture(woodCanvas, 1, 2, aniso));

  // ---------------------------------------------------------------------------
  // Montagem final da Biblioteca PBR Compartilhada
  // ---------------------------------------------------------------------------
  const towerOrange = trackMat(
    new THREE.MeshStandardMaterial({
      map: orangeSteel.map,
      normalMap: orangeSteel.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: orangeSteel.roughnessMap,
      roughness: 1.0,
      metalness: 0.22,
      envMapIntensity: 0.65,
    })
  );

  const towerWhite = trackMat(
    new THREE.MeshStandardMaterial({
      map: whiteSteel.map,
      normalMap: whiteSteel.normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: whiteSteel.roughnessMap,
      roughness: 1.0,
      metalness: 0.16,
      envMapIntensity: 0.6,
    })
  );

  const galvanized = trackMat(
    new THREE.MeshStandardMaterial({
      map: galvMap,
      normalMap: galvNorm,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: galvRoughTex,
      roughness: 1.0,
      metalness: 0.74,
      envMapIntensity: 0.75,
    })
  );

  const platformGrating = trackMat(
    new THREE.MeshStandardMaterial({
      map: gratMap,
      normalMap: gratNorm,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: gratRoughTex,
      roughness: 1.0,
      metalness: 0.45,
      envMapIntensity: 0.45,
    })
  );

  const contactAORect = trackMat(
    new THREE.MeshBasicMaterial({
      map: aoRectTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );

  const contactAOEdge = trackMat(
    new THREE.MeshBasicMaterial({
      map: aoEdgeTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );

  const exteriorDirtEdge = trackMat(
    new THREE.MeshBasicMaterial({
      map: dirtEdgeTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );

  const darkSteel = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x202731,
      normalMap: galvNorm,
      normalScale: new THREE.Vector2(0.25, 0.25),
      roughnessMap: galvRoughTex,
      roughness: 0.85,
      metalness: 0.68,
    })
  );

  const chromeFastener = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd7dfe8,
      roughness: 0.24,
      metalness: 0.92,
    })
  );

  const blackCable = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x151920,
      roughness: 0.68,
      metalness: 0.14,
    })
  );

  const concrete = trackMat(
    new THREE.MeshStandardMaterial({
      map: concMap,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.35,
    })
  );

  const concreteDark = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8a8c8f,
      map: concMap,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.32,
    })
  );

  const gravel = trackMat(
    new THREE.MeshStandardMaterial({
      map: gravMap,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.28,
    })
  );

  const terrain = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: terrMap,
      bumpMap: terrBump,
      bumpScale: 0.16,
      roughnessMap: terrRough,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.12,
    })
  );

  // Variação macro em world-space combinada ao microdetalhe tileado (44x44) — elimina tiling e "massinha"
  terrain.customProgramCacheKey = () => 'sbs-terrain-multiscale-v1';
  terrain.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `varying vec3 vTerrainWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );

    shader.fragmentShader =
      `varying vec3 vTerrainWorldPos;\n` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 wp = vTerrainWorldPos.xz;
        float m1 = sin(wp.x * 0.055 + 0.7) * cos(wp.y * 0.051 - 0.4);
        float m2 = sin((wp.x + wp.y) * 0.13) * cos((wp.x - wp.y) * 0.11);
        float macroVar = clamp(0.5 + m1 * 0.32 + m2 * 0.18, 0.0, 1.0);
        // Manchas sutis de relva mais seca (quente) e pasto oliva mais profundo
        vec3 macroTint = mix(vec3(0.86, 0.91, 0.82), vec3(1.12, 1.06, 0.90), macroVar);
        diffuseColor.rgb *= macroTint;
        `
      );
  };

  const corrugatedShelter = trackMat(
    new THREE.MeshStandardMaterial({
      map: corrMap,
      normalMap: corrNorm,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: corrRoughTex,
      roughness: 1.0,
      metalness: 0.36,
    })
  );

  const shelterInteriorWall = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbe2e9,
      roughness: 0.68,
      metalness: 0.1,
    })
  );

  const shelterFloor = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b424c,
      map: concMap,
      roughness: 0.78,
      metalness: 0.16,
    })
  );

  const whiteFiberglass = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: fgMap,
      roughnessMap: fgRoughTex,
      roughness: 0.75,
      metalness: 0.04,
      clearcoat: 0.38,
      clearcoatRoughness: 0.32,
    })
  );

  const radomeWhite = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: fgMap,
      roughnessMap: fgRoughTex,
      roughness: 0.65,
      metalness: 0.03,
      clearcoat: 0.28,
      clearcoatRoughness: 0.36,
    })
  );

  const cabinetGray = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd4de,
      normalMap: galvNorm,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: 0.44,
      metalness: 0.36,
    })
  );

  const teltronicFront = trackMat(
    new THREE.MeshStandardMaterial({
      map: telFrontMap,
      roughness: 0.42,
      metalness: 0.28,
    })
  );

  const perforatedRail = trackMat(
    new THREE.MeshStandardMaterial({
      map: railMap,
      roughness: 0.5,
      metalness: 0.6,
    })
  );

  const batteryBody = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b2330,
      roughness: 0.52,
      metalness: 0.14,
    })
  );

  const batteryTop = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb93815,
      roughness: 0.46,
      metalness: 0.1,
    })
  );

  const copperBusbar = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8743c,
      roughness: 0.28,
      metalness: 0.9,
    })
  );

  const breakerBody = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6ebf0,
      roughness: 0.42,
      metalness: 0.05,
    })
  );

  const breakerBlue = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.36,
      metalness: 0.08,
    })
  );

  const breakerBlack = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x181f29,
      roughness: 0.44,
      metalness: 0.1,
    })
  );

  const redWire = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc82323, roughness: 0.52, metalness: 0.1 })
  );

  const blueWire = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.52, metalness: 0.1 })
  );

  const yellowFiber = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.46, metalness: 0.08 })
  );

  const chainLink = trackMat(
    new THREE.MeshStandardMaterial({
      map: fenceMap,
      transparent: true,
      alphaTest: 0.22,
      side: THREE.DoubleSide,
      roughness: 0.42,
      metalness: 0.78,
    })
  );

  const concertinaSteel = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.26,
      metalness: 0.9,
    })
  );

  const woodPole = trackMat(
    new THREE.MeshStandardMaterial({
      map: woodMap,
      roughness: 0.9,
      metalness: 0.04,
    })
  );

  const ceramicInsulator = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x6b3a2c,
      roughness: 0.16,
      metalness: 0.05,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    })
  );

  const beaconRed = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xff1e1e,
      emissiveIntensity: 2.2,
      roughness: 0.22,
      metalness: 0.1,
    })
  );

  const lampGlassWarm = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d1,
      emissive: 0xffd27d,
      emissiveIntensity: 1.5,
      roughness: 0.25,
      metalness: 0.05,
    })
  );

  const hitProxyMaterial = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      colorWrite: false,
    })
  );

  return {
    towerOrange,
    towerWhite,
    galvanized,
    platformGrating,
    darkSteel,
    contactAORect,
    contactAOEdge,
    exteriorDirtEdge,
    chromeFastener,
    blackCable,
    concrete,
    concreteDark,
    gravel,
    terrain,
    corrugatedShelter,
    shelterInteriorWall,
    shelterFloor,
    whiteFiberglass,
    radomeWhite,
    cabinetGray,
    teltronicFront,
    perforatedRail,
    batteryBody,
    batteryTop,
    copperBusbar,
    breakerBody,
    breakerBlue,
    breakerBlack,
    redWire,
    blueWire,
    yellowFiber,
    chainLink,
    concertinaSteel,
    woodPole,
    ceramicInsulator,
    beaconRed,
    lampGlassWarm,
    hitProxyMaterial,
    teltronicLogoReady,
    dispose() {
      disposed = true;
      telLogoImg.onload = null;
      telLogoImg.onerror = null;
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/**
 * Helper geométrico: cria barra cilíndrica entre p1 e p2 (tube-network).
 */
export function createStrut(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radius: number,
  material: THREE.Material,
  radialSegments = 8
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const length = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, length, radialSegments);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Helper geométrico: cabo contínuo ao longo de pontos (CatmullRomCurve3).
 */
export function createCable(
  points: THREE.Vector3[],
  radius: number,
  material: THREE.Material,
  tubularSegments = 20,
  radialSegments = 8
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
