import React, { useEffect, useRef } from 'react';
import { getBuiltInTexturePreviewUrl } from '../render/ProceduralTextures';
import type { CustomTextureAsset, LevelData, TileDefinition } from '../types/game';

interface Level25DPreviewProps {
  level: LevelData;
  tileMap: Record<string, TileDefinition>;
  customTextures: CustomTextureAsset[];
  className?: string;
}

const imageCache = new Map<string, HTMLImageElement>();

function getCachedImage(url: string, onLoad: () => void): HTMLImageElement | null {
  const cached = imageCache.get(url);
  if (cached) {
    return cached.complete && cached.naturalWidth > 0 ? cached : null;
  }
  const img = new Image();
  img.onload = onLoad;
  img.src = url;
  imageCache.set(url, img);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export const Level25DPreview: React.FC<Level25DPreviewProps> = ({
  level,
  tileMap,
  customTextures,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;

    const draw = () => {
      if (cancelled) return;
      const cw = canvas.width;
      const ch = canvas.height;
      ctx.clearRect(0, 0, cw, ch);

      // Subtle atmospheric backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, ch);
      bgGrad.addColorStop(0, '#0c0a09');
      bgGrad.addColorStop(1, '#1c1917');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, cw, ch);

      const H = level.height;
      const W = level.width;

      // 2.5D perspective trapezoid projection (looking from south/+Z toward north/-Z)
      const topY = 20;
      const botY = ch - 12;
      const topHalfW = cw * 0.31;
      const botHalfW = cw * 0.46;
      const cx = cw * 0.5;

      const project = (r: number, c: number): [number, number] => {
        const t = r / H;
        // Slight perspective foreshortening
        const pt = Math.pow(t, 1.08);
        const y = topY + pt * (botY - topY);
        const halfW = topHalfW + pt * (botHalfW - topHalfW);
        const x = cx + ((c / W) - 0.5) * 2 * halfW;
        return [x, y];
      };

      // Draw board thickness (bottom edge)
      const [blx, bly] = project(H, 0);
      const [brx, bry] = project(H, W);
      ctx.fillStyle = '#292524';
      ctx.beginPath();
      ctx.moveTo(blx, bly);
      ctx.lineTo(brx, bry);
      ctx.lineTo(brx, bry + 7);
      ctx.lineTo(blx, bly + 7);
      ctx.closePath();
      ctx.fill();

      // Draw ground base
      const [tlx, tly] = project(0, 0);
      const [trx, try_] = project(0, W);
      ctx.fillStyle = '#9c7c52';
      ctx.beginPath();
      ctx.moveTo(tlx, tly);
      ctx.lineTo(trx, try_);
      ctx.lineTo(brx, bry);
      ctx.lineTo(blx, bly);
      ctx.closePath();
      ctx.fill();

      // Painter's algorithm: back (r=0) to front (r=H-1)
      for (let r = 0; r < H; r++) {
        for (let c = 0; c < W; c++) {
          const cellId = level.grid[r]?.[c] ?? 'empty';
          const def = tileMap[cellId] ?? tileMap['empty'];
          if (!def) continue;

          const [x0, y0] = project(r, c);
          const [x1, y1] = project(r, c + 1);
          const [x2, y2] = project(r + 1, c + 1);
          const [x3, y3] = project(r + 1, c);

          const customTex = def.visual.diffuseTextureId
            ? customTextures.find((t) => t.id === def.visual.diffuseTextureId)?.dataUrl
            : undefined;
          const previewUrl = customTex ?? getBuiltInTexturePreviewUrl(def.id);
          const img = previewUrl ? getCachedImage(previewUrl, draw) : null;

          const hVal = def.visual.height;
          const depthScale = 0.65 + (r / H) * 0.45;
          const extrudePx = hVal > 0 ? Math.max(3, hVal * 9 * depthScale) : 0;

          if (extrudePx > 0) {
            // Subtle shadow
            ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
            ctx.beginPath();
            ctx.moveTo(x3 + 2, y3 + 2);
            ctx.lineTo(x2 + 3, y2 + 2);
            ctx.lineTo(x1 + 3, y1 + 2);
            ctx.lineTo(x0 + 2, y0 + 2);
            ctx.closePath();
            ctx.fill();

            // Front vertical face (extruded)
            ctx.fillStyle = def.visual.colorTint === '#ffffff' ? '#78350f' : def.visual.colorTint;
            ctx.beginPath();
            ctx.moveTo(x3, y3 - extrudePx);
            ctx.lineTo(x2, y2 - extrudePx);
            ctx.lineTo(x2, y2);
            ctx.lineTo(x3, y3);
            ctx.closePath();
            ctx.fill();

            // Darken front face for 3D shading
            ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
            ctx.fill();
          }

          // Top face
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(x0, y0 - extrudePx);
          ctx.lineTo(x1, y1 - extrudePx);
          ctx.lineTo(x2, y2 - extrudePx);
          ctx.lineTo(x3, y3 - extrudePx);
          ctx.closePath();
          ctx.clip();

          if (img) {
            const minX = Math.min(x0, x3);
            const maxX = Math.max(x1, x2);
            const minY = Math.min(y0, y1) - extrudePx;
            const maxY = Math.max(y2, y3) - extrudePx;
            ctx.drawImage(img, minX, minY, maxX - minX, maxY - minY);
          } else {
            ctx.fillStyle = def.visual.colorTint;
            ctx.fill();
          }

          if (hVal < 0) {
            // Recessed water rim
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
          ctx.restore();

          // Crisp top edge highlight on raised blocks
          if (extrudePx > 0) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(x0, y0 - extrudePx);
            ctx.lineTo(x1, y1 - extrudePx);
            ctx.lineTo(x2, y2 - extrudePx);
            ctx.lineTo(x3, y3 - extrudePx);
            ctx.closePath();
            ctx.stroke();
          }
        }
      }
    };

    draw();
    return () => {
      cancelled = true;
    };
  }, [level, tileMap, customTextures]);

  return (
    <canvas
      ref={canvasRef}
      width={320}
      height={160}
      className={className}
    />
  );
};
