import * as THREE from 'three';
import type { CustomTextureAsset } from '../types/game';

const textureCache = new Map<string, THREE.Texture>();

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeat = 1,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function getBrickTexture(): THREE.Texture {
  const key = 'proc:brick';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = makeCanvas(256);
  // Warm sandy mortar background
  ctx.fillStyle = '#6a5547';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const brickH = 256 / rows;
  const brickW = 256 / cols;
  const mortar = 3;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (brickW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * brickW + offset;
      const y = r * brickH;
      const shade = 0.88 + Math.random() * 0.28;
      const red = Math.min(255, Math.floor(206 * shade));
      const green = Math.min(255, Math.floor(90 * shade));
      const blue = Math.min(255, Math.floor(54 * shade));

      ctx.fillStyle = `rgb(${red},${green},${blue})`;
      ctx.fillRect(x + mortar, y + mortar, brickW - mortar * 2, brickH - mortar * 2);

      // Clay grain speckles
      for (let g = 0; g < 18; g++) {
        ctx.fillStyle =
          g % 2 === 0 ? 'rgba(255,220,180,0.14)' : 'rgba(60,20,10,0.16)';
        ctx.fillRect(
          x + mortar + Math.random() * (brickW - mortar * 2 - 3),
          y + mortar + Math.random() * (brickH - mortar * 2 - 3),
          2 + Math.random() * 3,
          2
        );
      }

      // Highlight top edge
      ctx.fillStyle = 'rgba(255,225,190,0.28)';
      ctx.fillRect(x + mortar, y + mortar, brickW - mortar * 2, 3);
      // Shadow bottom edge
      ctx.fillStyle = 'rgba(30,10,5,0.26)';
      ctx.fillRect(x + mortar, y + brickH - mortar - 3, brickW - mortar * 2, 3);
    }
  }

  const tex = finalizeTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

