import * as THREE from 'three';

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

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D indisponível');
  return [c, ctx];
}

function finalizeMap(
  canvas: HTMLCanvasElement,
  aniso: number,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = aniso;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function paintPowderCoatGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number,
  count: number,
  alphaMax = 0.032
): void {
  const rng = createRng(seed);
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const a = rng() * alphaMax;
    ctx.fillStyle = rng() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(24,30,38,${a})`;
    ctx.fillRect(x, y, 2, 2);
  }
}

function drawPhillipsScrew(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  g.addColorStop(0, '#eef2f6');
  g.addColorStop(0.7, '#9aa3ad');
  g.addColorStop(1, '#58606a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3c434c';
  ctx.lineWidth = Math.max(1.5, r * 0.24);
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy);
  ctx.lineTo(cx + r * 0.55, cy);
  ctx.moveTo(cx, cy - r * 0.55);
  ctx.lineTo(cx, cy + r * 0.55);
  ctx.stroke();
}

export interface BTRackTextureSet {
  louverMap: THREE.CanvasTexture;
  louverBump: THREE.CanvasTexture;
  rectifierMap: THREE.CanvasTexture;
  rectifierBump: THREE.CanvasTexture;
  rectifierRough: THREE.CanvasTexture;
  breakerMap: THREE.CanvasTexture;
  breakerBump: THREE.CanvasTexture;
  thermalMap: THREE.CanvasTexture;
  thermalBump: THREE.CanvasTexture;
  batteryLabelMap: THREE.CanvasTexture;
  dispose(): void;
}

export interface BTCabinetTextureSet {
  doorExtMap: THREE.CanvasTexture;
  doorExtBump: THREE.CanvasTexture;
  doorIntMap: THREE.CanvasTexture;
  doorIntBump: THREE.CanvasTexture;
  sideBodyMap: THREE.CanvasTexture;
  pedestalTopMap: THREE.CanvasTexture;
  pedestalTopBump: THREE.CanvasTexture;
  pedestalSideMap: THREE.CanvasTexture;
  pedestalSideBump: THREE.CanvasTexture;
  dispose(): void;
}

/**
 * Gera texturas procedurais de alta nitidez (1024px) fiéis à foto real do Rack Interno ERB BT:
 * - Grade superior de ranhuras verticais
 * - Módulo Retificador/Controlador com LCD escuro, botões, etiquetas e marcações dos puxadores
 * - Painel de Disjuntores com legenda de circuitos, LEDs e moldura da janela DIN
 * - Manta térmica aluminizada do compartimento inferior + etiqueta da bateria estacionária
 */
export function createBTRackTextures(aniso = 8): BTRackTextureSet {
  // ---------------------------------------------------------------------------
  // 1. Grade Superior de Ventilação (1024x256) — duas fileiras de ranhuras verticais
  // ---------------------------------------------------------------------------
  const [lvC, lvCtx] = makeCanvas(1024, 256);
  const [lvBC, lvBCtx] = makeCanvas(1024, 256);

  const lvGrad = lvCtx.createLinearGradient(0, 0, 0, 256);
  lvGrad.addColorStop(0, '#dfe3e7');
  lvGrad.addColorStop(1, '#cdd3d9');
  lvCtx.fillStyle = lvGrad;
  lvCtx.fillRect(0, 0, 1024, 256);
  paintPowderCoatGrain(lvCtx, 1024, 256, 301, 6000, 0.028);

  lvBCtx.fillStyle = '#c8c8c8';
  lvBCtx.fillRect(0, 0, 1024, 256);

  // Moldura leve de encaixe + parafusos nas extremidades
  lvCtx.strokeStyle = 'rgba(65, 74, 84, 0.35)';
  lvCtx.lineWidth = 4;
  lvCtx.strokeRect(4, 4, 1016, 248);
  drawPhillipsScrew(lvCtx, 34, 62, 11);
  drawPhillipsScrew(lvCtx, 34, 194, 11);
  drawPhillipsScrew(lvCtx, 990, 62, 11);
  drawPhillipsScrew(lvCtx, 990, 194, 11);

  // Duas fileiras de 36 ranhuras verticais nítidas (exatamente como a foto real)
  const slots = 36;
  const startX = 82;
  const totalW = 860;
  const pitch = totalW / slots;
  const slotW = Math.floor(pitch * 0.52);

  for (const rowY of [38, 138]) {
    const slotH = 80;
    for (let i = 0; i < slots; i++) {
      const sx = Math.round(startX + i * pitch);
      // Fundo interno escuro da ranhura
      lvCtx.fillStyle = '#232830';
      lvCtx.fillRect(sx, rowY, slotW, slotH);
      // Sombra interna superior (profundidade da chapa)
      lvCtx.fillStyle = '#12151a';
      lvCtx.fillRect(sx, rowY, slotW, 14);
      // Borda inferior iluminada da chapa estampada
      lvCtx.fillStyle = 'rgba(255,255,255,0.65)';
      lvCtx.fillRect(sx, rowY + slotH, slotW, 3);

      lvBCtx.fillStyle = '#181818';
      lvBCtx.fillRect(sx, rowY, slotW, slotH);
      lvBCtx.fillStyle = '#f0f0f0';
      lvBCtx.fillRect(sx, rowY + slotH, slotW, 4);
    }
  }

  const louverMap = finalizeMap(lvC, aniso, true);
  const louverBump = finalizeMap(lvBC, aniso, false);

  // ---------------------------------------------------------------------------
  // 2. Painel Retificador / Controlador de Energia (1024x1024 mapeado no 3U)
  // ---------------------------------------------------------------------------
  const [rtC, rtCtx] = makeCanvas(1024, 1024);
  const [rtBC, rtBCtx] = makeCanvas(1024, 1024);
  const [rtRC, rtRCtx] = makeCanvas(1024, 1024);

  const rtGrad = rtCtx.createLinearGradient(0, 0, 1024, 1024);
  rtGrad.addColorStop(0, '#e0e4e8');
  rtGrad.addColorStop(0.55, '#d5dade');
  rtGrad.addColorStop(1, '#c8cfd6');
  rtCtx.fillStyle = rtGrad;
  rtCtx.fillRect(0, 0, 1024, 1024);
  paintPowderCoatGrain(rtCtx, 1024, 1024, 419, 14000, 0.026);

  rtBCtx.fillStyle = '#b8b8b8';
  rtBCtx.fillRect(0, 0, 1024, 1024);
  // Roughness fosco na chapa (~0.58) e espelhado no visor LCD (~0.14)
  rtRCtx.fillStyle = '#949494';
  rtRCtx.fillRect(0, 0, 1024, 1024);

  // Linhas de divisão das orelhas de fixação + parafusos Phillips
  rtCtx.strokeStyle = 'rgba(70, 80, 92, 0.35)';
  rtCtx.lineWidth = 4;
  rtCtx.strokeRect(4, 4, 1016, 1016);
  rtCtx.beginPath();
  rtCtx.moveTo(64, 0);
  rtCtx.lineTo(64, 1024);
  rtCtx.moveTo(960, 0);
  rtCtx.lineTo(960, 1024);
  rtCtx.stroke();

  [140, 512, 884].forEach((sy) => {
    drawPhillipsScrew(rtCtx, 32, sy, 14);
    drawPhillipsScrew(rtCtx, 992, sy, 14);
  });

  // Recorte sutil do módulo central de controle (alinhado com a foto real)
  rtCtx.strokeStyle = 'rgba(75, 85, 97, 0.32)';
  rtCtx.lineWidth = 3;
  rtCtx.strokeRect(386, 62, 252, 868);
  rtBCtx.strokeStyle = '#606060';
  rtBCtx.lineWidth = 5;
  rtBCtx.strokeRect(386, 62, 252, 868);

  // Moldura escura do Visor LCD centralizado
  rtCtx.fillStyle = '#20262e';
  rtCtx.fillRect(422, 118, 180, 390);
  rtCtx.strokeStyle = '#4e5864';
  rtCtx.lineWidth = 5;
  rtCtx.strokeRect(422, 118, 180, 390);
  rtBCtx.fillStyle = '#424242';
  rtBCtx.fillRect(422, 118, 180, 390);

  // Tela LCD interna (fundo azul-ardósia escuro com leitura nítida de telemetria)
  const lcdGrad = rtCtx.createLinearGradient(434, 138, 590, 488);
  lcdGrad.addColorStop(0, '#192a38');
  lcdGrad.addColorStop(0.55, '#13202b');
  lcdGrad.addColorStop(1, '#0e1720');
  rtCtx.fillStyle = lcdGrad;
  rtCtx.fillRect(436, 140, 152, 346);
  rtRCtx.fillStyle = '#242424'; // Vidro LCD levemente reflexivo
  rtRCtx.fillRect(436, 140, 152, 346);

  // Leitura sutil no visor LCD (tensão DC, corrente, status flutuante)
  rtCtx.fillStyle = '#8fd3e8';
  rtCtx.font = '600 32px "IBM Plex Mono", monospace';
  rtCtx.fillText('48.2V', 454, 224);
  rtCtx.font = '500 22px "IBM Plex Mono", monospace';
  rtCtx.fillStyle = '#73b9cf';
  rtCtx.fillText('I: 08.4A', 454, 282);
  rtCtx.fillText('FLT  OK', 454, 336);
  // Barra de carga da bateria no LCD
  rtCtx.strokeStyle = '#6eb4ca';
  rtCtx.lineWidth = 3;
  rtCtx.strokeRect(454, 382, 92, 46);
  rtCtx.fillStyle = '#6eb4ca';
  rtCtx.fillRect(546, 396, 8, 18);
  for (let b = 0; b < 4; b++) {
    rtCtx.fillRect(462 + b * 20, 392, 14, 26);
  }

  // Reflexo diagonal suave no vidro do LCD
  rtCtx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  rtCtx.beginPath();
  rtCtx.moveTo(436, 140);
  rtCtx.lineTo(540, 140);
  rtCtx.lineTo(436, 360);
  rtCtx.closePath();
  rtCtx.fill();

  // 4 botões discretos de navegação abaixo do LCD (como na foto real)
  const btnXs = [434, 476, 518, 560];
  btnXs.forEach((bx) => {
    rtCtx.fillStyle = '#aeb6bf';
    rtCtx.fillRect(bx, 566, 28, 56);
    rtCtx.strokeStyle = '#5e6772';
    rtCtx.lineWidth = 3;
    rtCtx.strokeRect(bx, 566, 28, 56);
    rtBCtx.fillStyle = '#e8e8e8';
    rtBCtx.fillRect(bx, 566, 28, 56);
  });

  // Micro LEDs de estado (normal / alarme) abaixo dos botões
  rtCtx.fillStyle = '#2ea85e';
  rtCtx.beginPath();
  rtCtx.arc(462, 694, 9, 0, Math.PI * 2);
  rtCtx.fill();
  rtCtx.fillStyle = '#64707d';
  rtCtx.beginPath();
  rtCtx.arc(512, 694, 9, 0, Math.PI * 2);
  rtCtx.fill();
  rtCtx.beginPath();
  rtCtx.arc(562, 694, 9, 0, Math.PI * 2);
  rtCtx.fill();

  // Etiqueta técnica branca/cinza ao lado superior direito do LCD (idêntica à foto real!)
  rtCtx.fillStyle = '#f3f4f6';
  rtCtx.fillRect(666, 98, 166, 186);
  rtCtx.strokeStyle = '#9aa3ad';
  rtCtx.lineWidth = 3;
  rtCtx.strokeRect(666, 98, 166, 186);
  rtCtx.fillStyle = '#1f2937';
  rtCtx.font = '700 20px "IBM Plex Mono", monospace';
  rtCtx.fillText('RETIF 48V', 680, 146);
  rtCtx.fillStyle = '#4b5563';
  rtCtx.font = '500 15px "IBM Plex Mono", monospace';
  rtCtx.fillText('SBS • ERB BT', 680, 184);
  rtCtx.fillText('SN 4082-119', 680, 214);
  // Micro código de barras
  rtCtx.fillStyle = '#111827';
  for (let bc = 0; bc < 24; bc++) {
    const bw = bc % 3 === 0 ? 4 : 2;
    rtCtx.fillRect(680 + bc * 5.5, 232, bw, 32);
  }

  // Conector preto de serviço / dados no quadrante inferior direito (como na foto real)
  rtCtx.fillStyle = '#1a1e24';
  rtCtx.fillRect(666, 706, 108, 118);
  rtCtx.strokeStyle = '#525b66';
  rtCtx.lineWidth = 4;
  rtCtx.strokeRect(666, 706, 108, 118);
  rtCtx.fillStyle = '#0e1116';
  rtCtx.fillRect(688, 730, 64, 70);
  rtBCtx.fillStyle = '#282828';
  rtBCtx.fillRect(666, 706, 108, 118);

  // Marcação sutil dos pés dos dois puxadores metálicos U (esquerda e direita)
  [168, 856].forEach((hx) => {
    drawPhillipsScrew(rtCtx, hx, 250, 12);
    drawPhillipsScrew(rtCtx, hx, 774, 12);
  });

  // Legenda sutil de entrada no painel esquerdo
  rtCtx.fillStyle = '#525c67';
  rtCtx.font = '600 18px "IBM Plex Mono", monospace';
  rtCtx.fillText('POWER UNIT', 214, 868);

  const rectifierMap = finalizeMap(rtC, aniso, true);
  const rectifierBump = finalizeMap(rtBC, aniso, false);
  const rectifierRough = finalizeMap(rtRC, aniso, false);

  // ---------------------------------------------------------------------------
  // 3. Painel de Disjuntores — DISJUNTORES (1024x1024)
  // ---------------------------------------------------------------------------
  const [brC, brCtx] = makeCanvas(1024, 1024);
  const [brBC, brBCtx] = makeCanvas(1024, 1024);

  const brGrad = brCtx.createLinearGradient(0, 0, 1024, 1024);
  brGrad.addColorStop(0, '#dde1e6');
  brGrad.addColorStop(0.6, '#d1d6dc');
  brGrad.addColorStop(1, '#c4cbd2');
  brCtx.fillStyle = brGrad;
  brCtx.fillRect(0, 0, 1024, 1024);
  paintPowderCoatGrain(brCtx, 1024, 1024, 577, 14000, 0.026);

  brBCtx.fillStyle = '#bababa';
  brBCtx.fillRect(0, 0, 1024, 1024);

  brCtx.strokeStyle = 'rgba(65, 75, 86, 0.36)';
  brCtx.lineWidth = 4;
  brCtx.strokeRect(4, 4, 1016, 1016);
  brCtx.beginPath();
  brCtx.moveTo(64, 0);
  brCtx.lineTo(64, 1024);
  brCtx.moveTo(960, 0);
  brCtx.lineTo(960, 1024);
  brCtx.stroke();

  [175, 512, 850].forEach((sy) => {
    drawPhillipsScrew(brCtx, 32, sy, 14);
    drawPhillipsScrew(brCtx, 992, sy, 14);
  });

  // Lado esquerdo: indicadores LED + pequena placa de status e fusíveis (fiel à foto real)
  brCtx.fillStyle = '#22c55e';
  brCtx.beginPath();
  brCtx.arc(146, 224, 14, 0, Math.PI * 2);
  brCtx.fill();
  brCtx.strokeStyle = '#475569';
  brCtx.lineWidth = 3;
  brCtx.stroke();

  brCtx.fillStyle = '#9ca3af';
  brCtx.beginPath();
  brCtx.arc(204, 224, 12, 0, Math.PI * 2);
  brCtx.fill();
  brCtx.stroke();

  brCtx.fillStyle = '#374151';
  brCtx.font = '600 20px "IBM Plex Mono", monospace';
  brCtx.fillText('AC ON   ALM', 118, 286);

  // Pequena janela/faixa escura de bornes/indicadores no canto inferior esquerdo
  brCtx.fillStyle = '#1e242b';
  brCtx.fillRect(108, 636, 240, 118);
  brCtx.strokeStyle = '#64707d';
  brCtx.lineWidth = 4;
  brCtx.strokeRect(108, 636, 240, 118);
  for (let k = 0; k < 5; k++) {
    brCtx.fillStyle = k < 2 ? '#60a5fa' : '#94a3b8';
    brCtx.fillRect(128 + k * 42, 668, 22, 54);
  }

  // Moldura da janela retangular embutida do Trilho DIN (centro-direita)
  // Coordenadas alinhadas exatamente com os 10 mini-disjuntores 3D no RackInterno.ts
  const winX = 418;
  const winY = 236;
  const winW = 496;
  const winH = 446;

  brCtx.fillStyle = '#161b21';
  brCtx.fillRect(winX, winY, winW, winH);
  brCtx.strokeStyle = '#58626e';
  brCtx.lineWidth = 8;
  brCtx.strokeRect(winX, winY, winW, winH);
  brBCtx.fillStyle = '#262626';
  brBCtx.fillRect(winX, winY, winW, winH);

  // Cabeçalho discreto acima da janela DIN
  brCtx.fillStyle = '#2b3440';
  brCtx.font = '700 24px "IBM Plex Mono", monospace';
  brCtx.fillText('DISTRIBUIÇÃO DC / DISJUNTORES', winX, 198);

  // Faixa nítida de etiquetas individuais sob os 10 mini-disjuntores
  brCtx.fillStyle = '#f1f3f5';
  brCtx.fillRect(winX, 710, winW, 92);
  brCtx.strokeStyle = '#7e8894';
  brCtx.lineWidth = 3;
  brCtx.strokeRect(winX, 710, winW, 92);

  const breakerLabels = ['Q1', 'Q2', 'B1', 'B2', 'R1', 'R2', 'ERB', 'LNK', 'FAN', 'AUX'];
  const colStep = winW / breakerLabels.length;
  brCtx.font = '700 18px "IBM Plex Mono", monospace';
  brCtx.textAlign = 'center';
  breakerLabels.forEach((lbl, idx) => {
    const cx = winX + (idx + 0.5) * colStep;
    if (idx > 0) {
      brCtx.strokeStyle = '#cbd5e1';
      brCtx.lineWidth = 2;
      brCtx.beginPath();
      brCtx.moveTo(winX + idx * colStep, 710);
      brCtx.lineTo(winX + idx * colStep, 802);
      brCtx.stroke();
    }
    brCtx.fillStyle = idx < 2 ? '#111827' : '#1e3a5f';
    brCtx.fillText(lbl, cx, 766);
  });
  brCtx.textAlign = 'left';

  const breakerMap = finalizeMap(brC, aniso, true);
  const breakerBump = finalizeMap(brBC, aniso, false);

  // ---------------------------------------------------------------------------
  // 4. Manta Térmica Aluminizada do Compartimento Inferior (512x512)
  // ---------------------------------------------------------------------------
  const [thC, thCtx] = makeCanvas(512, 512);
  const [thBC, thBCtx] = makeCanvas(512, 512);

  thCtx.fillStyle = '#b9c0c7';
  thCtx.fillRect(0, 0, 512, 512);
  thBCtx.fillStyle = '#808080';
  thBCtx.fillRect(0, 0, 512, 512);

  // Dobras/ondulações suaves características da manta térmica vista na foto real
  const thRng = createRng(912);
  for (let i = 0; i < 110; i++) {
    const x1 = thRng() * 512;
    const y1 = thRng() * 512;
    const len = 60 + thRng() * 140;
    const ang = (thRng() - 0.5) * 0.7;
    const bright = thRng() > 0.5;
    thCtx.strokeStyle = bright ? 'rgba(245,248,252,0.22)' : 'rgba(55,64,74,0.18)';
    thCtx.lineWidth = 3 + thRng() * 7;
    thCtx.beginPath();
    thCtx.moveTo(x1, y1);
    thCtx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
    thCtx.stroke();

    thBCtx.strokeStyle = bright ? 'rgba(220,220,220,0.35)' : 'rgba(40,40,40,0.35)';
    thBCtx.lineWidth = 4 + thRng() * 6;
    thBCtx.beginPath();
    thBCtx.moveTo(x1, y1);
    thBCtx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
    thBCtx.stroke();
  }
  paintPowderCoatGrain(thCtx, 512, 512, 913, 5000, 0.04);

  const thermalMap = finalizeMap(thC, aniso, true);
  const thermalBump = finalizeMap(thBC, aniso, false);
  thermalMap.wrapS = thermalMap.wrapT = THREE.RepeatWrapping;
  thermalBump.wrapS = thermalBump.wrapT = THREE.RepeatWrapping;

  // ---------------------------------------------------------------------------
  // 5. Frente da Bateria Estacionária (512x512) — corpo grafite fosco + selo técnico
  // ---------------------------------------------------------------------------
  const [btC, btCtx] = makeCanvas(512, 512);
  const btGrad = btCtx.createLinearGradient(0, 0, 0, 512);
  btGrad.addColorStop(0, '#272b30');
  btGrad.addColorStop(0.5, '#1f2328');
  btGrad.addColorStop(1, '#171a1e');
  btCtx.fillStyle = btGrad;
  btCtx.fillRect(0, 0, 512, 512);
  paintPowderCoatGrain(btCtx, 512, 512, 661, 6000, 0.035);

  // Nervuras verticais sutis do invólucro ABS da bateria estacionária
  for (const rx of [68, 174, 338, 444]) {
    btCtx.fillStyle = 'rgba(255,255,255,0.035)';
    btCtx.fillRect(rx, 24, 6, 464);
    btCtx.fillStyle = 'rgba(0,0,0,0.28)';
    btCtx.fillRect(rx + 6, 24, 5, 464);
  }

  // Etiqueta técnica discreta da bateria estacionária
  btCtx.fillStyle = '#e6e8ec';
  btCtx.fillRect(108, 148, 296, 134);
  btCtx.fillStyle = '#b53328';
  btCtx.fillRect(108, 148, 296, 28);
  btCtx.fillStyle = '#ffffff';
  btCtx.font = '700 15px "IBM Plex Mono", monospace';
  btCtx.fillText('BATERIA ESTACIONÁRIA VRLA', 124, 167);
  btCtx.fillStyle = '#181c20';
  btCtx.font = '700 26px "Space Grotesk", sans-serif';
  btCtx.fillText('12V • 105Ah', 124, 212);
  btCtx.fillStyle = '#4b5563';
  btCtx.font = '500 14px "IBM Plex Mono", monospace';
  btCtx.fillText('AGM DEEP CYCLE • TELECOM', 124, 242);
  btCtx.fillText('FLUTUAÇÃO: 13.6V - 13.8V', 124, 265);

  const batteryLabelMap = finalizeMap(btC, aniso, true);

  return {
    louverMap,
    louverBump,
    rectifierMap,
    rectifierBump,
    rectifierRough,
    breakerMap,
    breakerBump,
    thermalMap,
    thermalBump,
    batteryLabelMap,
    dispose() {
      louverMap.dispose();
      louverBump.dispose();
      rectifierMap.dispose();
      rectifierBump.dispose();
      rectifierRough.dispose();
      breakerMap.dispose();
      breakerBump.dispose();
      thermalMap.dispose();
      thermalBump.dispose();
      batteryLabelMap.dispose();
    },
  };
}

/**
 * Gera texturas procedurais 1024x1024 para o Gabinete Outdoor BT:
 * - Face externa da porta (pintura eletrostática fosca + venezianas + poeira sutil na base)
 * - Face interna da porta (dobra perimetral + borracha preta de vedação + esquema elétrico)
 * - Laterais externas com sutil desgaste/poeira perto do rodapé
 * - Pedestal de concreto real com porosidade, junta de fôrma e AO de contato pintado
 */
export function createBTCabinetTextures(aniso = 8): BTCabinetTextureSet {
  // ---------------------------------------------------------------------------
  // 1. Face Externa da Porta (1024x1024)
  // ---------------------------------------------------------------------------
  const [deC, deCtx] = makeCanvas(1024, 1024);
  const [deBC, deBCtx] = makeCanvas(1024, 1024);

  const extGrad = deCtx.createLinearGradient(0, 0, 1024, 1024);
  extGrad.addColorStop(0, '#dae0e6');
  extGrad.addColorStop(0.6, '#ced5dc');
  extGrad.addColorStop(1, '#c0c8d0');
  deCtx.fillStyle = extGrad;
  deCtx.fillRect(0, 0, 1024, 1024);
  paintPowderCoatGrain(deCtx, 1024, 1024, 104, 16000, 0.03);

  deBCtx.fillStyle = '#b4b4b4';
  deBCtx.fillRect(0, 0, 1024, 1024);

  // Vinco perimetral da folha da porta + fresta de sombra
  deCtx.strokeStyle = 'rgba(42, 50, 60, 0.52)';
  deCtx.lineWidth = 14;
  deCtx.strokeRect(10, 10, 1004, 1004);
  deCtx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
  deCtx.lineWidth = 4;
  deCtx.strokeRect(24, 24, 976, 976);
  deBCtx.strokeStyle = '#505050';
  deBCtx.lineWidth = 12;
  deBCtx.strokeRect(14, 14, 996, 996);

  // Venezianas superiores de exaustão
  for (let i = 0; i < 6; i++) {
    const ly = 86 + i * 24;
    deCtx.fillStyle = '#37414d';
    deCtx.fillRect(140, ly, 744, 10);
    deCtx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    deCtx.fillRect(140, ly + 10, 744, 3);
    deBCtx.fillStyle = '#202020';
    deBCtx.fillRect(140, ly, 744, 10);
    deBCtx.fillStyle = '#efefef';
    deBCtx.fillRect(140, ly + 10, 744, 4);
  }

  // Placa técnica industrial discreta (sem ciano neon)
  deCtx.fillStyle = '#1f252c';
  deCtx.fillRect(140, 272, 324, 78);
  deCtx.strokeStyle = '#9aa3ad';
  deCtx.lineWidth = 3;
  deCtx.strokeRect(144, 276, 316, 70);
  deCtx.fillStyle = '#f2f1ec';
  deCtx.font = '700 22px "IBM Plex Mono", monospace';
  deCtx.fillText('GABINETE OUTDOOR', 162, 308);
  deCtx.fillStyle = '#b9bec6';
  deCtx.font = '500 17px "IBM Plex Mono", monospace';
  deCtx.fillText('SBS • ERB BT • IP55', 162, 335);

  // Venezianas inferiores de admissão de ar
  for (let i = 0; i < 7; i++) {
    const ly = 720 + i * 24;
    deCtx.fillStyle = '#37414d';
    deCtx.fillRect(140, ly, 744, 10);
    deCtx.fillStyle = 'rgba(255, 255, 255, 0.48)';
    deCtx.fillRect(140, ly + 10, 744, 3);
    deBCtx.fillStyle = '#202020';
    deBCtx.fillRect(140, ly, 744, 10);
    deBCtx.fillStyle = '#efefef';
    deBCtx.fillRect(140, ly + 10, 744, 4);
  }

  // Sutil poeira de campo e desgaste perto da base
  const dustExt = deCtx.createLinearGradient(0, 860, 0, 1024);
  dustExt.addColorStop(0, 'rgba(116, 98, 76, 0)');
  dustExt.addColorStop(1, 'rgba(116, 98, 76, 0.24)');
  deCtx.fillStyle = dustExt;
  deCtx.fillRect(0, 860, 1024, 164);

  const doorExtMap = finalizeMap(deC, aniso, true);
  const doorExtBump = finalizeMap(deBC, aniso, false);

  // ---------------------------------------------------------------------------
  // 2. Face Interna da Porta (1024x1024) — dobra, borracha de vedação, esquema elétrico
  // ---------------------------------------------------------------------------
  const [diC, diCtx] = makeCanvas(1024, 1024);
  const [diBC, diBCtx] = makeCanvas(1024, 1024);

  // Fundo interno em chapa cinza-claro industrial
  const intGrad = diCtx.createLinearGradient(0, 0, 1024, 1024);
  intGrad.addColorStop(0, '#d6dce2');
  intGrad.addColorStop(0.6, '#cbd2d9');
  intGrad.addColorStop(1, '#bfc7cf');
  diCtx.fillStyle = intGrad;
  diCtx.fillRect(0, 0, 1024, 1024);
  paintPowderCoatGrain(diCtx, 1024, 1024, 208, 14000, 0.028);

  diBCtx.fillStyle = '#a8a8a8';
  diBCtx.fillRect(0, 0, 1024, 1024);

  // Dobra perimetral externa da chapa (abas dobradas + chanfros de 45° nos 4 cantos)
  diCtx.fillStyle = '#b4bcc5';
  diCtx.fillRect(0, 0, 1024, 52);
  diCtx.fillRect(0, 972, 1024, 52);
  diCtx.fillRect(0, 0, 52, 1024);
  diCtx.fillRect(972, 0, 52, 1024);

  // Linhas de dobra metálica em 45° nos cantos
  diCtx.strokeStyle = 'rgba(48, 56, 66, 0.42)';
  diCtx.lineWidth = 4;
  diCtx.beginPath();
  diCtx.moveTo(0, 0);
  diCtx.lineTo(52, 52);
  diCtx.moveTo(1024, 0);
  diCtx.lineTo(972, 52);
  diCtx.moveTo(0, 1024);
  diCtx.lineTo(52, 972);
  diCtx.moveTo(1024, 1024);
  diCtx.lineTo(972, 972);
  diCtx.stroke();

  // Sombra da dobra + perfil metálico interno em relevo
  diCtx.strokeStyle = 'rgba(28, 34, 42, 0.45)';
  diCtx.lineWidth = 6;
  diCtx.strokeRect(52, 52, 920, 920);
  diBCtx.fillStyle = '#e0e0e0';
  diBCtx.fillRect(0, 0, 1024, 52);
  diBCtx.fillRect(0, 972, 1024, 52);
  diBCtx.fillRect(0, 0, 52, 1024);
  diBCtx.fillRect(972, 0, 52, 1024);

  // Borracha preta contínua de vedação (EPDM gasket) contornando toda a porta
  diCtx.strokeStyle = '#1b1f24';
  diCtx.lineWidth = 30;
  diCtx.strokeRect(72, 72, 880, 880);
  // Realce sutil da textura da borracha de vedação
  diCtx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  diCtx.lineWidth = 4;
  diCtx.strokeRect(64, 64, 896, 896);
  diBCtx.strokeStyle = '#ffffff';
  diBCtx.lineWidth = 30;
  diBCtx.strokeRect(72, 72, 880, 880);

  // Perfis de reforço internos (tubos perfurados verticais nas bordas da folha)
  diCtx.fillStyle = '#c1c8d0';
  diCtx.fillRect(108, 118, 44, 788);
  diCtx.fillRect(872, 118, 44, 788);
  diCtx.strokeStyle = 'rgba(55, 65, 77, 0.38)';
  diCtx.lineWidth = 3;
  diCtx.strokeRect(108, 118, 44, 788);
  diCtx.strokeRect(872, 118, 44, 788);

  // Furos oblongos nos perfis verticais de reforço
  diCtx.fillStyle = '#3b444f';
  for (let hy = 152; hy < 880; hy += 44) {
    diCtx.fillRect(124, hy, 12, 20);
    diCtx.fillRect(888, hy, 12, 20);
    diBCtx.fillStyle = '#242424';
    diBCtx.fillRect(124, hy, 12, 20);
    diBCtx.fillRect(888, hy, 12, 20);
  }

  // Grade interna atrás das venezianas superiores/inferiores (filtro anti-poeira)
  for (const [gy, gh] of [
    [122, 134],
    [714, 152],
  ]) {
    diCtx.fillStyle = '#404a56';
    diCtx.fillRect(198, gy, 628, gh);
    diCtx.strokeStyle = 'rgba(255,255,255,0.22)';
    diCtx.lineWidth = 2;
    for (let x = 210; x < 820; x += 14) {
      diCtx.beginPath();
      diCtx.moveTo(x, gy);
      diCtx.lineTo(x, gy + gh);
      diCtx.stroke();
    }
    diCtx.strokeStyle = '#66717e';
    diCtx.lineWidth = 6;
    diCtx.strokeRect(198, gy, 628, gh);
  }

  // Porta-documentos / Esquema Elétrico técnico fixado no centro-baixo da porta
  const docX = 246;
  const docY = 342;
  const docW = 510;
  const docH = 310;
  // Sombra da bolsa metálica/plástica
  diCtx.fillStyle = 'rgba(20, 26, 34, 0.22)';
  diCtx.fillRect(docX + 6, docY + 8, docW, docH);
  // Folha do diagrama unifilar dentro da bolsa
  diCtx.fillStyle = '#f2f3f0';
  diCtx.fillRect(docX, docY, docW, docH);
  diCtx.strokeStyle = '#737d89';
  diCtx.lineWidth = 4;
  diCtx.strokeRect(docX, docY, docW, docH);
  // Aba superior metálica/plástica translúcida do porta-documentos
  diCtx.fillStyle = 'rgba(180, 192, 204, 0.42)';
  diCtx.fillRect(docX, docY + 184, docW, 126);
  diCtx.strokeStyle = '#5f6a77';
  diCtx.lineWidth = 3;
  diCtx.beginPath();
  diCtx.moveTo(docX, docY + 184);
  diCtx.lineTo(docX + docW, docY + 184);
  diCtx.stroke();

  // Conteúdo nítido do esquema elétrico unifilar
  diCtx.fillStyle = '#182028';
  diCtx.font = '700 18px "IBM Plex Mono", monospace';
  diCtx.fillText('ESQUEMA ELÉTRICO — ERB BT', docX + 24, docY + 38);
  diCtx.strokeStyle = '#334155';
  diCtx.lineWidth = 2.5;
  diCtx.strokeRect(docX + 24, docY + 58, 92, 46);
  diCtx.strokeRect(docX + 154, docY + 58, 108, 46);
  diCtx.strokeRect(docX + 300, docY + 58, 100, 46);
  diCtx.strokeRect(docX + 154, docY + 128, 108, 42);
  diCtx.strokeRect(docX + 300, docY + 128, 100, 42);
  // Linhas de ligação do diagrama
  diCtx.beginPath();
  diCtx.moveTo(docX + 116, docY + 81);
  diCtx.lineTo(docX + 154, docY + 81);
  diCtx.moveTo(docX + 262, docY + 81);
  diCtx.lineTo(docX + 300, docY + 81);
  diCtx.moveTo(docX + 208, docY + 104);
  diCtx.lineTo(docX + 208, docY + 128);
  diCtx.moveTo(docX + 350, docY + 104);
  diCtx.lineTo(docX + 350, docY + 128);
  diCtx.stroke();

  diCtx.fillStyle = '#1e293b';
  diCtx.font = '600 13px "IBM Plex Mono", monospace';
  diCtx.fillText('AC IN', docX + 44, docY + 86);
  diCtx.fillText('QDC / 48V', docX + 170, docY + 86);
  diCtx.fillText('ERB BT', docX + 322, docY + 86);
  diCtx.fillText('BATERIA', docX + 176, docY + 154);
  diCtx.fillText('LINK', docX + 332, docY + 154);

  diCtx.fillStyle = '#475569';
  diCtx.font = '500 12px "IBM Plex Mono", monospace';
  diCtx.fillText('ATENÇÃO: DESLIGAR DISJUNTOR GERAL ANTES DE MANUTENÇÃO', docX + 24, docY + 232);
  diCtx.fillText('ATERRAMENTO OBRIGATÓRIO • REVISÃO 2.1', docX + 24, docY + 258);

  // Selo de aterramento (amarelo/verde discreto) perto da borda da dobradiça inferior
  diCtx.fillStyle = '#d4b230';
  diCtx.beginPath();
  diCtx.arc(178, 888, 18, 0, Math.PI * 2);
  diCtx.fill();
  diCtx.strokeStyle = '#1f2937';
  diCtx.lineWidth = 3;
  diCtx.beginPath();
  diCtx.moveTo(178, 876);
  diCtx.lineTo(178, 891);
  diCtx.moveTo(167, 891);
  diCtx.lineTo(189, 891);
  diCtx.moveTo(171, 896);
  diCtx.lineTo(185, 896);
  diCtx.moveTo(175, 901);
  diCtx.lineTo(181, 901);
  diCtx.stroke();

  diBCtx.fillStyle = '#d6d6d6';
  diBCtx.fillRect(docX, docY, docW, docH);

  const doorIntMap = finalizeMap(diC, aniso, true);
  const doorIntBump = finalizeMap(diBC, aniso, false);

  // ---------------------------------------------------------------------------
  // 3. Laterais Externas do Gabinete (512x512) — fosca + sutil poeira na base
  // ---------------------------------------------------------------------------
  const [sbC, sbCtx] = makeCanvas(512, 512);
  const sbGrad = sbCtx.createLinearGradient(0, 0, 0, 512);
  sbGrad.addColorStop(0, '#d8dfe5');
  sbGrad.addColorStop(0.75, '#cad2da');
  sbGrad.addColorStop(1, '#bcc4cc');
  sbCtx.fillStyle = sbGrad;
  sbCtx.fillRect(0, 0, 512, 512);
  paintPowderCoatGrain(sbCtx, 512, 512, 315, 7500, 0.03);
  const sbDust = sbCtx.createLinearGradient(0, 410, 0, 512);
  sbDust.addColorStop(0, 'rgba(116, 98, 76, 0)');
  sbDust.addColorStop(1, 'rgba(116, 98, 76, 0.25)');
  sbCtx.fillStyle = sbDust;
  sbCtx.fillRect(0, 410, 512, 102);
  const sideBodyMap = finalizeMap(sbC, aniso, true);

  // ---------------------------------------------------------------------------
  // 4. Pedestal de Concreto Real (1024x1024 Top + 512x256 Side) com AO de Contato
  // ---------------------------------------------------------------------------
  const [ptC, ptCtx] = makeCanvas(1024, 1024);
  const [ptBC, ptBCtx] = makeCanvas(1024, 1024);

  ptCtx.fillStyle = '#a4a8ac';
  ptCtx.fillRect(0, 0, 1024, 1024);
  ptBCtx.fillStyle = '#808080';
  ptBCtx.fillRect(0, 0, 1024, 1024);

  const cRng = createRng(742);
  // Manchas tonais orgânicas de cura do concreto
  for (let i = 0; i < 160; i++) {
    const cx = cRng() * 1024;
    const cy = cRng() * 1024;
    const cr = 26 + cRng() * 96;
    const light = cRng() > 0.48;
    const g = ptCtx.createRadialGradient(cx, cy, 4, cx, cy, cr);
    g.addColorStop(0, light ? 'rgba(218,220,218,0.13)' : 'rgba(84,88,92,0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ptCtx.fillStyle = g;
    ptCtx.beginPath();
    ptCtx.arc(cx, cy, cr, 0, Math.PI * 2);
    ptCtx.fill();
  }

  // Porosidade fina + grãos de areia e brita miúda + micro-vazios no bumpMap
  for (let i = 0; i < 36000; i++) {
    const x = cRng() * 1024;
    const y = cRng() * 1024;
    const s = cRng() > 0.85 ? 3 : 2;
    const v = cRng();
    if (v < 0.38) {
      ptCtx.fillStyle = `rgba(58, 62, 66, ${0.06 + cRng() * 0.14})`;
      ptBCtx.fillStyle = `rgba(30, 30, 30, ${0.15 + cRng() * 0.25})`;
    } else if (v < 0.72) {
      ptCtx.fillStyle = `rgba(224, 224, 220, ${0.05 + cRng() * 0.11})`;
      ptBCtx.fillStyle = `rgba(215, 215, 215, ${0.12 + cRng() * 0.22})`;
    } else {
      ptCtx.fillStyle = `rgba(126, 118, 104, ${0.05 + cRng() * 0.1})`;
      ptBCtx.fillStyle = `rgba(110, 110, 110, 0.15)`;
    }
    ptCtx.fillRect(x, y, s, s);
    ptBCtx.fillRect(x, y, s, s);
  }

  // Marca discreta de desempenadeira / junta de dilatação no meio do pedestal
  ptCtx.strokeStyle = 'rgba(64, 68, 72, 0.28)';
  ptCtx.lineWidth = 3;
  ptCtx.beginPath();
  ptCtx.moveTo(534, 0);
  ptCtx.lineTo(534, 1024);
  ptCtx.stroke();
  ptBCtx.strokeStyle = '#2c2c2c';
  ptBCtx.lineWidth = 5;
  ptBCtx.beginPath();
  ptBCtx.moveTo(534, 0);
  ptBCtx.lineTo(534, 1024);
  ptBCtx.stroke();

  // Sutil chanfro e sujeira natural nas bordas externas do bloco de concreto
  ptCtx.strokeStyle = 'rgba(72, 68, 60, 0.34)';
  ptCtx.lineWidth = 22;
  ptCtx.strokeRect(0, 0, 1024, 1024);

  // Sombra de Contato (Ambient Occlusion) pintada sob o Gabinete Outdoor (04)
  // Pedestal: w=3.25 (x local -1.625..+1.625), d=1.56 (z local -0.78..+0.78)
  // Gabinete fica centrado em x=-0.75 relativo ao pedestal (u = (-0.75 + 1.625)/3.25 = 0.269),
  // largura relativa 1.08/3.25 = 0.332, profundidade relativa 0.88/1.56 = 0.564
  const paintAO = (
    cxNorm: number,
    cyNorm: number,
    wNorm: number,
    hNorm: number,
    strength: number
  ) => {
    const cx = cxNorm * 1024;
    const cy = cyNorm * 1024;
    const rw = wNorm * 1024;
    const rh = hNorm * 1024;
    for (let layer = 5; layer >= 1; layer--) {
      const expand = layer * 14;
      const a = (strength / 5) * (1 - (layer - 1) * 0.14);
      ptCtx.fillStyle = `rgba(26, 29, 33, ${a.toFixed(3)})`;
      ptCtx.fillRect(cx - rw * 0.5 - expand, cy - rh * 0.5 - expand, rw + expand * 2, rh + expand * 2);
    }
  };

  // AO sob o Gabinete Outdoor 04
  paintAO(0.269, 0.5, 0.338, 0.57, 0.44);
  // AO sob as duas sapatas do suporte H-frame do Teltronic 03 (xRel = +0.95 ± 0.28 -> u = 0.706 & 0.878, v = 0.41)
  paintAO(0.706, 0.41, 0.062, 0.125, 0.42);
  paintAO(0.878, 0.41, 0.062, 0.125, 0.42);

  const pedestalTopMap = finalizeMap(ptC, aniso, true);
  const pedestalTopBump = finalizeMap(ptBC, aniso, false);

  // Laterais do pedestal (512x256) com marcas de fôrma de madeira e terra na base
  const [psC, psCtx] = makeCanvas(512, 256);
  const [psBC, psBCtx] = makeCanvas(512, 256);
  psCtx.fillStyle = '#999da2';
  psCtx.fillRect(0, 0, 512, 256);
  psBCtx.fillStyle = '#808080';
  psBCtx.fillRect(0, 0, 512, 256);

  const sRng = createRng(821);
  for (let i = 0; i < 12000; i++) {
    const x = sRng() * 512;
    const y = sRng() * 256;
    const dark = sRng() > 0.5;
    psCtx.fillStyle = dark ? 'rgba(52,56,60,0.14)' : 'rgba(220,220,216,0.1)';
    psCtx.fillRect(x, y, 2, 2);
    psBCtx.fillStyle = dark ? 'rgba(35,35,35,0.22)' : 'rgba(210,210,210,0.2)';
    psBCtx.fillRect(x, y, 2, 2);
  }
  // Linhas sutis horizontais de fôrma + terra respingada na base
  psCtx.strokeStyle = 'rgba(65, 68, 72, 0.24)';
  psCtx.lineWidth = 2;
  psCtx.beginPath();
  psCtx.moveTo(0, 124);
  psCtx.lineTo(512, 124);
  psCtx.stroke();
  const baseMud = psCtx.createLinearGradient(0, 185, 0, 256);
  baseMud.addColorStop(0, 'rgba(96, 84, 68, 0)');
  baseMud.addColorStop(1, 'rgba(72, 64, 52, 0.42)');
  psCtx.fillStyle = baseMud;
  psCtx.fillRect(0, 185, 512, 71);

  const pedestalSideMap = finalizeMap(psC, aniso, true);
  const pedestalSideBump = finalizeMap(psBC, aniso, false);
  pedestalSideMap.wrapS = pedestalSideBump.wrapS = THREE.RepeatWrapping;

  return {
    doorExtMap,
    doorExtBump,
    doorIntMap,
    doorIntBump,
    sideBodyMap,
    pedestalTopMap,
    pedestalTopBump,
    pedestalSideMap,
    pedestalSideBump,
    dispose() {
      doorExtMap.dispose();
      doorExtBump.dispose();
      doorIntMap.dispose();
      doorIntBump.dispose();
      sideBodyMap.dispose();
      pedestalTopMap.dispose();
      pedestalTopBump.dispose();
      pedestalSideMap.dispose();
      pedestalSideBump.dispose();
    },
  };
}
