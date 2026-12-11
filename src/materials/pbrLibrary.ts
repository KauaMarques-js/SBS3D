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
  highwayAsphalt: THREE.MeshStandardMaterial;
  highwayShoulder: THREE.MeshStandardMaterial;
  accessDirtRoad: THREE.MeshStandardMaterial;
  crStucco: THREE.MeshStandardMaterial;
  crFacadeFront: THREE.MeshStandardMaterial;
  crFacadeSide: THREE.MeshStandardMaterial;
  crGuaritaFacade: THREE.MeshStandardMaterial;
  crMetalRoof: THREE.MeshStandardMaterial;
  crPaver: THREE.MeshStandardMaterial;
  crParkingDecal: THREE.MeshBasicMaterial;
  crRailing: THREE.MeshStandardMaterial;
  crAcCondenser: THREE.MeshStandardMaterial;
  crPoliceSide: THREE.MeshStandardMaterial;
  crPoliceFront: THREE.MeshStandardMaterial;
  crPoliceRear: THREE.MeshStandardMaterial;
  crFlagBrazil: THREE.MeshStandardMaterial;
  crFlagMT: THREE.MeshStandardMaterial;
  crFacadeFront2F: THREE.MeshStandardMaterial;
  crFacadeSide2F: THREE.MeshStandardMaterial;
  urbanAsphalt: THREE.MeshStandardMaterial;
  urbanCrosswalk: THREE.MeshBasicMaterial;
  urbanSidewalk: THREE.MeshStandardMaterial;
  houseFacadeA: THREE.MeshStandardMaterial;
  houseFacadeB: THREE.MeshStandardMaterial;
  houseFacadeC: THREE.MeshStandardMaterial;
  shopCornerFacade: THREE.MeshStandardMaterial;
  roofClayTile: THREE.MeshStandardMaterial;
  roofFiberCement: THREE.MeshStandardMaterial;
  skylineFacadeA: THREE.MeshStandardMaterial;
  skylineFacadeB: THREE.MeshStandardMaterial;
  civilCarSide: THREE.MeshStandardMaterial;
  urbanBusSide: THREE.MeshStandardMaterial;
  // 17. Forças de Segurança: SISPEN (Unidade Prisional) e CBMT (Corpo de Bombeiros)
  sispenFacadeFront: THREE.MeshStandardMaterial;
  sispenFacadeSide: THREE.MeshStandardMaterial;
  sispenPrisonWall: THREE.MeshStandardMaterial;
  sispenPavilionWall: THREE.MeshStandardMaterial;
  sispenWatchtowerCabin: THREE.MeshStandardMaterial;
  sispenConcertina: THREE.MeshStandardMaterial;
  sispenVtrSide: THREE.MeshStandardMaterial;
  sispenVtrFront: THREE.MeshStandardMaterial;
  sispenVtrRear: THREE.MeshStandardMaterial;
  cbmtFacadeFront: THREE.MeshStandardMaterial;
  cbmtFacadeSide: THREE.MeshStandardMaterial;
  cbmtAbtSide: THREE.MeshStandardMaterial;
  cbmtAbtFront: THREE.MeshStandardMaterial;
  cbmtAbtRear: THREE.MeshStandardMaterial;
  cbmtAmbulanceSide: THREE.MeshStandardMaterial;
  cbmtAmbulanceFront: THREE.MeshStandardMaterial;
  cbmtVtrSide: THREE.MeshStandardMaterial;
  cbmtVtrFront: THREE.MeshStandardMaterial;
  cbmtVtrRear: THREE.MeshStandardMaterial;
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
  const orangeSteel = buildPaintedSteelMaps('#e8431a', '#ff6b3d', '#8f2510', 101, 1, 2);
  const whiteSteel = buildPaintedSteelMaps('#f6f8fa', '#ffffff', '#c7cfd6', 202, 1, 2);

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
  terrMap.repeat.set(56, 56);
  terrMap.anisotropy = aniso;

  const terrBump = trackTex(texLoader.load('./textures/grass-ground-bump.png'));
  terrBump.colorSpace = THREE.NoColorSpace;
  terrBump.wrapS = THREE.RepeatWrapping;
  terrBump.wrapT = THREE.RepeatWrapping;
  terrBump.repeat.set(56, 56);
  terrBump.anisotropy = aniso;

  const terrRough = trackTex(texLoader.load('./textures/grass-ground-rough.png'));
  terrRough.colorSpace = THREE.NoColorSpace;
  terrRough.wrapS = THREE.RepeatWrapping;
  terrRough.wrapT = THREE.RepeatWrapping;
  terrRough.repeat.set(56, 56);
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
  telCtx.fillText('RÁDIO BT — TETRA/LTE', 690, 326);
  telCtx.fillStyle = '#94a3b8';
  telCtx.font = '500 14px Inter, sans-serif';
  telCtx.fillText('48 V • IP65', 690, 352);
  telCtx.fillText('RÁDIO DA ESTAÇÃO', 690, 372);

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
  ['ENERGIA', 'ANTENA 1', 'ANTENA 2', 'REDE'].forEach((label, idx) => {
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
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: orangeSteel.roughnessMap,
      roughness: 0.56,
      metalness: 0.18,
      envMapIntensity: 1.05,
      emissive: new THREE.Color(0x521608),
      emissiveIntensity: 0.36,
    })
  );

  const towerWhite = trackMat(
    new THREE.MeshStandardMaterial({
      map: whiteSteel.map,
      normalMap: whiteSteel.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: whiteSteel.roughnessMap,
      roughness: 0.52,
      metalness: 0.14,
      envMapIntensity: 1.0,
      emissive: new THREE.Color(0x28323d),
      emissiveIntensity: 0.24,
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
      bumpScale: 0.22,
      roughnessMap: terrRough,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.1,
    })
  );

  // Variação macro + meso-detalhe world-space cobrindo 100% das colinas distantes (zero morro liso / zero polígonos extras)
  terrain.customProgramCacheKey = () => 'sbs-terrain-multiscale-v2';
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
        float m1 = sin(wp.x * 0.048 + 0.7) * cos(wp.y * 0.045 - 0.4);
        float m2 = sin((wp.x + wp.y) * 0.13) * cos((wp.x - wp.y) * 0.11);
        float macroVar = clamp(0.5 + m1 * 0.30 + m2 * 0.20, 0.0, 1.0);
        // Meso-detalhe procedural imune a mipmap blur nas colinas distantes
        float g1 = sin(wp.x * 0.62 + wp.y * 0.37) * cos(wp.y * 0.58 - wp.x * 0.33);
        float g2 = sin(wp.x * 1.45 + g1 * 1.35) * cos(wp.y * 1.38 - g1 * 1.15);
        float g3 = sin((wp.x - wp.y) * 2.6 + g2) * 0.5;
        float hillMask = smoothstep(26.0, 96.0, length(wp));
        float meso = (g1 * 0.35 + g2 * 0.45 + g3 * 0.20) * (0.05 + 0.085 * hillMask);
        vec3 macroTint = mix(vec3(0.84, 0.90, 0.80), vec3(1.13, 1.05, 0.88), macroVar);
        diffuseColor.rgb *= (macroTint + vec3(meso, meso * 0.95, meso * 0.62));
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
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: 0.38,
      clearcoatRoughness: 0.28,
      emissive: new THREE.Color(0x24303f),
      emissiveIntensity: 0.22,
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
      color: 0xff2a2a,
      emissive: 0xff2211,
      emissiveIntensity: 3.4,
      roughness: 0.18,
      metalness: 0.08,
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

  // ---------------------------------------------------------------------------
  // 14. Materiais PBR da Rodovia Rural (1024x1024, RepeatWrapping, aniso máximo)
  //     Extensão aditiva preservando 100% o campo aberto original
  // ---------------------------------------------------------------------------
  // 14A. Asfalto desgastado com trilhos de pneu, faixa central amarela tracejada e linhas brancas
  const [aspC, aspCtx] = makeCanvas(1024, 1024);
  const [aspRC, aspRCtx] = makeCanvas(1024, 1024);
  const [aspBC, aspBCtx] = makeCanvas(1024, 1024);

  aspCtx.fillStyle = '#474c52';
  aspCtx.fillRect(0, 0, 1024, 1024);
  // Roughness base fosca (~0.88 = 224)
  aspRCtx.fillStyle = '#e0e0e0';
  aspRCtx.fillRect(0, 0, 1024, 1024);
  aspBCtx.fillStyle = '#808080';
  aspBCtx.fillRect(0, 0, 1024, 1024);

  // Variação tonal sutil de asfalto curado pelo sol (faixas longitudinais suaves)
  const aspRng = createRng(9412);
  for (let i = 0; i < 65; i++) {
    const x = aspRng() * 1024;
    const w = 18 + aspRng() * 64;
    const bright = aspRng() > 0.5;
    aspCtx.fillStyle = bright ? 'rgba(210, 214, 218, 0.032)' : 'rgba(18, 20, 24, 0.04)';
    aspCtx.fillRect(x, 0, w, 1024);
  }

  // Trilhos mais escuros e levemente polidos pelos pneus (roughness 0.68-0.75) nas duas pistas
  const wheelTrackCenters = [215, 365, 659, 809];
  for (const cx of wheelTrackCenters) {
    const tGrad = aspCtx.createLinearGradient(cx - 58, 0, cx + 58, 0);
    tGrad.addColorStop(0, 'rgba(24, 27, 31, 0)');
    tGrad.addColorStop(0.5, 'rgba(24, 27, 31, 0.24)');
    tGrad.addColorStop(1, 'rgba(24, 27, 31, 0)');
    aspCtx.fillStyle = tGrad;
    aspCtx.fillRect(cx - 58, 0, 116, 1024);

    // Polimento suave no roughnessMap (valor ~180 = 0.71)
    const rGrad = aspRCtx.createLinearGradient(cx - 54, 0, cx + 54, 0);
    rGrad.addColorStop(0, 'rgba(176, 176, 176, 0)');
    rGrad.addColorStop(0.5, 'rgba(176, 176, 176, 0.85)');
    rGrad.addColorStop(1, 'rgba(176, 176, 176, 0)');
    aspRCtx.fillStyle = rGrad;
    aspRCtx.fillRect(cx - 54, 0, 108, 1024);
  }

  // Microgranulação mineral (pedrisco fino de asfalto) sincronizada em map + bump + roughness
  for (let i = 0; i < 72000; i++) {
    const x = aspRng() * 1024;
    const y = aspRng() * 1024;
    const s = aspRng() > 0.82 ? 3 : 2;
    const v = aspRng();
    if (v < 0.44) {
      const a = 0.08 + aspRng() * 0.14;
      aspCtx.fillStyle = `rgba(22, 24, 28, ${a})`;
      aspBCtx.fillStyle = `rgba(38, 38, 38, ${a * 1.4})`;
    } else if (v < 0.82) {
      const a = 0.06 + aspRng() * 0.12;
      aspCtx.fillStyle = `rgba(175, 179, 184, ${a})`;
      aspBCtx.fillStyle = `rgba(218, 218, 218, ${a * 1.4})`;
    } else {
      // Grão mineral ocre/quartzo sutil
      const a = 0.04 + aspRng() * 0.08;
      aspCtx.fillStyle = `rgba(156, 138, 116, ${a})`;
      aspBCtx.fillStyle = `rgba(200, 200, 200, ${a * 1.2})`;
    }
    aspCtx.fillRect(x, y, s, s);
    aspBCtx.fillRect(x, y, s, s);
  }

  // Microfissuras térmicas discretas no asfalto
  aspCtx.strokeStyle = 'rgba(20, 22, 26, 0.28)';
  aspBCtx.strokeStyle = 'rgba(24, 24, 24, 0.55)';
  for (let c = 0; c < 18; c++) {
    let cx = 80 + aspRng() * 864;
    let cy = aspRng() * 1024;
    aspCtx.lineWidth = 1.3;
    aspBCtx.lineWidth = 2.0;
    aspCtx.beginPath();
    aspBCtx.beginPath();
    aspCtx.moveTo(cx, cy);
    aspBCtx.moveTo(cx, cy);
    for (let step = 0; step < 8; step++) {
      cx += (aspRng() - 0.5) * 26;
      cy += 10 + aspRng() * 24;
      aspCtx.lineTo(cx, cy);
      aspBCtx.lineTo(cx, cy);
    }
    aspCtx.stroke();
    aspBCtx.stroke();
  }

  // Poeira avermelhada sutil invadindo as bordas extremas do asfalto (integração natural com acostamento)
  const leftDust = aspCtx.createLinearGradient(0, 0, 56, 0);
  leftDust.addColorStop(0, 'rgba(138, 88, 58, 0.52)');
  leftDust.addColorStop(1, 'rgba(138, 88, 58, 0)');
  aspCtx.fillStyle = leftDust;
  aspCtx.fillRect(0, 0, 56, 1024);

  const rightDust = aspCtx.createLinearGradient(968, 0, 1024, 0);
  rightDust.addColorStop(0, 'rgba(138, 88, 58, 0)');
  rightDust.addColorStop(1, 'rgba(138, 88, 58, 0.52)');
  aspCtx.fillStyle = rightDust;
  aspCtx.fillRect(968, 0, 56, 1024);

  // Linhas laterais brancas contínuas levemente desgastadas
  const drawWornLine = (
    x: number,
    y0: number,
    w: number,
    h: number,
    fillColor: string
  ) => {
    aspCtx.fillStyle = fillColor;
    aspCtx.fillRect(x, y0, w, h);
    // Desgaste por abrasão de pneus e granulação do asfalto aparecendo na tinta
    for (let d = 0; d < Math.floor((w * h) / 28); d++) {
      const rx = x + aspRng() * w;
      const ry = y0 + aspRng() * h;
      aspCtx.fillStyle = `rgba(62, 66, 72, ${0.18 + aspRng() * 0.36})`;
      aspCtx.fillRect(rx, ry, 2 + aspRng() * 3, 2 + aspRng() * 3);
    }
  };
  drawWornLine(58, 0, 18, 1024, 'rgba(222, 224, 222, 0.82)');
  drawWornLine(948, 0, 18, 1024, 'rgba(222, 224, 222, 0.82)');
  // Faixa central amarela tracejada desgastada pelo sol
  drawWornLine(502, 72, 20, 405, 'rgba(214, 168, 54, 0.88)');

  const aspMap = trackTex(finalizeColorTexture(aspC, 1, 1, aniso));
  aspMap.wrapS = THREE.ClampToEdgeWrapping;
  aspMap.wrapT = THREE.RepeatWrapping;

  const aspRough = trackTex(new THREE.CanvasTexture(aspRC));
  aspRough.colorSpace = THREE.NoColorSpace;
  aspRough.wrapS = THREE.ClampToEdgeWrapping;
  aspRough.wrapT = THREE.RepeatWrapping;
  aspRough.anisotropy = aniso;

  const aspBump = trackTex(new THREE.CanvasTexture(aspBC));
  aspBump.colorSpace = THREE.NoColorSpace;
  aspBump.wrapS = THREE.ClampToEdgeWrapping;
  aspBump.wrapT = THREE.RepeatWrapping;
  aspBump.anisotropy = aniso;

  const highwayAsphalt = trackMat(
    new THREE.MeshStandardMaterial({
      map: aspMap,
      roughnessMap: aspRough,
      roughness: 1.0,
      bumpMap: aspBump,
      bumpScale: 0.032,
      metalness: 0.0,
      envMapIntensity: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  // 14B. Acostamento em terra avermelhada/ocre com borda externa esfumada (alpha suave no campo)
  const [shC, shCtx] = makeCanvas(512, 1024);
  const [shBC, shBCtx] = makeCanvas(512, 1024);

  const shRng = createRng(9518);
  const shGrad = shCtx.createLinearGradient(0, 0, 512, 0);
  shGrad.addColorStop(0.0, '#7c4f35');
  shGrad.addColorStop(0.35, '#925d3e');
  shGrad.addColorStop(0.7, '#9e6b48');
  shGrad.addColorStop(1.0, '#84593c');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 512, 1024);
  shBCtx.fillStyle = '#808080';
  shBCtx.fillRect(0, 0, 512, 1024);

  // Grãos de terra vermelha, pedrisco e cascalho fino no acostamento
  for (let i = 0; i < 36000; i++) {
    const x = shRng() * 512;
    const y = shRng() * 1024;
    const s = shRng() > 0.8 ? 4 : 2;
    const v = shRng();
    if (v < 0.4) {
      shCtx.fillStyle = `rgba(74, 42, 26, ${0.1 + shRng() * 0.16})`;
      shBCtx.fillStyle = `rgba(36, 36, 36, 0.28)`;
    } else if (v < 0.78) {
      shCtx.fillStyle = `rgba(182, 134, 94, ${0.08 + shRng() * 0.14})`;
      shBCtx.fillStyle = `rgba(218, 218, 218, 0.28)`;
    } else {
      shCtx.fillStyle = `rgba(138, 132, 120, ${0.12 + shRng() * 0.16})`;
      shBCtx.fillStyle = `rgba(235, 235, 235, 0.34)`;
    }
    shCtx.fillRect(x, y, s, s);
    shBCtx.fillRect(x, y, s, s);
  }

  // Máscara alfa orgânica (u=0 firme junto ao asfalto, u=1 funde suavemente no gramado)
  const shImg = shCtx.getImageData(0, 0, 512, 1024);
  const shData = shImg.data;
  for (let y = 0; y < 1024; y++) {
    const wave =
      Math.sin((y / 1024) * Math.PI * 6) * 0.055 +
      Math.cos((y / 1024) * Math.PI * 14 + 0.8) * 0.03;
    for (let x = 0; x < 512; x++) {
      const u = x / 511;
      const edgeU = THREE.MathUtils.clamp(u + wave, 0, 1);
      const fadeOut = 1.0 - THREE.MathUtils.smoothstep(edgeU, 0.46, 0.98);
      const fadeIn = THREE.MathUtils.smoothstep(u, 0.0, 0.05);
      shData[(y * 512 + x) * 4 + 3] = Math.round(fadeOut * fadeIn * 255);
    }
  }
  shCtx.putImageData(shImg, 0, 0);

  const shMap = trackTex(finalizeColorTexture(shC, 1, 1, aniso));
  shMap.wrapS = THREE.ClampToEdgeWrapping;
  shMap.wrapT = THREE.RepeatWrapping;

  const shBump = trackTex(new THREE.CanvasTexture(shBC));
  shBump.colorSpace = THREE.NoColorSpace;
  shBump.wrapS = THREE.ClampToEdgeWrapping;
  shBump.wrapT = THREE.RepeatWrapping;
  shBump.anisotropy = aniso;

  const highwayShoulder = trackMat(
    new THREE.MeshStandardMaterial({
      map: shMap,
      bumpMap: shBump,
      bumpScale: 0.04,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.14,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // 14C. Alça de acesso em terra batida + cascalho com dois rodados e bordas esfumadas
  const [acC, acCtx] = makeCanvas(512, 1024);
  const [acBC, acBCtx] = makeCanvas(512, 1024);
  const acRng = createRng(9631);

  acCtx.fillStyle = '#9c714e';
  acCtx.fillRect(0, 0, 512, 1024);
  acBCtx.fillStyle = '#808080';
  acBCtx.fillRect(0, 0, 512, 1024);

  // Duas faixas de rodado mais escuras e compactadas + faixa central com cascalho/mato ralo
  for (const rcx of [158, 354]) {
    const rGrad = acCtx.createLinearGradient(rcx - 52, 0, rcx + 52, 0);
    rGrad.addColorStop(0, 'rgba(92, 56, 36, 0)');
    rGrad.addColorStop(0.5, 'rgba(92, 56, 36, 0.52)');
    rGrad.addColorStop(1, 'rgba(92, 56, 36, 0)');
    acCtx.fillStyle = rGrad;
    acCtx.fillRect(rcx - 52, 0, 104, 1024);
  }
  const midGrad = acCtx.createLinearGradient(206, 0, 306, 0);
  midGrad.addColorStop(0, 'rgba(132, 118, 74, 0)');
  midGrad.addColorStop(0.5, 'rgba(124, 114, 70, 0.34)');
  midGrad.addColorStop(1, 'rgba(132, 118, 74, 0)');
  acCtx.fillStyle = midGrad;
  acCtx.fillRect(206, 0, 100, 1024);

  for (let i = 0; i < 38000; i++) {
    const x = acRng() * 512;
    const y = acRng() * 1024;
    const s = acRng() > 0.78 ? 4 : 2;
    const v = acRng();
    if (v < 0.36) {
      acCtx.fillStyle = `rgba(82, 50, 32, ${0.12 + acRng() * 0.16})`;
      acBCtx.fillStyle = 'rgba(35, 35, 35, 0.3)';
    } else if (v < 0.74) {
      acCtx.fillStyle = `rgba(196, 158, 118, ${0.1 + acRng() * 0.14})`;
      acBCtx.fillStyle = 'rgba(220, 220, 220, 0.3)';
    } else {
      // Pedrinhas/cascalho cinza claro no acesso
      acCtx.fillStyle = `rgba(154, 150, 140, ${0.16 + acRng() * 0.2})`;
      acBCtx.fillStyle = 'rgba(240, 240, 240, 0.38)';
    }
    acCtx.fillRect(x, y, s, s);
    acBCtx.fillRect(x, y, s, s);
  }

  // Bordas orgânicas suaves nas duas laterais (u=0 e u=1)
  const acImg = acCtx.getImageData(0, 0, 512, 1024);
  const acData = acImg.data;
  for (let y = 0; y < 1024; y++) {
    const wL = Math.sin((y / 1024) * Math.PI * 8) * 0.045;
    const wR = Math.cos((y / 1024) * Math.PI * 10 + 1.1) * 0.045;
    for (let x = 0; x < 512; x++) {
      const u = x / 511;
      const aL = THREE.MathUtils.smoothstep(u + wL, 0.04, 0.22);
      const aR = 1.0 - THREE.MathUtils.smoothstep(u + wR, 0.78, 0.96);
      acData[(y * 512 + x) * 4 + 3] = Math.round(aL * aR * 255);
    }
  }
  acCtx.putImageData(acImg, 0, 0);

  const acMap = trackTex(finalizeColorTexture(acC, 1, 1, aniso));
  acMap.wrapS = THREE.ClampToEdgeWrapping;
  acMap.wrapT = THREE.RepeatWrapping;

  const acBump = trackTex(new THREE.CanvasTexture(acBC));
  acBump.colorSpace = THREE.NoColorSpace;
  acBump.wrapS = THREE.ClampToEdgeWrapping;
  acBump.wrapT = THREE.RepeatWrapping;
  acBump.anisotropy = aniso;

  const accessDirtRoad = trackMat(
    new THREE.MeshStandardMaterial({
      map: acMap,
      bumpMap: acBump,
      bumpScale: 0.045,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.14,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // ---------------------------------------------------------------------------
  // 15. Materiais PBR do COMANDO REGIONAL (1024x1024 sobre geometria limpa)
  // ---------------------------------------------------------------------------
  const paintStuccoBase = (
    ctx: CanvasRenderingContext2D,
    bCtx: CanvasRenderingContext2D,
    rCtx: CanvasRenderingContext2D,
    w: number,
    h: number,
    seed: number
  ) => {
    const rng = createRng(seed);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#dddfdb');
    g.addColorStop(0.75, '#d2d4d0');
    g.addColorStop(1, '#c3c4be');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, w, h);
    // Reboco bem fosco (0.91 = 232)
    rCtx.fillStyle = '#e8e8e8';
    rCtx.fillRect(0, 0, w, h);

    // Microgranulação de reboco + manchas sutis de intemperismo
    for (let i = 0; i < 42000; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const s = rng() > 0.82 ? 3 : 2;
      const dark = rng() > 0.48;
      ctx.fillStyle = dark ? `rgba(52,55,58,${0.02 + rng() * 0.045})` : `rgba(255,255,252,${0.02 + rng() * 0.04})`;
      bCtx.fillStyle = dark ? 'rgba(48,48,48,0.22)' : 'rgba(205,205,205,0.22)';
      ctx.fillRect(x, y, s, s);
      bCtx.fillRect(x, y, s, s);
    }

    // Sombra de umidade / AO pintado junto ao rodapé
    const ao = ctx.createLinearGradient(0, h * 0.84, 0, h);
    ao.addColorStop(0, 'rgba(62, 56, 48, 0)');
    ao.addColorStop(0.65, 'rgba(58, 52, 44, 0.16)');
    ao.addColorStop(1, 'rgba(42, 38, 32, 0.42)');
    ctx.fillStyle = ao;
    ctx.fillRect(0, h * 0.84, w, h * 0.16);
  };

  const paintArchWindow = (
    ctx: CanvasRenderingContext2D,
    bCtx: CanvasRenderingContext2D,
    rCtx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    panes = 2
  ) => {
    // Sombra projetada do recuo da janela
    ctx.fillStyle = 'rgba(20, 24, 30, 0.36)';
    ctx.fillRect(x - 4, y - 4, w + 8, h + 10);
    // Peitoril de concreto claro
    ctx.fillStyle = '#bfc3c6';
    ctx.fillRect(x - 6, y + h, w + 12, 12);
    ctx.fillStyle = 'rgba(25, 28, 32, 0.25)';
    ctx.fillRect(x - 6, y + h + 12, w + 12, 8);

    // Moldura de alumínio anodizado
    ctx.fillStyle = '#8b939c';
    ctx.fillRect(x, y, w, h);
    bCtx.fillStyle = '#383838';
    bCtx.fillRect(x, y, w, h);

    // Vidro escuro refletivo (roughness baixo 0.15 = #262626 no roughnessMap!)
    const pad = 10;
    const gx = x + pad;
    const gy = y + pad;
    const gw = w - pad * 2;
    const gh = h - pad * 2;

    const glassGrad = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
    glassGrad.addColorStop(0, '#1c2836');
    glassGrad.addColorStop(0.45, '#131d28');
    glassGrad.addColorStop(1, '#0e151e');
    ctx.fillStyle = glassGrad;
    ctx.fillRect(gx, gy, gw, gh);

    // Reflexo diagonal suave do céu no vidro
    ctx.fillStyle = 'rgba(186, 212, 236, 0.13)';
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + gw * 0.62, gy);
    ctx.lineTo(gx, gy + gh * 0.72);
    ctx.closePath();
    ctx.fill();

    rCtx.fillStyle = '#262626'; // roughness ~0.15 exclusivamente no vidro!
    rCtx.fillRect(gx, gy, gw, gh);

    // Divisórias de esquadria de alumínio
    ctx.fillStyle = '#7e8690';
    for (let p = 1; p < panes; p++) {
      const mx = gx + (gw / panes) * p - 4;
      ctx.fillRect(mx, gy, 8, gh);
      rCtx.fillStyle = '#a8a8a8';
      rCtx.fillRect(mx, gy, 8, gh);
    }
    ctx.fillRect(gx, gy + gh * 0.26, gw, 6);
  };

  // 15A. Reboco Fosco Geral (paredes traseiras, platibandas, pilares, muretas)
  const [stC, stCtx] = makeCanvas(512, 512);
  const [stBC, stBCtx] = makeCanvas(512, 512);
  const [, stRCtx] = makeCanvas(512, 512);
  paintStuccoBase(stCtx, stBCtx, stRCtx, 512, 512, 8101);
  const stMap = trackTex(finalizeColorTexture(stC, 2, 1, aniso));
  const stBump = trackTex(new THREE.CanvasTexture(stBC));
  stBump.colorSpace = THREE.NoColorSpace;
  stBump.wrapS = stBump.wrapT = THREE.RepeatWrapping;
  stBump.repeat.set(2, 1);
  stBump.anisotropy = aniso;

  const crStucco = trackMat(
    new THREE.MeshStandardMaterial({
      map: stMap,
      bumpMap: stBump,
      bumpScale: 0.018,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.16,
    })
  );

  // 15B. Fachada Principal "COMANDO REGIONAL" (1024x1024)
  const [cfC, cfCtx] = makeCanvas(1024, 1024);
  const [cfBC, cfBCtx] = makeCanvas(1024, 1024);
  const [cfRC, cfRCtx] = makeCanvas(1024, 1024);
  paintStuccoBase(cfCtx, cfBCtx, cfRCtx, 1024, 1024, 8112);

  // Filete superior de rufo metálico + faixa institucional azul-marinho fosco
  cfCtx.fillStyle = '#a8aeb4';
  cfCtx.fillRect(0, 0, 1024, 24);
  cfCtx.fillStyle = '#223862';
  cfCtx.fillRect(0, 34, 1024, 158);
  cfCtx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  cfCtx.fillRect(0, 192, 1024, 12);
  cfRCtx.fillStyle = '#dcdcdc'; // Faixa azul-marinho fosca (~0.86)
  cfRCtx.fillRect(0, 34, 1024, 158);

  // Identificação da Polícia Militar na fachada.
  cfCtx.fillStyle = '#f3f5f8';
  cfCtx.font = '700 84px "Space Grotesk", "IBM Plex Sans", sans-serif';
  cfCtx.textAlign = 'center';
  cfCtx.fillText('POLÍCIA MILITAR • PMMT', 512, 142, 960);
  cfCtx.textAlign = 'left';

  // Sombra suave da marquise frontal na área central
  const porchShadow = cfCtx.createLinearGradient(0, 390, 0, 520);
  porchShadow.addColorStop(0, 'rgba(18, 22, 28, 0.34)');
  porchShadow.addColorStop(1, 'rgba(18, 22, 28, 0)');
  cfCtx.fillStyle = porchShadow;
  cfCtx.fillRect(305, 390, 414, 130);

  // 2 janelas largas à esquerda e 2 à direita (vidro escuro com roughnessMap 0.15)
  paintArchWindow(cfCtx, cfBCtx, cfRCtx, 58, 430, 108, 270, 2);
  paintArchWindow(cfCtx, cfBCtx, cfRCtx, 184, 430, 108, 270, 2);
  paintArchWindow(cfCtx, cfBCtx, cfRCtx, 732, 430, 108, 270, 2);
  paintArchWindow(cfCtx, cfBCtx, cfRCtx, 858, 430, 108, 270, 2);

  // Porta dupla de vidro central sob a marquise
  paintArchWindow(cfCtx, cfBCtx, cfRCtx, 414, 470, 196, 518, 2);
  // Puxadores verticais claros nas duas folhas da porta central
  cfCtx.fillStyle = '#d4dae0';
  cfCtx.fillRect(496, 680, 7, 92);
  cfCtx.fillRect(521, 680, 7, 92);

  // Pequena placa institucional discreta ao lado da entrada
  cfCtx.fillStyle = '#1e3256';
  cfCtx.fillRect(334, 520, 62, 76);
  cfCtx.fillStyle = '#e5e7eb';
  cfCtx.fillRect(344, 534, 42, 8);
  cfCtx.fillRect(344, 550, 32, 6);

  const cfMap = trackTex(finalizeColorTexture(cfC, 1, 1, aniso));
  cfMap.wrapS = cfMap.wrapT = THREE.ClampToEdgeWrapping;
  const cfBump = trackTex(new THREE.CanvasTexture(cfBC));
  cfBump.colorSpace = THREE.NoColorSpace;
  cfBump.anisotropy = aniso;
  const cfRough = trackTex(new THREE.CanvasTexture(cfRC));
  cfRough.colorSpace = THREE.NoColorSpace;
  cfRough.anisotropy = aniso;

  const crFacadeFront = trackMat(
    new THREE.MeshStandardMaterial({
      map: cfMap,
      bumpMap: cfBump,
      bumpScale: 0.016,
      roughnessMap: cfRough,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.45,
    })
  );

  // 15C. Fachada Lateral do CR (1024x1024 — faixa azul contínua + 2 janelas)
  const [csC, csCtx] = makeCanvas(1024, 1024);
  const [csBC, csBCtx] = makeCanvas(1024, 1024);
  const [csRC, csRCtx] = makeCanvas(1024, 1024);
  paintStuccoBase(csCtx, csBCtx, csRCtx, 1024, 1024, 8129);
  csCtx.fillStyle = '#a8aeb4';
  csCtx.fillRect(0, 0, 1024, 24);
  csCtx.fillStyle = '#223862';
  csCtx.fillRect(0, 34, 1024, 158);
  csCtx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  csCtx.fillRect(0, 192, 1024, 12);
  csRCtx.fillStyle = '#dcdcdc';
  csRCtx.fillRect(0, 34, 1024, 158);
  paintArchWindow(csCtx, csBCtx, csRCtx, 190, 430, 210, 270, 2);
  paintArchWindow(csCtx, csBCtx, csRCtx, 624, 430, 210, 270, 2);

  const csMap = trackTex(finalizeColorTexture(csC, 1, 1, aniso));
  csMap.wrapS = csMap.wrapT = THREE.ClampToEdgeWrapping;
  const csBump = trackTex(new THREE.CanvasTexture(csBC));
  csBump.colorSpace = THREE.NoColorSpace;
  csBump.anisotropy = aniso;
  const csRough = trackTex(new THREE.CanvasTexture(csRC));
  csRough.colorSpace = THREE.NoColorSpace;
  csRough.anisotropy = aniso;

  const crFacadeSide = trackMat(
    new THREE.MeshStandardMaterial({
      map: csMap,
      bumpMap: csBump,
      bumpScale: 0.016,
      roughnessMap: csRough,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.45,
    })
  );

  // 15D. Fachada da Guarita (1024x1024 — reboco + faixa azul + janelas de observação)
  const [guC, guCtx] = makeCanvas(1024, 1024);
  const [guBC, guBCtx] = makeCanvas(1024, 1024);
  const [guRC, guRCtx] = makeCanvas(1024, 1024);
  paintStuccoBase(guCtx, guBCtx, guRCtx, 1024, 1024, 8144);
  guCtx.fillStyle = '#223862';
  guCtx.fillRect(0, 40, 1024, 124);
  guRCtx.fillStyle = '#dcdcdc';
  guRCtx.fillRect(0, 40, 1024, 124);
  paintArchWindow(guCtx, guBCtx, guRCtx, 118, 250, 470, 310, 2);
  paintArchWindow(guCtx, guBCtx, guRCtx, 650, 250, 256, 730, 1);

  const guMap = trackTex(finalizeColorTexture(guC, 1, 1, aniso));
  guMap.wrapS = guMap.wrapT = THREE.ClampToEdgeWrapping;
  const guBump = trackTex(new THREE.CanvasTexture(guBC));
  guBump.colorSpace = THREE.NoColorSpace;
  guBump.anisotropy = aniso;
  const guRough = trackTex(new THREE.CanvasTexture(guRC));
  guRough.colorSpace = THREE.NoColorSpace;
  guRough.anisotropy = aniso;

  const crGuaritaFacade = trackMat(
    new THREE.MeshStandardMaterial({
      map: guMap,
      bumpMap: guBump,
      bumpScale: 0.016,
      roughnessMap: guRough,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.45,
    })
  );

  // 15E. Telha Metálica Trapezoidal da Cobertura (512x512)
  const [rfC, rfCtx] = makeCanvas(512, 512);
  const [rfBC, rfBCtx] = makeCanvas(512, 512);
  rfCtx.fillStyle = '#a9b0b7';
  rfCtx.fillRect(0, 0, 512, 512);
  rfBCtx.fillStyle = '#808080';
  rfBCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 32) {
    rfCtx.fillStyle = '#c4cbd2';
    rfCtx.fillRect(x + 4, 0, 12, 512);
    rfCtx.fillStyle = '#7e868e';
    rfCtx.fillRect(x + 16, 0, 6, 512);
    rfBCtx.fillStyle = '#e6e6e6';
    rfBCtx.fillRect(x + 4, 0, 12, 512);
    rfBCtx.fillStyle = '#303030';
    rfBCtx.fillRect(x + 16, 0, 8, 512);
  }
  rfCtx.strokeStyle = 'rgba(42, 48, 54, 0.28)';
  rfCtx.lineWidth = 3;
  rfCtx.beginPath();
  rfCtx.moveTo(0, 256);
  rfCtx.lineTo(512, 256);
  rfCtx.stroke();

  const rfMap = trackTex(finalizeColorTexture(rfC, 6, 3, aniso));
  const rfBump = trackTex(new THREE.CanvasTexture(rfBC));
  rfBump.colorSpace = THREE.NoColorSpace;
  rfBump.wrapS = rfBump.wrapT = THREE.RepeatWrapping;
  rfBump.repeat.set(6, 3);
  rfBump.anisotropy = aniso;

  const crMetalRoof = trackMat(
    new THREE.MeshStandardMaterial({
      map: rfMap,
      bumpMap: rfBump,
      bumpScale: 0.03,
      roughness: 0.56,
      metalness: 0.52,
      envMapIntensity: 0.5,
    })
  );

  // 15F. Piso Intertravado / Bloquete Cinza (1024x1024 RepeatWrapping + bump + roughness)
  const [pvC, pvCtx] = makeCanvas(1024, 1024);
  const [pvBC, pvBCtx] = makeCanvas(1024, 1024);
  const [pvRC, pvRCtx] = makeCanvas(1024, 1024);
  const pvRng = createRng(8204);

  pvCtx.fillStyle = '#5c5f63'; // Junta de areia escura entre bloquetes
  pvCtx.fillRect(0, 0, 1024, 1024);
  pvBCtx.fillStyle = '#282828';
  pvBCtx.fillRect(0, 0, 1024, 1024);
  pvRCtx.fillStyle = '#ededed';
  pvRCtx.fillRect(0, 0, 1024, 1024);

  const brickW = 64;
  const brickH = 32;
  const gap = 4;
  for (let row = 0; row < 1024 / brickH; row++) {
    const xOff = (row % 2) * (brickW * 0.5);
    for (let col = -1; col <= 1024 / brickW; col++) {
      const bx = col * brickW + xOff;
      const by = row * brickH;
      const tone = 152 + Math.floor((pvRng() - 0.5) * 26);
      const warm = Math.floor((pvRng() - 0.5) * 8);
      pvCtx.fillStyle = `rgb(${tone + warm}, ${tone}, ${tone - warm})`;
      pvCtx.fillRect(bx + gap * 0.5, by + gap * 0.5, brickW - gap, brickH - gap);

      pvBCtx.fillStyle = '#d4d4d4';
      pvBCtx.fillRect(bx + gap * 0.5, by + gap * 0.5, brickW - gap, brickH - gap);

      const rTone = 216 + Math.floor(pvRng() * 20); // roughness 0.85..0.92
      pvRCtx.fillStyle = `rgb(${rTone},${rTone},${rTone})`;
      pvRCtx.fillRect(bx + gap * 0.5, by + gap * 0.5, brickW - gap, brickH - gap);
    }
  }
  // Microgrãos de concreto sobre o piso intertravado
  for (let i = 0; i < 36000; i++) {
    const x = pvRng() * 1024;
    const y = pvRng() * 1024;
    pvCtx.fillStyle = pvRng() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(28,30,34,0.06)';
    pvCtx.fillRect(x, y, 2, 2);
  }

  const pvMap = trackTex(finalizeColorTexture(pvC, 7, 6, aniso));
  const pvBump = trackTex(new THREE.CanvasTexture(pvBC));
  pvBump.colorSpace = THREE.NoColorSpace;
  pvBump.wrapS = pvBump.wrapT = THREE.RepeatWrapping;
  pvBump.repeat.set(7, 6);
  pvBump.anisotropy = aniso;
  const pvRough = trackTex(new THREE.CanvasTexture(pvRC));
  pvRough.colorSpace = THREE.NoColorSpace;
  pvRough.wrapS = pvRough.wrapT = THREE.RepeatWrapping;
  pvRough.repeat.set(7, 6);
  pvRough.anisotropy = aniso;

  const crPaver = trackMat(
    new THREE.MeshStandardMaterial({
      map: pvMap,
      bumpMap: pvBump,
      bumpScale: 0.028,
      roughnessMap: pvRough,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.16,
    })
  );

  // 15G. Decalque de Faixas Brancas de Estacionamento do Pátio CR (1024x1024 RGBA)
  const [pkC, pkCtx] = makeCanvas(1024, 1024);
  pkCtx.clearRect(0, 0, 1024, 1024);
  pkCtx.strokeStyle = 'rgba(238, 240, 242, 0.84)';
  pkCtx.fillStyle = 'rgba(238, 240, 242, 0.84)';
  pkCtx.lineWidth = 10;

  // 4 vagas de estacionamento na parte frontal-direita do pátio (z positivo -> y > 560)
  const stallXs = [415, 555, 695, 835, 965];
  for (const sx of stallXs) {
    pkCtx.fillRect(sx - 4, 620, 8, 275);
  }
  pkCtx.fillRect(411, 888, 558, 9);

  // Faixa zebrada de acesso de pedestres junto à entrada frontal do prédio
  pkCtx.strokeStyle = 'rgba(238, 240, 242, 0.78)';
  pkCtx.lineWidth = 8;
  pkCtx.strokeRect(210, 480, 148, 120);
  for (let d = -120; d < 260; d += 26) {
    pkCtx.beginPath();
    pkCtx.moveTo(Math.max(210, 210 + d), Math.min(600, 480 + Math.max(0, -d)));
    pkCtx.lineTo(Math.min(358, 210 + d + 120), Math.max(480, 480 + Math.max(0, 120 - Math.max(0, (210 + d + 120) - 358))));
    pkCtx.stroke();
  }
  // Faixa de parada perto da guarita
  pkCtx.fillRect(108, 165, 220, 12);

  const pkMap = trackTex(finalizeColorTexture(pkC, 1, 1, aniso));
  pkMap.wrapS = pkMap.wrapT = THREE.ClampToEdgeWrapping;
  const crParkingDecal = trackMat(
    new THREE.MeshBasicMaterial({
      map: pkMap,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  // 15H. Gradil Metálico em Textura alphaTest (512x512 — zero dezenas de cilindros 3D!)
  const [grC, grCtx] = makeCanvas(512, 512);
  grCtx.clearRect(0, 0, 512, 512);
  // Travessas horizontais superior e inferior
  grCtx.fillStyle = '#3c434d';
  grCtx.fillRect(0, 22, 512, 22);
  grCtx.fillRect(0, 466, 512, 22);
  grCtx.fillStyle = '#626b78';
  grCtx.fillRect(0, 22, 512, 5);
  grCtx.fillRect(0, 466, 512, 5);
  // Barras verticais finas regulares
  for (let x = 16; x < 512; x += 32) {
    grCtx.fillStyle = '#353c46';
    grCtx.fillRect(x, 22, 8, 466);
    grCtx.fillStyle = '#5c6572';
    grCtx.fillRect(x, 22, 2, 466);
  }
  const grMap = trackTex(finalizeColorTexture(grC, 3, 1, aniso));
  const crRailing = trackMat(
    new THREE.MeshStandardMaterial({
      map: grMap,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.58,
      metalness: 0.62,
      envMapIntensity: 0.5,
    })
  );

  // 15I. Condensadora de Ar-Condicionado Split (512x512)
  const [ac2C, ac2Ctx] = makeCanvas(512, 512);
  ac2Ctx.fillStyle = '#d6d9dc';
  ac2Ctx.fillRect(0, 0, 512, 512);
  ac2Ctx.strokeStyle = '#9aa0a6';
  ac2Ctx.lineWidth = 8;
  ac2Ctx.strokeRect(10, 10, 492, 492);
  // Grade circular da ventoinha
  ac2Ctx.fillStyle = '#1f242b';
  ac2Ctx.beginPath();
  ac2Ctx.arc(196, 260, 152, 0, Math.PI * 2);
  ac2Ctx.fill();
  // Pás internas sutis
  ac2Ctx.fillStyle = '#38404a';
  for (let p = 0; p < 3; p++) {
    ac2Ctx.save();
    ac2Ctx.translate(196, 260);
    ac2Ctx.rotate((p / 3) * Math.PI * 2 + 0.4);
    ac2Ctx.beginPath();
    ac2Ctx.ellipse(66, 0, 62, 28, 0.2, 0, Math.PI * 2);
    ac2Ctx.fill();
    ac2Ctx.restore();
  }
  // Anéis concêntricos da grade protetora
  ac2Ctx.strokeStyle = '#9aa2ab';
  ac2Ctx.lineWidth = 4;
  for (const r of [36, 74, 112, 148]) {
    ac2Ctx.beginPath();
    ac2Ctx.arc(196, 260, r, 0, Math.PI * 2);
    ac2Ctx.stroke();
  }
  // Placa lateral direita da unidade
  ac2Ctx.fillStyle = '#56606b';
  ac2Ctx.fillRect(390, 86, 78, 22);
  const ac2Map = trackTex(finalizeColorTexture(ac2C, 1, 1, aniso));
  ac2Map.wrapS = ac2Map.wrapT = THREE.ClampToEdgeWrapping;
  const crAcCondenser = trackMat(
    new THREE.MeshStandardMaterial({
      map: ac2Map,
      roughness: 0.62,
      metalness: 0.22,
    })
  );

  // 15J. Texturas das Viaturas Pickup Ultra Low-Poly (Lateral, Frontal, Traseira)
  const [vpSC, vpSCtx] = makeCanvas(1024, 512);
  const [vpSRC, vpSRCtx] = makeCanvas(1024, 512);
  vpSCtx.fillStyle = '#eceef0';
  vpSCtx.fillRect(0, 0, 1024, 512);
  vpSRCtx.fillStyle = '#7a7a7a'; // Pintura automotiva semi-fosca (~0.48)
  vpSRCtx.fillRect(0, 0, 1024, 512);
  // Faixa azul-marinho inferior + filete amarelo-ouro institucional
  vpSCtx.fillStyle = '#1b3159';
  vpSCtx.fillRect(0, 310, 1024, 152);
  vpSCtx.fillStyle = '#dfb12c';
  vpSCtx.fillRect(0, 286, 1024, 24);
  // Vidros laterais escuros na parte superior
  vpSCtx.fillStyle = '#151d26';
  vpSCtx.fillRect(280, 42, 410, 186);
  vpSCtx.fillStyle = '#323a44';
  vpSCtx.fillRect(475, 42, 16, 186); // Coluna B
  vpSRCtx.fillStyle = '#242424'; // Vidro refletivo
  vpSRCtx.fillRect(280, 42, 410, 186);
  // Linhas de porta + maçanetas
  vpSCtx.strokeStyle = 'rgba(40, 46, 54, 0.45)';
  vpSCtx.lineWidth = 4;
  vpSCtx.strokeRect(300, 232, 185, 224);
  vpSCtx.strokeRect(485, 232, 195, 224);
  vpSCtx.fillStyle = '#20242a';
  vpSCtx.fillRect(442, 266, 28, 12);
  vpSCtx.fillRect(634, 266, 28, 12);
  // Texto "POLÍCIA" nítido nas portas
  vpSCtx.fillStyle = '#f8fafc';
  vpSCtx.font = '700 62px "Space Grotesk", sans-serif';
  vpSCtx.textAlign = 'center';
  vpSCtx.fillText('POLÍCIA', 492, 405);
  vpSCtx.textAlign = 'left';

  const vpSMap = trackTex(finalizeColorTexture(vpSC, 1, 1, aniso));
  vpSMap.wrapS = vpSMap.wrapT = THREE.ClampToEdgeWrapping;
  const vpSRough = trackTex(new THREE.CanvasTexture(vpSRC));
  vpSRough.colorSpace = THREE.NoColorSpace;
  vpSRough.anisotropy = aniso;

  const crPoliceSide = trackMat(
    new THREE.MeshStandardMaterial({
      map: vpSMap,
      roughnessMap: vpSRough,
      roughness: 1.0,
      metalness: 0.22,
      envMapIntensity: 0.55,
    })
  );

  // Frente da viatura (grade, faróis e faixa)
  const [vpFC, vpFCtx] = makeCanvas(512, 512);
  vpFCtx.fillStyle = '#eceef0';
  vpFCtx.fillRect(0, 0, 512, 512);
  vpFCtx.fillStyle = '#1b3159';
  vpFCtx.fillRect(0, 320, 512, 192);
  vpFCtx.fillStyle = '#181c22';
  vpFCtx.fillRect(116, 175, 280, 148);
  // Barras horizontais da grade
  vpFCtx.fillStyle = '#4e5662';
  for (let gy = 198; gy < 312; gy += 28) {
    vpFCtx.fillRect(128, gy, 256, 10);
  }
  // Faróis claros
  vpFCtx.fillStyle = '#eef4fa';
  vpFCtx.fillRect(24, 184, 82, 72);
  vpFCtx.fillRect(406, 184, 82, 72);
  // Placa dianteira
  vpFCtx.fillStyle = '#f1f3f5';
  vpFCtx.fillRect(190, 368, 132, 42);
  vpFCtx.fillStyle = '#1e3a8a';
  vpFCtx.fillRect(190, 368, 132, 11);

  const vpFMap = trackTex(finalizeColorTexture(vpFC, 1, 1, aniso));
  vpFMap.wrapS = vpFMap.wrapT = THREE.ClampToEdgeWrapping;
  const crPoliceFront = trackMat(
    new THREE.MeshStandardMaterial({
      map: vpFMap,
      roughness: 0.48,
      metalness: 0.24,
    })
  );

  // Traseira da viatura (caçamba + lanternas vermelhas + POLÍCIA)
  const [vpRC, vpRCtx] = makeCanvas(512, 512);
  vpRCtx.fillStyle = '#eceef0';
  vpRCtx.fillRect(0, 0, 512, 512);
  vpRCtx.fillStyle = '#1b3159';
  vpRCtx.fillRect(0, 290, 512, 222);
  vpRCtx.fillStyle = '#dfb12c';
  vpRCtx.fillRect(0, 266, 512, 24);
  vpRCtx.fillStyle = '#c83228';
  vpRCtx.fillRect(20, 132, 54, 128);
  vpRCtx.fillRect(438, 132, 54, 128);
  vpRCtx.fillStyle = '#f8fafc';
  vpRCtx.font = '700 46px "Space Grotesk", sans-serif';
  vpRCtx.textAlign = 'center';
  vpRCtx.fillText('POLÍCIA', 256, 392);
  vpRCtx.textAlign = 'left';

  const vpRMap = trackTex(finalizeColorTexture(vpRC, 1, 1, aniso));
  vpRMap.wrapS = vpRMap.wrapT = THREE.ClampToEdgeWrapping;
  const crPoliceRear = trackMat(
    new THREE.MeshStandardMaterial({
      map: vpRMap,
      roughness: 0.5,
      metalness: 0.2,
    })
  );

  // 15K. Bandeiras Oficiais Realistas (Brasil e Mato Grosso) em PNG de alta nitidez
  const flagLoader = new THREE.TextureLoader();
  const loadOfficialFlagMat = (url: string) => {
    const tex = trackTex(flagLoader.load(url));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = aniso;
    return trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        side: THREE.DoubleSide,
        roughness: 0.86,
        metalness: 0.0,
        envMapIntensity: 0.22,
      })
    );
  };

  const crFlagBrazil = loadOfficialFlagMat('./textures/flag-brazil.png');
  const crFlagMT = loadOfficialFlagMat('./textures/flag-mt.png');

  // ---------------------------------------------------------------------------
  // 16. Materiais PBR Urbanos para MT (Bairro) e AT (Centro Metropolitano + CR 2 Pav.)
  // ---------------------------------------------------------------------------
  // 16A. COMANDO REGIONAL 2 Pavimentos (AT) — Fachada Frontal e Lateral (1024x1024)
  const [cf2C, cf2Ctx] = makeCanvas(1024, 1024);
  const [cf2BC, cf2BCtx] = makeCanvas(1024, 1024);
  const [cf2RC, cf2RCtx] = makeCanvas(1024, 1024);
  paintStuccoBase(cf2Ctx, cf2BCtx, cf2RCtx, 1024, 1024, 8301);
  cf2Ctx.fillStyle = '#a8aeb4';
  cf2Ctx.fillRect(0, 0, 1024, 18);
  cf2Ctx.fillStyle = '#223862';
  cf2Ctx.fillRect(0, 26, 1024, 118);
  cf2Ctx.fillStyle = 'rgba(0,0,0,0.22)';
  cf2Ctx.fillRect(0, 144, 1024, 10);
  cf2RCtx.fillStyle = '#dcdcdc';
  cf2RCtx.fillRect(0, 26, 1024, 118);
  cf2Ctx.fillStyle = '#f3f5f8';
  cf2Ctx.font = '700 76px "Space Grotesk", "IBM Plex Sans", sans-serif';
  cf2Ctx.textAlign = 'center';
  cf2Ctx.fillText('POLÍCIA MILITAR • PMMT', 512, 112, 960);
  cf2Ctx.textAlign = 'left';

  // Linha sutil de laje entre 1º e 2º pavimentos
  cf2Ctx.fillStyle = 'rgba(42, 48, 56, 0.16)';
  cf2Ctx.fillRect(0, 520, 1024, 10);

  // 2º Pavimento: 6 janelas amplas reflexivas
  [54, 212, 370, 548, 706, 864].forEach((wx) => {
    paintArchWindow(cf2Ctx, cf2BCtx, cf2RCtx, wx, 224, 112, 200, 2);
  });
  // 1º Pavimento: 2 janelas esq + entrada dupla central + 2 janelas dir
  paintArchWindow(cf2Ctx, cf2BCtx, cf2RCtx, 54, 608, 112, 200, 2);
  paintArchWindow(cf2Ctx, cf2BCtx, cf2RCtx, 212, 608, 112, 200, 2);
  paintArchWindow(cf2Ctx, cf2BCtx, cf2RCtx, 412, 622, 200, 380, 2);
  paintArchWindow(cf2Ctx, cf2BCtx, cf2RCtx, 706, 608, 112, 200, 2);
  paintArchWindow(cf2Ctx, cf2BCtx, cf2RCtx, 864, 608, 112, 200, 2);

  const cf2Map = trackTex(finalizeColorTexture(cf2C, 1, 1, aniso));
  cf2Map.wrapS = cf2Map.wrapT = THREE.ClampToEdgeWrapping;
  const cf2Bump = trackTex(new THREE.CanvasTexture(cf2BC));
  cf2Bump.colorSpace = THREE.NoColorSpace;
  cf2Bump.anisotropy = aniso;
  const cf2Rough = trackTex(new THREE.CanvasTexture(cf2RC));
  cf2Rough.colorSpace = THREE.NoColorSpace;
  cf2Rough.anisotropy = aniso;

  const crFacadeFront2F = trackMat(
    new THREE.MeshStandardMaterial({
      map: cf2Map,
      bumpMap: cf2Bump,
      bumpScale: 0.016,
      roughnessMap: cf2Rough,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.45,
    })
  );

  const [cs2C, cs2Ctx] = makeCanvas(1024, 1024);
  const [cs2BC, cs2BCtx] = makeCanvas(1024, 1024);
  const [cs2RC, cs2RCtx] = makeCanvas(1024, 1024);
  paintStuccoBase(cs2Ctx, cs2BCtx, cs2RCtx, 1024, 1024, 8315);
  cs2Ctx.fillStyle = '#a8aeb4';
  cs2Ctx.fillRect(0, 0, 1024, 18);
  cs2Ctx.fillStyle = '#223862';
  cs2Ctx.fillRect(0, 26, 1024, 118);
  cs2RCtx.fillStyle = '#dcdcdc';
  cs2RCtx.fillRect(0, 26, 1024, 118);
  cs2Ctx.fillStyle = 'rgba(42, 48, 56, 0.15)';
  cs2Ctx.fillRect(0, 520, 1024, 10);
  [185, 625].forEach((wx) => {
    paintArchWindow(cs2Ctx, cs2BCtx, cs2RCtx, wx, 224, 210, 200, 2);
    paintArchWindow(cs2Ctx, cs2BCtx, cs2RCtx, wx, 608, 210, 200, 2);
  });

  const cs2Map = trackTex(finalizeColorTexture(cs2C, 1, 1, aniso));
  cs2Map.wrapS = cs2Map.wrapT = THREE.ClampToEdgeWrapping;
  const cs2Bump = trackTex(new THREE.CanvasTexture(cs2BC));
  cs2Bump.colorSpace = THREE.NoColorSpace;
  cs2Bump.anisotropy = aniso;
  const cs2Rough = trackTex(new THREE.CanvasTexture(cs2RC));
  cs2Rough.colorSpace = THREE.NoColorSpace;
  cs2Rough.anisotropy = aniso;

  const crFacadeSide2F = trackMat(
    new THREE.MeshStandardMaterial({
      map: cs2Map,
      bumpMap: cs2Bump,
      bumpScale: 0.016,
      roughnessMap: cs2Rough,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.45,
    })
  );

  // 16B. Asfalto Urbano + Faixa de Pedestre + Calçada Concreto
  const [uaC, uaCtx] = makeCanvas(1024, 1024);
  const [uaRC, uaRCtx] = makeCanvas(1024, 1024);
  const uaRng = createRng(8402);
  uaCtx.fillStyle = '#3d4147';
  uaCtx.fillRect(0, 0, 1024, 1024);
  uaRCtx.fillStyle = '#dedede';
  uaRCtx.fillRect(0, 0, 1024, 1024);

  for (const cx of [220, 360, 664, 804]) {
    const g = uaCtx.createLinearGradient(cx - 54, 0, cx + 54, 0);
    g.addColorStop(0, 'rgba(18,20,24,0)');
    g.addColorStop(0.5, 'rgba(18,20,24,0.22)');
    g.addColorStop(1, 'rgba(18,20,24,0)');
    uaCtx.fillStyle = g;
    uaCtx.fillRect(cx - 54, 0, 108, 1024);
  }
  for (let i = 0; i < 45000; i++) {
    const x = uaRng() * 1024;
    const y = uaRng() * 1024;
    uaCtx.fillStyle = uaRng() > 0.5 ? 'rgba(190,194,198,0.06)' : 'rgba(16,18,22,0.09)';
    uaCtx.fillRect(x, y, 2, 2);
  }
  // Faixas urbanas: linhas brancas laterais + tracejado amarelo central
  uaCtx.fillStyle = 'rgba(222, 224, 224, 0.72)';
  uaCtx.fillRect(46, 0, 14, 1024);
  uaCtx.fillRect(964, 0, 14, 1024);
  uaCtx.fillStyle = 'rgba(218, 174, 58, 0.86)';
  uaCtx.fillRect(503, 90, 18, 380);

  const uaMap = trackTex(finalizeColorTexture(uaC, 1, 1, aniso));
  uaMap.wrapS = THREE.ClampToEdgeWrapping;
  uaMap.wrapT = THREE.RepeatWrapping;
  const uaRough = trackTex(new THREE.CanvasTexture(uaRC));
  uaRough.colorSpace = THREE.NoColorSpace;
  uaRough.wrapS = THREE.ClampToEdgeWrapping;
  uaRough.wrapT = THREE.RepeatWrapping;
  uaRough.anisotropy = aniso;

  const urbanAsphalt = trackMat(
    new THREE.MeshStandardMaterial({
      map: uaMap,
      roughnessMap: uaRough,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Faixa de pedestre zebrada (512x512 RGBA)
  const [cwC, cwCtx] = makeCanvas(512, 512);
  cwCtx.clearRect(0, 0, 512, 512);
  cwCtx.fillStyle = 'rgba(232, 234, 236, 0.84)';
  for (let x = 32; x < 480; x += 72) {
    cwCtx.fillRect(x, 36, 38, 440);
  }
  const cwMap = trackTex(finalizeColorTexture(cwC, 1, 1, aniso));
  cwMap.wrapS = cwMap.wrapT = THREE.ClampToEdgeWrapping;
  const urbanCrosswalk = trackMat(
    new THREE.MeshBasicMaterial({
      map: cwMap,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  // Calçada de concreto neutro fosco com juntas sutis (512x512)
  const [swC, swCtx] = makeCanvas(512, 512);
  const swRng = createRng(8422);
  swCtx.fillStyle = '#a8a7a1';
  swCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18000; i++) {
    swCtx.fillStyle = swRng() > 0.5 ? 'rgba(255,254,248,0.045)' : 'rgba(42,40,36,0.065)';
    swCtx.fillRect(swRng() * 512, swRng() * 512, 2, 2);
  }
  swCtx.strokeStyle = 'rgba(62, 60, 56, 0.22)';
  swCtx.lineWidth = 2;
  for (let g = 0; g <= 512; g += 128) {
    swCtx.beginPath();
    swCtx.moveTo(g, 0);
    swCtx.lineTo(g, 512);
    swCtx.moveTo(0, g);
    swCtx.lineTo(512, g);
    swCtx.stroke();
  }
  const swMap = trackTex(finalizeColorTexture(swC, 10, 10, aniso));
  const urbanSidewalk = trackMat(
    new THREE.MeshStandardMaterial({
      map: swMap,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.14,
    })
  );

  // 16C. Fachadas de Casas/Sobrados Brasileiros (MT e quadras de transição da AT)
  const makeHouseFacade = (wallHex: string, trimHex: string, seed: number) => {
    const [c, ctx] = makeCanvas(512, 512);
    const [, bCtx] = makeCanvas(512, 512);
    const [rC, rCtx] = makeCanvas(512, 512);
    const rng = createRng(seed);
    ctx.fillStyle = wallHex;
    ctx.fillRect(0, 0, 512, 512);
    rCtx.fillStyle = '#eaeaea';
    rCtx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 14000; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(38,32,26,0.05)';
      ctx.fillRect(rng() * 512, rng() * 512, 2, 2);
    }
    // Beiral/faixa superior + rodapé de umidade
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, 0, 512, 34);
    const ao = ctx.createLinearGradient(0, 420, 0, 512);
    ao.addColorStop(0, 'rgba(42,36,30,0)');
    ao.addColorStop(1, 'rgba(42,36,30,0.36)');
    ctx.fillStyle = ao;
    ctx.fillRect(0, 420, 512, 92);

    // 2 janelas e 1 porta residencial
    paintArchWindow(ctx, bCtx, rCtx, 48, 175, 118, 136, 2);
    paintArchWindow(ctx, bCtx, rCtx, 346, 175, 118, 136, 2);
    // Porta de madeira/alumínio ao centro
    ctx.fillStyle = '#4c3a2d';
    ctx.fillRect(212, 210, 88, 294);
    ctx.strokeStyle = '#d6d2c8';
    ctx.lineWidth = 5;
    ctx.strokeRect(212, 210, 88, 294);

    const map = trackTex(finalizeColorTexture(c, 1, 1, aniso));
    map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
    const rough = trackTex(new THREE.CanvasTexture(rC));
    rough.colorSpace = THREE.NoColorSpace;
    rough.anisotropy = aniso;
    return trackMat(
      new THREE.MeshStandardMaterial({
        map,
        roughnessMap: rough,
        roughness: 1.0,
        metalness: 0.02,
        envMapIntensity: 0.28,
      })
    );
  };

  const houseFacadeA = makeHouseFacade('#d9cbb4', '#b7a68d', 8501); // Creme / bege quente
  const houseFacadeB = makeHouseFacade('#cfd3cf', '#9ea6a0', 8502); // Cinza-sálvia suave
  const houseFacadeC = makeHouseFacade('#d6b9a2', '#ab8a71', 8503); // Terracota clara

  // Comércio de esquina (MT/AT — toldo listrado, porta de aço e letreiro)
  const [sh2C, sh2Ctx] = makeCanvas(512, 512);
  sh2Ctx.fillStyle = '#dfd4c1';
  sh2Ctx.fillRect(0, 0, 512, 512);
  sh2Ctx.fillStyle = '#5a4332';
  sh2Ctx.fillRect(0, 20, 512, 108);
  sh2Ctx.fillStyle = '#f5ecd9';
  sh2Ctx.font = '700 40px "Space Grotesk", sans-serif';
  sh2Ctx.textAlign = 'center';
  sh2Ctx.fillText('MERCADO CENTRAL', 256, 88);
  sh2Ctx.textAlign = 'left';
  // Toldo listrado
  for (let x = 0; x < 512; x += 32) {
    sh2Ctx.fillStyle = (x / 32) % 2 === 0 ? '#9c3a2c' : '#efe7d6';
    sh2Ctx.fillRect(x, 146, 32, 68);
  }
  // Portas de enrolar / vitrine
  sh2Ctx.fillStyle = '#6c737c';
  sh2Ctx.fillRect(42, 230, 186, 276);
  sh2Ctx.fillStyle = '#1c242e';
  sh2Ctx.fillRect(264, 230, 206, 200);
  sh2Ctx.strokeStyle = '#3d444d';
  sh2Ctx.lineWidth = 3;
  for (let y = 248; y < 500; y += 16) {
    sh2Ctx.beginPath();
    sh2Ctx.moveTo(42, y);
    sh2Ctx.lineTo(228, y);
    sh2Ctx.stroke();
  }
  const sh2Map = trackTex(finalizeColorTexture(sh2C, 1, 1, aniso));
  sh2Map.wrapS = sh2Map.wrapT = THREE.ClampToEdgeWrapping;
  const shopCornerFacade = trackMat(
    new THREE.MeshStandardMaterial({
      map: sh2Map,
      roughness: 0.86,
      metalness: 0.06,
    })
  );

  // Telha cerâmica (terracota) e fibrocimento (cinza)
  const [tcC, tcCtx] = makeCanvas(512, 512);
  const [tcBC, tcBCtx] = makeCanvas(512, 512);
  const tcRng = createRng(8544);
  tcCtx.fillStyle = '#a85a3a';
  tcCtx.fillRect(0, 0, 512, 512);
  tcBCtx.fillStyle = '#808080';
  tcBCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    for (let x = 0; x < 512; x += 24) {
      const shade = Math.floor((tcRng() - 0.5) * 28);
      tcCtx.fillStyle = `rgb(${168 + shade}, ${88 + Math.floor(shade * 0.6)}, ${56 + Math.floor(shade * 0.4)})`;
      tcCtx.fillRect(x, y, 21, 29);
      tcBCtx.fillStyle = '#d4d4d4';
      tcBCtx.fillRect(x + 2, y + 2, 17, 25);
    }
  }
  const tcMap = trackTex(finalizeColorTexture(tcC, 2, 2, aniso));
  const tcBump = trackTex(new THREE.CanvasTexture(tcBC));
  tcBump.colorSpace = THREE.NoColorSpace;
  tcBump.wrapS = tcBump.wrapT = THREE.RepeatWrapping;
  tcBump.repeat.set(2, 2);
  tcBump.anisotropy = aniso;
  const roofClayTile = trackMat(
    new THREE.MeshStandardMaterial({
      map: tcMap,
      bumpMap: tcBump,
      bumpScale: 0.035,
      roughness: 0.88,
      metalness: 0.0,
    })
  );

  const [fcC, fcCtx] = makeCanvas(512, 512);
  fcCtx.fillStyle = '#8c8f92';
  fcCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 20) {
    fcCtx.fillStyle = '#a3a6a9';
    fcCtx.fillRect(x, 0, 9, 512);
    fcCtx.fillStyle = '#6f7276';
    fcCtx.fillRect(x + 10, 0, 6, 512);
  }
  const fcMap = trackTex(finalizeColorTexture(fcC, 3, 2, aniso));
  const roofFiberCement = trackMat(
    new THREE.MeshStandardMaterial({
      map: fcMap,
      roughness: 0.9,
      metalness: 0.04,
    })
  );

  // 16D. Fachadas de Edifícios Altos / Skyline Metropolitano (AT — 1024x1024 com vidro reflexivo)
  const makeSkylineFacade = (concreteHex: string, glassHex: string, isCommercial: boolean, seed: number) => {
    const [c, ctx] = makeCanvas(1024, 1024);
    const [rC, rCtx] = makeCanvas(1024, 1024);
    const rng = createRng(seed);

    ctx.fillStyle = concreteHex;
    ctx.fillRect(0, 0, 1024, 1024);
    rCtx.fillStyle = '#e6e6e6'; // Concreto fosco (~0.90)
    rCtx.fillRect(0, 0, 1024, 1024);

    const floors = 8;
    const cols = isCommercial ? 8 : 6;
    const rowH = 1024 / floors;
    const colW = 1024 / cols;

    for (let fl = 0; fl < floors; fl++) {
      const fy = fl * rowH;
      // Sombra de laje/sacada horizontal
      ctx.fillStyle = 'rgba(22, 26, 32, 0.22)';
      ctx.fillRect(0, fy, 1024, 10);

      for (let col = 0; col < cols; col++) {
        const fx = col * colW;
        const padX = isCommercial ? 8 : 16;
        const padY = isCommercial ? 18 : 24;
        const ww = colW - padX * 2;
        const wh = rowH - padY * 1.85;

        const litTint = rng() > 0.78 ? 'rgba(218, 224, 212, 0.14)' : 'rgba(0,0,0,0)';
        ctx.fillStyle = glassHex;
        ctx.fillRect(fx + padX, fy + padY, ww, wh);
        ctx.fillStyle = litTint;
        ctx.fillRect(fx + padX, fy + padY, ww, wh);

        // Reflexo suave superior no vidro
        ctx.fillStyle = 'rgba(175, 206, 232, 0.12)';
        ctx.fillRect(fx + padX, fy + padY, ww, wh * 0.35);

        // Vidro reflexivo (roughness ~0.14)
        rCtx.fillStyle = '#242424';
        rCtx.fillRect(fx + padX, fy + padY, ww, wh);
      }
    }

    const map = trackTex(finalizeColorTexture(c, 1, 2, aniso));
    const rough = trackTex(new THREE.CanvasTexture(rC));
    rough.colorSpace = THREE.NoColorSpace;
    rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
    rough.repeat.set(1, 2);
    rough.anisotropy = aniso;

    return trackMat(
      new THREE.MeshStandardMaterial({
        map,
        roughnessMap: rough,
        roughness: 1.0,
        metalness: isCommercial ? 0.18 : 0.06,
        envMapIntensity: isCommercial ? 0.65 : 0.42,
      })
    );
  };

  const skylineFacadeA = makeSkylineFacade('#cbc8c0', '#1c2733', false, 8601); // Residencial bege/cinza
  const skylineFacadeB = makeSkylineFacade('#9aa3ad', '#182b3d', true, 8602);  // Comercial vidro/concreto

  // 16E. Textura Lateral de Carro Civil e Ônibus Urbano (tintados por setColorAt!)
  const [ccC, ccCtx] = makeCanvas(512, 256);
  ccCtx.fillStyle = '#ffffff';
  ccCtx.fillRect(0, 0, 512, 256);
  // Janelas escuras laterais
  ccCtx.fillStyle = '#1b242e';
  ccCtx.fillRect(118, 28, 260, 88);
  ccCtx.fillStyle = '#cbd2da';
  ccCtx.fillRect(240, 28, 12, 88); // Coluna B
  // Friso lateral e maçanetas
  ccCtx.fillStyle = 'rgba(20,24,30,0.35)';
  ccCtx.fillRect(24, 174, 464, 10);
  // Farol dianteiro e lanterna traseira
  ccCtx.fillStyle = '#eef4fa';
  ccCtx.fillRect(468, 124, 34, 32);
  ccCtx.fillStyle = '#c8342a';
  ccCtx.fillRect(10, 124, 32, 32);
  const ccMap = trackTex(finalizeColorTexture(ccC, 1, 1, aniso));
  ccMap.wrapS = ccMap.wrapT = THREE.ClampToEdgeWrapping;
  const civilCarSide = trackMat(
    new THREE.MeshStandardMaterial({
      map: ccMap,
      roughness: 0.44,
      metalness: 0.25,
      envMapIntensity: 0.55,
    })
  );

  const [bsC, bsCtx] = makeCanvas(512, 256);
  bsCtx.fillStyle = '#eceef0';
  bsCtx.fillRect(0, 0, 512, 256);
  // Faixa azul/verde transporte público + fileira contínua de janelas escuras
  bsCtx.fillStyle = '#254a7c';
  bsCtx.fillRect(0, 148, 512, 62);
  bsCtx.fillStyle = '#dfb12c';
  bsCtx.fillRect(0, 138, 512, 10);
  bsCtx.fillStyle = '#17202a';
  for (let wx = 20; wx < 470; wx += 74) {
    bsCtx.fillRect(wx, 34, 62, 84);
  }
  const bsMap = trackTex(finalizeColorTexture(bsC, 1, 1, aniso));
  bsMap.wrapS = bsMap.wrapT = THREE.ClampToEdgeWrapping;
  const urbanBusSide = trackMat(
    new THREE.MeshStandardMaterial({
      map: bsMap,
      roughness: 0.5,
      metalness: 0.16,
      envMapIntensity: 0.48,
    })
  );

  // ---------------------------------------------------------------------------
  // 17. Materiais PBR — SISPEN (Unidade Prisional) e CBMT (Corpo de Bombeiros)
  // ---------------------------------------------------------------------------
  // 17A. Fachada Frontal e Lateral SISPEN (1024x1024 — grafite #2c3036 + texto branco)
  const [spFC, spFCtx] = makeCanvas(1024, 512);
  const [spFBC, spFBCtx] = makeCanvas(1024, 512);
  const [spFRC, spFRCtx] = makeCanvas(1024, 512);
  paintStuccoBase(spFCtx, spFBCtx, spFRCtx, 1024, 512, 9101);
  // Faixa horizontal grafite/chumbo institucional na platibanda
  spFCtx.fillStyle = '#2c3036';
  spFCtx.fillRect(0, 44, 1024, 96);
  spFCtx.fillStyle = '#525862';
  spFCtx.fillRect(0, 140, 1024, 8);
  spFRCtx.fillStyle = '#d4d4d4';
  spFRCtx.fillRect(0, 44, 1024, 104);
  // Tipografia branca nítida centralizada
  spFCtx.fillStyle = '#f5f7fa';
  spFCtx.font = '700 42px "Space Grotesk", "Segoe UI", sans-serif';
  spFCtx.textAlign = 'center';
  spFCtx.textBaseline = 'middle';
  spFCtx.fillText('SISPEN • UNIDADE PRISIONAL', 512, 93);
  // Janelas e entrada sob a marquise
  paintArchWindow(spFCtx, spFBCtx, spFRCtx, 74, 218, 174, 134, 2);
  paintArchWindow(spFCtx, spFBCtx, spFRCtx, 776, 218, 174, 134, 2);
  // Porta dupla de vidro/alumínio central
  spFCtx.fillStyle = '#1b222c';
  spFCtx.fillRect(428, 224, 168, 288);
  spFCtx.strokeStyle = '#8b939c';
  spFCtx.lineWidth = 8;
  spFCtx.strokeRect(432, 228, 160, 280);
  spFCtx.fillStyle = '#8b939c';
  spFCtx.fillRect(508, 228, 8, 280);
  spFRCtx.fillStyle = '#262626';
  spFRCtx.fillRect(438, 234, 148, 270);

  const spFMap = trackTex(finalizeColorTexture(spFC, 1, 1, aniso));
  spFMap.wrapS = spFMap.wrapT = THREE.ClampToEdgeWrapping;
  const spFBump = trackTex(new THREE.CanvasTexture(spFBC));
  spFBump.colorSpace = THREE.NoColorSpace;
  spFBump.anisotropy = aniso;
  const spFRough = trackTex(new THREE.CanvasTexture(spFRC));
  spFRough.colorSpace = THREE.NoColorSpace;
  spFRough.anisotropy = aniso;
  const sispenFacadeFront = trackMat(
    new THREE.MeshStandardMaterial({
      map: spFMap,
      bumpMap: spFBump,
      bumpScale: 0.025,
      roughnessMap: spFRough,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.45,
    })
  );

  const [spSC, spSCtx] = makeCanvas(512, 512);
  const [, spSBCtx] = makeCanvas(512, 512);
  const [spSRC, spSRCtx] = makeCanvas(512, 512);
  paintStuccoBase(spSCtx, spSBCtx, spSRCtx, 512, 512, 9102);
  spSCtx.fillStyle = '#2c3036';
  spSCtx.fillRect(0, 44, 512, 96);
  spSCtx.fillStyle = '#525862';
  spSCtx.fillRect(0, 140, 512, 8);
  paintArchWindow(spSCtx, spSBCtx, spSRCtx, 66, 218, 152, 134, 2);
  paintArchWindow(spSCtx, spSBCtx, spSRCtx, 294, 218, 152, 134, 2);
  const spSMap = trackTex(finalizeColorTexture(spSC, 1, 1, aniso));
  const spSRough = trackTex(new THREE.CanvasTexture(spSRC));
  spSRough.colorSpace = THREE.NoColorSpace;
  const sispenFacadeSide = trackMat(
    new THREE.MeshStandardMaterial({
      map: spSMap,
      roughnessMap: spSRough,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.4,
    })
  );

  // 17B. Muralha Prisional em Concreto Aparente + Intemperismo Vertical (1024x512)
  const [pwC, pwCtx] = makeCanvas(1024, 512);
  const [pwBC, pwBCtx] = makeCanvas(1024, 512);
  {
    const rng = createRng(9103);
    const g = pwCtx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#9fa3a6');
    g.addColorStop(0.55, '#a8acaf');
    g.addColorStop(1, '#8c8e8a');
    pwCtx.fillStyle = g;
    pwCtx.fillRect(0, 0, 1024, 512);
    pwBCtx.fillStyle = '#808080';
    pwBCtx.fillRect(0, 0, 1024, 512);

    // Painéis pré-moldados verticais + juntas de dilatação
    for (let x = 0; x < 1024; x += 128) {
      const shade = (rng() - 0.5) * 14;
      pwCtx.fillStyle = shade > 0 ? `rgba(255,255,255,${shade / 255})` : `rgba(0,0,0,${-shade / 255})`;
      pwCtx.fillRect(x, 0, 128, 512);
      pwCtx.fillStyle = 'rgba(38,42,46,0.42)';
      pwCtx.fillRect(x, 0, 4, 512);
      pwBCtx.fillStyle = '#282828';
      pwBCtx.fillRect(x, 0, 4, 512);
    }
    // Juntas horizontais de fôrma + furos de tirante
    for (const y of [170, 340]) {
      pwCtx.fillStyle = 'rgba(42,46,50,0.28)';
      pwCtx.fillRect(0, y, 1024, 3);
      pwBCtx.fillStyle = '#404040';
      pwBCtx.fillRect(0, y, 1024, 3);
    }
    // Escorrimentos verticais sutis de chuva a partir do topo
    for (let i = 0; i < 65; i++) {
      const sx = rng() * 1024;
      const sh = 65 + rng() * 240;
      const sw = 3 + rng() * 12;
      const sg = pwCtx.createLinearGradient(sx, 0, sx, sh);
      sg.addColorStop(0, `rgba(42,44,40,${0.12 + rng() * 0.14})`);
      sg.addColorStop(1, 'rgba(42,44,40,0)');
      pwCtx.fillStyle = sg;
      pwCtx.fillRect(sx, 0, sw, sh);
    }
    // Porosidade do concreto
    for (let i = 0; i < 36000; i++) {
      const x = rng() * 1024;
      const y = rng() * 512;
      const dark = rng() > 0.45;
      pwCtx.fillStyle = dark ? 'rgba(30,32,34,0.06)' : 'rgba(245,246,248,0.045)';
      pwCtx.fillRect(x, y, 2, 2);
      pwBCtx.fillStyle = dark ? 'rgba(40,40,40,0.22)' : 'rgba(210,210,210,0.22)';
      pwBCtx.fillRect(x, y, 2, 2);
    }
    // AO de solo na base
    const baseAo = pwCtx.createLinearGradient(0, 420, 0, 512);
    baseAo.addColorStop(0, 'rgba(46,44,36,0)');
    baseAo.addColorStop(1, 'rgba(38,36,30,0.48)');
    pwCtx.fillStyle = baseAo;
    pwCtx.fillRect(0, 420, 1024, 92);
  }
  const pwMap = trackTex(finalizeColorTexture(pwC, 2, 1, aniso));
  const pwBump = trackTex(new THREE.CanvasTexture(pwBC));
  pwBump.colorSpace = THREE.NoColorSpace;
  pwBump.wrapS = pwBump.wrapT = THREE.RepeatWrapping;
  pwBump.repeat.set(2, 1);
  pwBump.anisotropy = aniso;
  const sispenPrisonWall = trackMat(
    new THREE.MeshStandardMaterial({
      map: pwMap,
      bumpMap: pwBump,
      bumpScale: 0.035,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.25,
    })
  );

  // 17C. Pavilhões Internos Prisionais (janelas gradeadas pintadas em 1024x512 — zero grades 3D!)
  const [pavC, pavCtx] = makeCanvas(1024, 512);
  const [, pavBCtx] = makeCanvas(1024, 512);
  const [pavRC, pavRCtx] = makeCanvas(1024, 512);
  paintStuccoBase(pavCtx, pavBCtx, pavRCtx, 1024, 512, 9104);
  // Tonalidade cinza-claro industrial
  pavCtx.fillStyle = 'rgba(182, 188, 194, 0.32)';
  pavCtx.fillRect(0, 0, 1024, 512);
  // Faixa de laje intermediária e platibanda
  pavCtx.fillStyle = '#a2a7ad';
  pavCtx.fillRect(0, 0, 1024, 28);
  pavCtx.fillRect(0, 246, 1024, 18);
  // 2 fileiras x 8 pequenas janelas gradeadas de celas
  const cellRowsY = [84, 312];
  for (const ry of cellRowsY) {
    for (let col = 0; col < 8; col++) {
      const wx = 34 + col * 122;
      const ww = 76;
      const wh = 62;
      // Verga / sombra
      pavCtx.fillStyle = 'rgba(20,24,28,0.38)';
      pavCtx.fillRect(wx - 4, ry - 4, ww + 8, wh + 8);
      // Fundo escuro interno
      pavCtx.fillStyle = '#181e24';
      pavCtx.fillRect(wx, ry, ww, wh);
      pavRCtx.fillStyle = '#383838';
      pavRCtx.fillRect(wx, ry, ww, wh);
      // Grade vertical e barra horizontal pintadas com alta nitidez
      pavCtx.fillStyle = '#8b929a';
      for (let bx = wx + 12; bx < wx + ww - 6; bx += 14) {
        pavCtx.fillRect(bx, ry, 4, wh);
      }
      pavCtx.fillRect(wx, ry + wh * 0.5 - 2, ww, 4);
      // Peitoril
      pavCtx.fillStyle = '#b4b9be';
      pavCtx.fillRect(wx - 5, ry + wh, ww + 10, 7);
    }
  }
  const pavMap = trackTex(finalizeColorTexture(pavC, 1, 1, aniso));
  const pavRough = trackTex(new THREE.CanvasTexture(pavRC));
  pavRough.colorSpace = THREE.NoColorSpace;
  const sispenPavilionWall = trackMat(
    new THREE.MeshStandardMaterial({
      map: pavMap,
      roughnessMap: pavRough,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.3,
    })
  );

  // 17D. Cabine da Torre de Vigia SISPEN (faixa de vidro panorâmico pintada)
  const [wtC, wtCtx] = makeCanvas(512, 512);
  const [wtRC, wtRCtx] = makeCanvas(512, 512);
  wtCtx.fillStyle = '#adb2b8';
  wtCtx.fillRect(0, 0, 512, 512);
  wtRCtx.fillStyle = '#e5e5e5';
  wtRCtx.fillRect(0, 0, 512, 512);
  // Faixa de observação 360° com vidro escuro refletivo
  wtCtx.fillStyle = '#384048';
  wtCtx.fillRect(28, 96, 456, 172);
  wtCtx.fillStyle = '#141e28';
  wtCtx.fillRect(42, 110, 428, 144);
  wtCtx.fillStyle = 'rgba(170,205,235,0.16)';
  wtCtx.fillRect(42, 110, 428, 46);
  wtCtx.fillStyle = '#4e5660';
  wtCtx.fillRect(184, 110, 10, 144);
  wtCtx.fillRect(320, 110, 10, 144);
  wtRCtx.fillStyle = '#242424';
  wtRCtx.fillRect(42, 110, 428, 144);
  const wtMap = trackTex(finalizeColorTexture(wtC, 1, 1, aniso));
  const wtRough = trackTex(new THREE.CanvasTexture(wtRC));
  wtRough.colorSpace = THREE.NoColorSpace;
  const sispenWatchtowerCabin = trackMat(
    new THREE.MeshStandardMaterial({
      map: wtMap,
      roughnessMap: wtRough,
      roughness: 1.0,
      metalness: 0.08,
      envMapIntensity: 0.55,
    })
  );

  // 17E. Concertina Dupla para Topo da Muralha (alphaTest limpo, zero polígonos extras)
  const [cnC, cnCtx] = makeCanvas(512, 128);
  cnCtx.clearRect(0, 0, 512, 128);
  cnCtx.strokeStyle = '#c4ccd4';
  cnCtx.lineWidth = 4;
  for (let i = -1; i <= 9; i++) {
    const cx = i * 56 + 28;
    cnCtx.beginPath();
    cnCtx.ellipse(cx, 66, 36, 46, 0.22, 0, Math.PI * 2);
    cnCtx.stroke();
    cnCtx.strokeStyle = '#8b949e';
    cnCtx.lineWidth = 2.5;
    cnCtx.beginPath();
    cnCtx.ellipse(cx + 18, 68, 32, 42, -0.2, 0, Math.PI * 2);
    cnCtx.stroke();
    cnCtx.strokeStyle = '#c4ccd4';
    cnCtx.lineWidth = 4;
  }
  const cnMap = trackTex(finalizeColorTexture(cnC, 4, 1, aniso));
  const sispenConcertina = trackMat(
    new THREE.MeshStandardMaterial({
      map: cnMap,
      alphaTest: 0.32,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.42,
      metalness: 0.65,
      envMapIntensity: 0.7,
    })
  );

  // 17F. Viatura SISPEN — POLÍCIA PENAL (grafite/preto-fosco + faixa cinza-prata)
  const [spVC, spVCtx] = makeCanvas(512, 256);
  spVCtx.fillStyle = '#25292f';
  spVCtx.fillRect(0, 0, 512, 256);
  // Vidros escuros na metade superior
  spVCtx.fillStyle = '#11161d';
  spVCtx.fillRect(118, 18, 254, 72);
  spVCtx.fillStyle = '#3b424c';
  spVCtx.fillRect(240, 18, 10, 72);
  // Faixa lateral cinza-prata tática
  spVCtx.fillStyle = '#aeb6c0';
  spVCtx.fillRect(0, 122, 512, 44);
  spVCtx.fillStyle = '#e2e6ec';
  spVCtx.fillRect(0, 116, 512, 5);
  spVCtx.fillRect(0, 168, 512, 4);
  // Texto POLÍCIA PENAL de alto contraste
  spVCtx.fillStyle = '#181c22';
  spVCtx.font = '700 32px "Space Grotesk", "Segoe UI", sans-serif';
  spVCtx.textAlign = 'center';
  spVCtx.textBaseline = 'middle';
  spVCtx.fillText('POLÍCIA PENAL', 274, 145);
  // Brasão discreto na porta dianteira
  spVCtx.fillStyle = '#2c323b';
  spVCtx.beginPath();
  spVCtx.arc(102, 144, 18, 0, Math.PI * 2);
  spVCtx.fill();
  spVCtx.strokeStyle = '#d4a93a';
  spVCtx.lineWidth = 3;
  spVCtx.stroke();
  // Caixas de roda escuras
  spVCtx.fillStyle = '#14171b';
  spVCtx.fillRect(58, 198, 86, 58);
  spVCtx.fillRect(368, 198, 86, 58);
  const spVMap = trackTex(finalizeColorTexture(spVC, 1, 1, aniso));
  spVMap.wrapS = spVMap.wrapT = THREE.ClampToEdgeWrapping;
  const sispenVtrSide = trackMat(
    new THREE.MeshStandardMaterial({
      map: spVMap,
      roughness: 0.62,
      metalness: 0.18,
      envMapIntensity: 0.45,
    })
  );

  const [spVFC, spVFCtx] = makeCanvas(256, 256);
  spVFCtx.fillStyle = '#25292f';
  spVFCtx.fillRect(0, 0, 256, 256);
  spVFCtx.fillStyle = '#14181d';
  spVFCtx.fillRect(46, 98, 164, 72);
  spVFCtx.fillStyle = '#eef5ff';
  spVFCtx.fillRect(14, 102, 34, 42);
  spVFCtx.fillRect(208, 102, 34, 42);
  spVFCtx.fillStyle = '#aeb6c0';
  spVFCtx.fillRect(0, 62, 256, 18);
  spVFCtx.fillStyle = '#e5e7eb';
  spVFCtx.fillRect(92, 192, 72, 24);
  const spVFMap = trackTex(finalizeColorTexture(spVFC, 1, 1, aniso));
  spVFMap.wrapS = spVFMap.wrapT = THREE.ClampToEdgeWrapping;
  const sispenVtrFront = trackMat(
    new THREE.MeshStandardMaterial({ map: spVFMap, roughness: 0.6, metalness: 0.22 })
  );

  const [spVRC, spVRCtx] = makeCanvas(256, 256);
  spVRCtx.fillStyle = '#25292f';
  spVRCtx.fillRect(0, 0, 256, 256);
  spVRCtx.fillStyle = '#aeb6c0';
  spVRCtx.fillRect(0, 108, 256, 40);
  spVRCtx.fillStyle = '#b91c1c';
  spVRCtx.fillRect(12, 86, 28, 66);
  spVRCtx.fillRect(216, 86, 28, 66);
  spVRCtx.fillStyle = '#181c22';
  spVRCtx.font = '700 22px "Space Grotesk", sans-serif';
  spVRCtx.textAlign = 'center';
  spVRCtx.textBaseline = 'middle';
  spVRCtx.fillText('SISPEN', 128, 128);
  const spVRMap = trackTex(finalizeColorTexture(spVRC, 1, 1, aniso));
  spVRMap.wrapS = spVRMap.wrapT = THREE.ClampToEdgeWrapping;
  const sispenVtrRear = trackMat(
    new THREE.MeshStandardMaterial({ map: spVRMap, roughness: 0.62, metalness: 0.18 })
  );

  // 17G. Fachada Frontal e Lateral CBMT — Corpo de Bombeiros Militar (#b91c1c)
  const [cbFC, cbFCtx] = makeCanvas(1024, 512);
  const [cbFBC, cbFBCtx] = makeCanvas(1024, 512);
  const [cbFRC, cbFRCtx] = makeCanvas(1024, 512);
  paintStuccoBase(cbFCtx, cbFBCtx, cbFRCtx, 1024, 512, 9201);
  // Faixa horizontal vermelho-bombeiro na platibanda
  cbFCtx.fillStyle = '#b91c1c';
  cbFCtx.fillRect(0, 36, 1024, 110);
  cbFCtx.fillStyle = '#eab308';
  cbFCtx.fillRect(0, 146, 1024, 8);
  cbFRCtx.fillStyle = '#cccccc';
  cbFRCtx.fillRect(0, 36, 1024, 118);
  // Brasão circular CBMT à esquerda do texto
  cbFCtx.fillStyle = '#f8fafc';
  cbFCtx.beginPath();
  cbFCtx.arc(178, 91, 32, 0, Math.PI * 2);
  cbFCtx.fill();
  cbFCtx.fillStyle = '#b91c1c';
  cbFCtx.fillRect(171, 67, 14, 48);
  cbFCtx.fillRect(154, 84, 48, 14);
  // Texto branco nítido CBMT • CORPO DE BOMBEIROS
  cbFCtx.fillStyle = '#ffffff';
  cbFCtx.font = '700 42px "Space Grotesk", "Segoe UI", sans-serif';
  cbFCtx.textAlign = 'center';
  cbFCtx.textBaseline = 'middle';
  cbFCtx.fillText('CBMT • CORPO DE BOMBEIROS', 548, 92);
  // Ala administrativa à esquerda (porta + janela); direita reservada às 3 baias abertas reais em 3D!
  paintArchWindow(cbFCtx, cbFBCtx, cbFRCtx, 42, 210, 128, 124, 2);
  cbFCtx.fillStyle = '#1b222c';
  cbFCtx.fillRect(62, 362, 86, 150);
  cbFCtx.strokeStyle = '#b91c1c';
  cbFCtx.lineWidth = 6;
  cbFCtx.strokeRect(62, 362, 86, 148);
  cbFRCtx.fillStyle = '#262626';
  cbFRCtx.fillRect(68, 368, 74, 138);

  const cbFMap = trackTex(finalizeColorTexture(cbFC, 1, 1, aniso));
  cbFMap.wrapS = cbFMap.wrapT = THREE.ClampToEdgeWrapping;
  const cbFBump = trackTex(new THREE.CanvasTexture(cbFBC));
  cbFBump.colorSpace = THREE.NoColorSpace;
  const cbFRough = trackTex(new THREE.CanvasTexture(cbFRC));
  cbFRough.colorSpace = THREE.NoColorSpace;
  const cbmtFacadeFront = trackMat(
    new THREE.MeshStandardMaterial({
      map: cbFMap,
      bumpMap: cbFBump,
      bumpScale: 0.025,
      roughnessMap: cbFRough,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.45,
    })
  );

  const [cbSC, cbSCtx] = makeCanvas(512, 512);
  const [, cbSBCtx] = makeCanvas(512, 512);
  const [cbSRC, cbSRCtx] = makeCanvas(512, 512);
  paintStuccoBase(cbSCtx, cbSBCtx, cbSRCtx, 512, 512, 9202);
  cbSCtx.fillStyle = '#b91c1c';
  cbSCtx.fillRect(0, 36, 512, 110);
  cbSCtx.fillStyle = '#eab308';
  cbSCtx.fillRect(0, 146, 512, 8);
  paintArchWindow(cbSCtx, cbSBCtx, cbSRCtx, 64, 214, 150, 128, 2);
  paintArchWindow(cbSCtx, cbSBCtx, cbSRCtx, 296, 214, 150, 128, 2);
  const cbSMap = trackTex(finalizeColorTexture(cbSC, 1, 1, aniso));
  const cbSRough = trackTex(new THREE.CanvasTexture(cbSRC));
  cbSRough.colorSpace = THREE.NoColorSpace;
  const cbmtFacadeSide = trackMat(
    new THREE.MeshStandardMaterial({
      map: cbSMap,
      roughnessMap: cbSRough,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.42,
    })
  );

  // 17H. Caminhão ABT (Auto Bomba Tanque) — Vermelho + Persianas Metálicas + Faixas Refletivas
  const [abtC, abtCtx] = makeCanvas(512, 256);
  const [abtRC, abtRCtx] = makeCanvas(512, 256);
  abtCtx.fillStyle = '#c41e1e';
  abtCtx.fillRect(0, 0, 512, 256);
  abtRCtx.fillStyle = '#888888';
  abtRCtx.fillRect(0, 0, 512, 256);
  // Cabine dianteira (direita = +Z frente) com janela escura
  abtCtx.fillStyle = '#151e28';
  abtCtx.fillRect(388, 36, 98, 72);
  abtRCtx.fillStyle = '#242424';
  abtRCtx.fillRect(388, 36, 98, 72);
  // 3 persianas metálicas laterais dos compartimentos de equipamentos
  for (let b = 0; b < 3; b++) {
    const bx = 28 + b * 112;
    abtCtx.fillStyle = '#cfd6de';
    abtCtx.fillRect(bx, 56, 94, 134);
    abtRCtx.fillStyle = '#5c5c5c';
    abtRCtx.fillRect(bx, 56, 94, 134);
    abtCtx.fillStyle = '#8e97a2';
    for (let sy = 64; sy < 186; sy += 10) {
      abtCtx.fillRect(bx + 2, sy, 90, 3);
    }
    abtCtx.strokeStyle = '#5c646e';
    abtCtx.lineWidth = 3;
    abtCtx.strokeRect(bx, 56, 94, 134);
  }
  // Faixa refletiva branca/amarela na linha inferior + letreiro BOMBEIROS
  abtCtx.fillStyle = '#facc15';
  abtCtx.fillRect(0, 198, 512, 14);
  abtCtx.fillStyle = '#ffffff';
  abtCtx.fillRect(0, 212, 512, 10);
  abtCtx.fillStyle = '#ffffff';
  abtCtx.font = '700 22px "Space Grotesk", sans-serif';
  abtCtx.textAlign = 'center';
  abtCtx.textBaseline = 'middle';
  abtCtx.fillText('CBMT • BOMBEIROS', 200, 30);
  const abtMap = trackTex(finalizeColorTexture(abtC, 1, 1, aniso));
  abtMap.wrapS = abtMap.wrapT = THREE.ClampToEdgeWrapping;
  const abtRough = trackTex(new THREE.CanvasTexture(abtRC));
  abtRough.colorSpace = THREE.NoColorSpace;
  const cbmtAbtSide = trackMat(
    new THREE.MeshStandardMaterial({
      map: abtMap,
      roughnessMap: abtRough,
      roughness: 0.9,
      metalness: 0.25,
      envMapIntensity: 0.55,
    })
  );

  const [abtFC, abtFCtx] = makeCanvas(256, 256);
  abtFCtx.fillStyle = '#c41e1e';
  abtFCtx.fillRect(0, 0, 256, 256);
  abtFCtx.fillStyle = '#151e28';
  abtFCtx.fillRect(22, 24, 212, 86);
  abtFCtx.fillStyle = '#facc15';
  abtFCtx.fillRect(0, 132, 256, 14);
  abtFCtx.fillStyle = '#1f252c';
  abtFCtx.fillRect(58, 158, 140, 56);
  abtFCtx.fillStyle = '#f0f7ff';
  abtFCtx.fillRect(14, 166, 36, 36);
  abtFCtx.fillRect(206, 166, 36, 36);
  abtFCtx.fillStyle = '#d1d5db';
  abtFCtx.fillRect(0, 222, 256, 34);
  const abtFMap = trackTex(finalizeColorTexture(abtFC, 1, 1, aniso));
  abtFMap.wrapS = abtFMap.wrapT = THREE.ClampToEdgeWrapping;
  const cbmtAbtFront = trackMat(
    new THREE.MeshStandardMaterial({ map: abtFMap, roughness: 0.45, metalness: 0.25 })
  );

  const [abtRCv, abtRCvCtx] = makeCanvas(256, 256);
  abtRCvCtx.fillStyle = '#c41e1e';
  abtRCvCtx.fillRect(0, 0, 256, 256);
  abtRCvCtx.fillStyle = '#cfd6de';
  abtRCvCtx.fillRect(46, 52, 164, 128);
  for (let sy = 62; sy < 176; sy += 12) {
    abtRCvCtx.fillStyle = '#8e97a2';
    abtRCvCtx.fillRect(48, sy, 160, 3);
  }
  // Faixas chevron amarelas/vermelhas na traseira
  abtRCvCtx.fillStyle = '#facc15';
  for (let x = 0; x < 256; x += 32) {
    abtRCvCtx.fillRect(x, 196, 16, 44);
  }
  const abtRearMap = trackTex(finalizeColorTexture(abtRCv, 1, 1, aniso));
  abtRearMap.wrapS = abtRearMap.wrapT = THREE.ClampToEdgeWrapping;
  const cbmtAbtRear = trackMat(
    new THREE.MeshStandardMaterial({ map: abtRearMap, roughness: 0.5, metalness: 0.24 })
  );

  // 17I. Unidade de Resgate / Ambulância CBMT (branca + faixa vermelha + cruz discreta)
  const [ambC, ambCtx] = makeCanvas(512, 256);
  ambCtx.fillStyle = '#f3f5f8';
  ambCtx.fillRect(0, 0, 512, 256);
  ambCtx.fillStyle = '#b91c1c';
  ambCtx.fillRect(0, 128, 512, 42);
  ambCtx.fillStyle = '#facc15';
  ambCtx.fillRect(0, 118, 512, 10);
  // Cruz discreta + texto RESGATE 193
  ambCtx.fillStyle = '#b91c1c';
  ambCtx.fillRect(92, 42, 18, 54);
  ambCtx.fillRect(74, 60, 54, 18);
  ambCtx.fillStyle = '#ffffff';
  ambCtx.font = '700 26px "Space Grotesk", sans-serif';
  ambCtx.textAlign = 'center';
  ambCtx.textBaseline = 'middle';
  ambCtx.fillText('RESGATE • 193', 246, 150);
  // Janela cabine dianteira
  ambCtx.fillStyle = '#151e28';
  ambCtx.fillRect(392, 34, 96, 72);
  const ambMap = trackTex(finalizeColorTexture(ambC, 1, 1, aniso));
  ambMap.wrapS = ambMap.wrapT = THREE.ClampToEdgeWrapping;
  const cbmtAmbulanceSide = trackMat(
    new THREE.MeshStandardMaterial({ map: ambMap, roughness: 0.44, metalness: 0.18 })
  );

  const [ambFC, ambFCtx] = makeCanvas(256, 256);
  ambFCtx.fillStyle = '#f3f5f8';
  ambFCtx.fillRect(0, 0, 256, 256);
  ambFCtx.fillStyle = '#151e28';
  ambFCtx.fillRect(28, 34, 200, 78);
  ambFCtx.fillStyle = '#b91c1c';
  ambFCtx.fillRect(0, 130, 256, 22);
  ambFCtx.fillStyle = '#252a30';
  ambFCtx.fillRect(62, 168, 132, 42);
  ambFCtx.fillStyle = '#eef5ff';
  ambFCtx.fillRect(16, 170, 36, 34);
  ambFCtx.fillRect(204, 170, 36, 34);
  const ambFMap = trackTex(finalizeColorTexture(ambFC, 1, 1, aniso));
  ambFMap.wrapS = ambFMap.wrapT = THREE.ClampToEdgeWrapping;
  const cbmtAmbulanceFront = trackMat(
    new THREE.MeshStandardMaterial({ map: ambFMap, roughness: 0.44, metalness: 0.18 })
  );

  // 17J. Viatura Pickup CBMT — BOMBEIROS (vermelha + faixa amarela/branca)
  const [cbVC, cbVCtx] = makeCanvas(512, 256);
  cbVCtx.fillStyle = '#b91c1c';
  cbVCtx.fillRect(0, 0, 512, 256);
  cbVCtx.fillStyle = '#141c24';
  cbVCtx.fillRect(118, 18, 254, 72);
  cbVCtx.fillStyle = '#991b1b';
  cbVCtx.fillRect(240, 18, 10, 72);
  // Faixa refletiva amarela e branca
  cbVCtx.fillStyle = '#facc15';
  cbVCtx.fillRect(0, 118, 512, 16);
  cbVCtx.fillStyle = '#ffffff';
  cbVCtx.fillRect(0, 134, 512, 34);
  cbVCtx.fillStyle = '#b91c1c';
  cbVCtx.font = '700 30px "Space Grotesk", "Segoe UI", sans-serif';
  cbVCtx.textAlign = 'center';
  cbVCtx.textBaseline = 'middle';
  cbVCtx.fillText('BOMBEIROS', 268, 152);
  cbVCtx.fillStyle = '#16191e';
  cbVCtx.fillRect(58, 198, 86, 58);
  cbVCtx.fillRect(368, 198, 86, 58);
  const cbVMap = trackTex(finalizeColorTexture(cbVC, 1, 1, aniso));
  cbVMap.wrapS = cbVMap.wrapT = THREE.ClampToEdgeWrapping;
  const cbmtVtrSide = trackMat(
    new THREE.MeshStandardMaterial({
      map: cbVMap,
      roughness: 0.42,
      metalness: 0.24,
      envMapIntensity: 0.55,
    })
  );

  const [cbVFC, cbVFCtx] = makeCanvas(256, 256);
  cbVFCtx.fillStyle = '#b91c1c';
  cbVFCtx.fillRect(0, 0, 256, 256);
  cbVFCtx.fillStyle = '#facc15';
  cbVFCtx.fillRect(0, 56, 256, 16);
  cbVFCtx.fillStyle = '#1b2026';
  cbVFCtx.fillRect(46, 98, 164, 72);
  cbVFCtx.fillStyle = '#eef5ff';
  cbVFCtx.fillRect(14, 102, 34, 42);
  cbVFCtx.fillRect(208, 102, 34, 42);
  cbVFCtx.fillStyle = '#e5e7eb';
  cbVFCtx.fillRect(92, 192, 72, 24);
  const cbVFMap = trackTex(finalizeColorTexture(cbVFC, 1, 1, aniso));
  cbVFMap.wrapS = cbVFMap.wrapT = THREE.ClampToEdgeWrapping;
  const cbmtVtrFront = trackMat(
    new THREE.MeshStandardMaterial({ map: cbVFMap, roughness: 0.42, metalness: 0.24 })
  );

  const [cbVRC, cbVRCtx] = makeCanvas(256, 256);
  cbVRCtx.fillStyle = '#b91c1c';
  cbVRCtx.fillRect(0, 0, 256, 256);
  cbVRCtx.fillStyle = '#facc15';
  cbVRCtx.fillRect(0, 108, 256, 36);
  cbVRCtx.fillStyle = '#7f1d1d';
  cbVRCtx.fillRect(12, 86, 28, 66);
  cbVRCtx.fillRect(216, 86, 28, 66);
  cbVRCtx.fillStyle = '#181c22';
  cbVRCtx.font = '700 22px "Space Grotesk", sans-serif';
  cbVRCtx.textAlign = 'center';
  cbVRCtx.textBaseline = 'middle';
  cbVRCtx.fillText('CBMT 193', 128, 126);
  const cbVRMap = trackTex(finalizeColorTexture(cbVRC, 1, 1, aniso));
  cbVRMap.wrapS = cbVRMap.wrapT = THREE.ClampToEdgeWrapping;
  const cbmtVtrRear = trackMat(
    new THREE.MeshStandardMaterial({ map: cbVRMap, roughness: 0.44, metalness: 0.22 })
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
    highwayAsphalt,
    highwayShoulder,
    accessDirtRoad,
    crStucco,
    crFacadeFront,
    crFacadeSide,
    crGuaritaFacade,
    crMetalRoof,
    crPaver,
    crParkingDecal,
    crRailing,
    crAcCondenser,
    crPoliceSide,
    crPoliceFront,
    crPoliceRear,
    crFlagBrazil,
    crFlagMT,
    crFacadeFront2F,
    crFacadeSide2F,
    urbanAsphalt,
    urbanCrosswalk,
    urbanSidewalk,
    houseFacadeA,
    houseFacadeB,
    houseFacadeC,
    shopCornerFacade,
    roofClayTile,
    roofFiberCement,
    skylineFacadeA,
    skylineFacadeB,
    civilCarSide,
    urbanBusSide,
    sispenFacadeFront,
    sispenFacadeSide,
    sispenPrisonWall,
    sispenPavilionWall,
    sispenWatchtowerCabin,
    sispenConcertina,
    sispenVtrSide,
    sispenVtrFront,
    sispenVtrRear,
    cbmtFacadeFront,
    cbmtFacadeSide,
    cbmtAbtSide,
    cbmtAbtFront,
    cbmtAbtRear,
    cbmtAmbulanceSide,
    cbmtAmbulanceFront,
    cbmtVtrSide,
    cbmtVtrFront,
    cbmtVtrRear,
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
