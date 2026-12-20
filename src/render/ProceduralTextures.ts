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

function finalizeTexture(canvas: HTMLCanvasElement, repeat = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function getBrickTexture(): THREE.Texture {
  const key = 'proc:brick';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const [canvas, ctx] = makeCanvas(256);
  // Mortar background
  ctx.fillStyle = '#4f3b31';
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
      const shade = 0.85 + Math.random() * 0.3;
      const red = Math.min(255, Math.floor(178 * shade));
      const green = Math.min(255, Math.floor(72 * shade));
      const blue = Math.min(255, Math.floor(42 * shade));

      ctx.fillStyle = `rgb(${red},${green},${blue})`;
      ctx.fillRect(x + mortar, y + mortar, brickW - mortar * 2, brickH - mortar * 2);

      // Highlight top edge
      ctx.fillStyle = 'rgba(255,210,170,0.16)';
      ctx.fillRect(x + mortar, y + mortar, brickW - mortar * 2, 3);
      // Shadow bottom edge
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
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
  grad.addColorStop(0, '#c8d0d8');
  grad.addColorStop(0.5, '#9aa4ae');
  grad.addColorStop(1, '#79838e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Inner beveled square panel
  ctx.strokeStyle = '#535c66';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 228, 228);

  ctx.strokeStyle = '#dce4ec';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 208, 208);

  // Cross X-rib like classic Battle City steel block
  ctx.strokeStyle = 'rgba(70,78,88,0.45)';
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
    ctx.fillStyle = '#474f57';
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e5edf5';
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
  ctx.fillStyle = '#5c4d3c';
  ctx.fillRect(0, 0, 512, 512);

  // Muddy patches and pebbles
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 6;
    const dark = Math.random() > 0.5;
    ctx.fillStyle = dark ? 'rgba(42,33,24,0.22)' : 'rgba(130,110,85,0.18)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle tile grid lines for tactical readability
  ctx.strokeStyle = 'rgba(25,20,15,0.12)';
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
  ctx.fillStyle = '#2d5c1e';
  ctx.fillRect(0, 0, 256, 256);

  const greens = ['#3b7528', '#4f9134', '#65ab43', '#244d17'];
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = greens[i % greens.length];
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const rx = 5 + Math.random() * 12;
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
  ctx.fillStyle = '#1f5e7d';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(130, 210, 245, 0.28)';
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
  grad.addColorStop(0, '#bae6f7');
  grad.addColorStop(1, '#85cbe6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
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
      tex.anisotropy = 4;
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
