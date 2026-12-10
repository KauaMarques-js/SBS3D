import * as THREE from 'three';
import { SecurityForce } from '../presets/siteConfig';

export const VTR_PAINT = {
  PM_CR: { base: '#f8f9fa', band: '#0056b3', stripe: '#00e5ff', code: 'PM_CR', marking: 'POLÍCIA' },
  CBMT: { base: '#c91818', band: '#941515', stripe: '#f59e0b', code: 'CBMT', marking: 'BOMBEIROS' },
  SISPEN: { base: '#1e2124', band: '#343a40', stripe: '#eab308', code: 'SISPEN', marking: 'POLÍCIA PENAL' },
} satisfies Record<SecurityForce, {
  base: string; band: string; stripe: string; code: string; marking: string;
}>;

export type PaintPanel = 'left' | 'right' | 'front' | 'rear' | 'hood' | 'roof';
const PANELS: Record<PaintPanel, [number, number, number, number]> = {
  left: [0, 0, 512, 128],
  right: [0, 128, 512, 128],
  front: [0, 256, 256, 128],
  rear: [256, 256, 256, 128],
  hood: [0, 384, 256, 128],
  roof: [256, 384, 256, 128],
};

export function paintUV(panel: PaintPanel, u: number, v: number): [number, number] {
  const [x, y, width, height] = PANELS[panel];
  return [(x + 2 + u * (width - 4)) / 512, 1 - (y + 2 + v * (height - 4)) / 512];
}

export function createVtrPaint(force: SecurityForce): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('O atlas das VTRs precisa de um contexto Canvas 2D.');
  const paint = VTR_PAINT[force];
  const ink = force === 'PM_CR' ? '#182a3e' : '#fff4dd';
  const polygon = (fill: string, points: readonly number[]) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  };
  const text = (value: string, x: number, y: number, size: number, color: string) => {
    ctx.font = `bold ${size}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  const badge = (x: number, y: number) => {
    polygon(ink, [x - 11, y - 12, x + 11, y - 12, x + 10, y + 2, x, y + 12, x - 10, y + 2]);
    polygon(paint.band, [x - 8, y - 9, x + 8, y - 9, x + 7, y + 1, x, y + 8, x - 7, y + 1]);
    ctx.fillStyle = paint.stripe;
    ctx.fillRect(x - 4, y - 5, 8, 4);
  };
  const panel = (id: PaintPanel, draw: () => void) => {
    const [x, y, width, height] = PANELS[id];
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();
    ctx.fillStyle = paint.base;
    ctx.fillRect(0, 0, width, height);
    draw();
    ctx.restore();
  };

  for (const id of ['left', 'right'] as const) {
    const rear = id === 'left' ? 0 : 512;
    const sign = id === 'left' ? 1 : -1;
    const at = (dist: number) => rear + sign * dist;
    panel(id, () => {
      ctx.save();
      ctx.translate(rear, 0);
      ctx.scale(sign, 1);
      polygon(paint.band, [0, 24, 128, 24, 205, 48, 512, 48, 512, 65, 190, 65, 116, 46, 0, 46]);
      polygon(paint.stripe, [0, 43, 117, 43, 194, 65, 512, 65, 512, 73, 190, 73, 115, 51, 0, 51]);
      ctx.strokeStyle = force === 'PM_CR' ? '#bfc8d1' : '#13181e';
      ctx.lineWidth = 1.5;
      for (const seam of [154, 230, 308]) {
        ctx.beginPath();
        ctx.moveTo(seam, 0);
        ctx.lineTo(seam + 6, 99);
        ctx.stroke();
        ctx.fillStyle = '#22282d';
        ctx.fillRect(seam - 16, 13, 13, 4);
      }
      if (force !== 'PM_CR') {
        for (let x = 16; x < 82; x += 12) {
          polygon(paint.stripe, [x, 76, x + 5, 76, x + 12, 88, x + 7, 88]);
        }
      }
      ctx.restore();
      badge(at(203), 27);
      text(paint.marking, at(251), 86, force === 'SISPEN' ? 17 : 19, ink);
      text(paint.code, at(98), 17, 17, ink);
    });
  }

  panel('front', () => {
    polygon('#171c20', [47, 29, 209, 29, 197, 105, 59, 105]);
    for (let y = 38; y < 100; y += 10) {
      ctx.fillStyle = y % 20 ? '#353d43' : '#262c31';
      ctx.fillRect(63, y, 130, 3);
    }
    for (const x of [10, 199]) {
      polygon('#151b21', [x, 27, x + 47, 23, x + 43, 53, x + 1, 57]);
      polygon('#dce8ed', [x + 3, 32, x + 44, 27, x + 40, 46, x + 4, 51]);
      ctx.fillStyle = '#fff1bc';
      ctx.fillRect(x + 6, 50, 32, 4);
    }
    text(paint.code, 128, 114, 16, '#d9e3ea');
  });
  panel('rear', () => {
    if (force === 'CBMT') {
      for (let y = -45; y < 130; y += 20) {
        polygon(paint.stripe, [0, y, 128, y + 49, 256, y, 256, y + 8,
          128, y + 57, 0, y + 8]);
      }
      ctx.fillStyle = paint.band;
      ctx.fillRect(38, 49, 180, 29);
    }
    ctx.fillStyle = '#2c1217';
    ctx.fillRect(8, 15, 14, 75);
    ctx.fillRect(234, 15, 14, 75);
    ctx.fillStyle = '#f34441';
    ctx.fillRect(11, 20, 8, 35);
    ctx.fillRect(237, 20, 8, 35);
    text(paint.marking, 128, 64, 19, ink);
    text(paint.code, 128, 103, 14, ink);
  });
  panel('hood', () => {
    badge(128, 43);
    text(paint.code, 128, 77, 24, ink);
  });
  panel('roof', () => {
    text(force === 'CBMT' ? 'BOMBEIROS • CBMT' : paint.code, 128, 73, 20, ink);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