export function getSteelTexture(): THREE.Texture {
  const key = 'proc:steel';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = makeCanvas(256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#e3ebf2');
  grad.addColorStop(0.5, '#bcc6d0');
  grad.addColorStop(1, '#94a0ac');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Brushed metal streaks
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(40,50,60,0.06)';
    ctx.fillRect(0, Math.random() * 256, 256, 1.5);
  }

  // Inner beveled square panel
  ctx.strokeStyle = '#626d78';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 228, 228);

  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 208, 208);

  // Cross X-rib
  ctx.strokeStyle = 'rgba(70,80,92,0.45)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(28, 28);
  ctx.lineTo(228, 228);
  ctx.moveTo(228, 28);
  ctx.lineTo(28, 228);
  ctx.stroke();

  // Rivets in 4 corners
  const rivets = [
    [34, 34],
    [222, 34],
    [34, 222],
    [222, 222],
  ];
  for (const [rx, ry] of rivets) {
    ctx.fillStyle = '#4a535d';
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(rx - 2, ry - 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = finalizeTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

export function getGroundTexture(): THREE.Texture {
  const key = 'proc:ground';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = makeCanvas(512);
  // Warm realistic yellow-earth / ochre soil base
  const baseGrad = ctx.createLinearGradient(0, 0, 512, 512);
  baseGrad.addColorStop(0, '#b9996b');
  baseGrad.addColorStop(0.5, '#ad8b5c');
  baseGrad.addColorStop(1, '#ba996a');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Soft soil patches (light sand & warm clay)
  for (let i = 0; i < 140; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 14 + Math.random() * 34;
    const light = Math.random() > 0.45;
    ctx.fillStyle = light ? 'rgba(218, 190, 142, 0.16)' : 'rgba(130, 96, 56, 0.15)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine gravel, pebbles & sand grains
  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 0.8 + Math.random() * 2.8;
    const roll = Math.random();
    ctx.fillStyle =
      roll < 0.35
        ? 'rgba(92, 68, 40, 0.28)'
        : roll < 0.7
        ? 'rgba(235, 212, 168, 0.26)'
        : 'rgba(145, 114, 72, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle dry soil cracks
  ctx.strokeStyle = 'rgba(105, 76, 44, 0.2)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 24; i++) {
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (Math.random() - 0.5) * 28;
      cy += (Math.random() - 0.5) * 28;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Subtle tactical tile grid lines
  ctx.strokeStyle = 'rgba(90, 68, 42, 0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 512, 512);

  const tex = finalizeTexture(canvas, 13);
  textureCache.set(key, tex);
  return tex;
}

export function getBushTexture(): THREE.Texture {
  const key = 'proc:bush';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = '#387624';
  ctx.fillRect(0, 0, 256, 256);

  const greens = ['#488e2e', '#5ea83b', '#79c44d', '#2b5e1a', '#8bd459'];
  for (let i = 0; i < 520; i++) {
    ctx.fillStyle = greens[i % greens.length];
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const rx = 5 + Math.random() * 13;
    const ry = 3 + Math.random() * 7;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.random() * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = finalizeTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

export function getWaterTexture(): THREE.Texture {
  const key = 'proc:water';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = '#257296';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(165, 228, 255, 0.36)';
  ctx.lineWidth = 3;
  for (let y = 16; y < 256; y += 32) {
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const wy = y + Math.sin((x / 256) * Math.PI * 4) * 5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  const tex = finalizeTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

export function getIceTexture(): THREE.Texture {
  const key = 'proc:ice';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = makeCanvas(256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#cdeeff');
  grad.addColorStop(1, '#98d8f0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    const x1 = Math.random() * 256;
    const y1 = Math.random() * 256;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + (Math.random() - 0.5) * 90, y1 + (Math.random() - 0.5) * 90);
    ctx.stroke();
  }

  const tex = finalizeTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates a grayscale bump map for tactile surface relief under directional light.
 */
export function getBumpTexture(id: string): THREE.Texture | undefined {
  if (id !== 'empty' && id !== 'brick' && id !== 'steel') return undefined;
  const key = `bump:${id}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = makeCanvas(256);
  if (id === 'empty') {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const v = Math.floor(80 + Math.random() * 110);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2.5, 2.5);
    }
    const tex = finalizeTexture(canvas, 13, false);
    textureCache.set(key, tex);
    return tex;
  }

  if (id === 'brick') {
    ctx.fillStyle = '#303030';
    ctx.fillRect(0, 0, 256, 256);
    const rows = 8;
    const cols = 4;
    const brickH = 256 / rows;
    const brickW = 256 / cols;
    const mortar = 3;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (brickW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const v = Math.floor(195 + Math.random() * 45);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(
          c * brickW + offset + mortar,
          r * brickH + mortar,
          brickW - mortar * 2,
          brickH - mortar * 2
        );
      }
    }
    const tex = finalizeTexture(canvas, 1, false);
    textureCache.set(key, tex);
    return tex;
  }

  // Steel bump
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#404040';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 228, 228);
  const tex = finalizeTexture(canvas, 1, false);
  textureCache.set(key, tex);
  return tex;
}

export function loadCustomTexture(
  assetId: string | undefined,
  assets: CustomTextureAsset[],
  fallbackId: string
): THREE.Texture {
  if (assetId) {
    const key = `custom:${assetId}`;
    if (textureCache.has(key)) return textureCache.get(key)!;
    const asset = assets.find((a) => a.id === assetId);
    if (asset) {
      const loader = new THREE.TextureLoader();
      const tex = loader.load(asset.dataUrl);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 8;
      textureCache.set(key, tex);
      return tex;
    }
  }

  switch (fallbackId) {
    case 'brick':
      return getBrickTexture();
    case 'steel':
      return getSteelTexture();
    case 'bush':
      return getBushTexture();
    case 'water':
      return getWaterTexture();
    case 'ice':
      return getIceTexture();
    default:
      return getGroundTexture();
  }
}

export function invalidateCustomTextureCache(assetId: string): void {
  const key = `custom:${assetId}`;
  const existing = textureCache.get(key);
  if (existing) {
    existing.dispose();
    textureCache.delete(key);
  }
}

export const BUILT_IN_TEXTURE_ITEMS = [
  { id: 'brick', name: '紅磚牆', category: 'wall' },
  { id: 'steel', name: '裝甲鋼牆', category: 'wall' },
  { id: 'bush', name: '密林草叢', category: 'cover' },
  { id: 'water', name: '護城河道', category: 'hazard' },
  { id: 'ice', name: '冰封路面', category: 'ground' },
  { id: 'empty', name: '戰場黃土地', category: 'ground' },
] as const;

const previewUrlCache = new Map<string, string>();

export function getBuiltInTexturePreviewUrl(tileId: string): string | undefined {
  if (previewUrlCache.has(tileId)) return previewUrlCache.get(tileId);
  let tex: THREE.Texture | undefined;
  switch (tileId) {
    case 'brick':
      tex = getBrickTexture();
      break;
    case 'steel':
      tex = getSteelTexture();
      break;
    case 'bush':
      tex = getBushTexture();
      break;
    case 'water':
      tex = getWaterTexture();
      break;
    case 'ice':
      tex = getIceTexture();
      break;
    case 'empty':
      tex = getGroundTexture();
      break;
    default:
      return undefined;
  }
  const canvas = tex.image as HTMLCanvasElement | undefined;
  if (!canvas || typeof canvas.toDataURL !== 'function') return undefined;
  const url = canvas.toDataURL('image/png');
  previewUrlCache.set(tileId, url);
  return url;
}
