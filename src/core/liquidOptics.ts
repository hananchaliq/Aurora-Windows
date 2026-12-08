/**
 * Authentic Snell's Law Liquid Glass displacement + specular highlight generator
 * Ported 1:1 from liquid-nav reference optics so Windows matches iOS & Android.
 */

export interface LiquidOpticsMaps {
  displacementUrl: string;
  specularUrl: string;
  maxDisplacement: number;
}

export function generateLiquidLoupeMaps(
  width: number,
  height: number,
  bezelWidthRatio = 0.2,
  refractiveIndex = 1.5
): LiquidOpticsMaps {
  const safeW = Math.max(64, Math.round(width));
  const safeH = Math.max(36, Math.round(height));
  const canvas = document.createElement('canvas');
  canvas.width = safeW;
  canvas.height = safeH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { displacementUrl: '', specularUrl: '', maxDisplacement: 1 };
  }

  const radius = safeH / 2;
  const bezelPx = Math.max(4, Math.min(radius, safeH * bezelWidthRatio));
  const samples = 128;
  const profile = new Float32Array(samples);
  let maxDisp = 0;

  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1);
    const heightNorm = Math.pow(1 - Math.pow(1 - t, 4), 0.25);
    const slope = (Math.pow(1 - t, 3) / Math.max(0.001, Math.pow(heightNorm, 3))) * 1.15;
    const angleInc = Math.atan(slope);
    const sinRef = Math.sin(angleInc) / refractiveIndex;
    const angleRef = Math.asin(Math.max(-0.99, Math.min(0.99, sinRef)));
    const disp = Math.tan(angleInc - angleRef) * (heightNorm * 1.45 + 0.55);
    profile[i] = disp;
    if (Math.abs(disp) > maxDisp) maxDisp = Math.abs(disp);
  }
  const normMax = maxDisp || 1;

  const dispImg = ctx.createImageData(safeW, safeH);
  const specImg = ctx.createImageData(safeW, safeH);
  const dData = dispImg.data;
  const sData = specImg.data;
  const halfW = safeW / 2;
  const halfH = safeH / 2;
  const innerHalfW = Math.max(0, halfW - radius);

  for (let y = 0; y < safeH; y++) {
    const py = y + 0.5 - halfH;
    for (let x = 0; x < safeW; x++) {
      const px = x + 0.5 - halfW;
      const qx = Math.abs(px) - innerHalfW;
      const qy = Math.abs(py);
      const dx = Math.max(qx, 0);
      const dy = Math.max(qy, 0);
      const dist = Math.hypot(dx, dy) + Math.min(Math.max(qx, qy), 0) - radius;
      const idx = (y * safeW + x) * 4;

      if (dist <= 0) {
        const edgeDist = -dist;
        let nx = 0;
        let ny = 0;
        if (qx > 0) {
          const len = Math.hypot(qx, qy) || 1;
          nx = (px >= 0 ? 1 : -1) * (qx / len);
          ny = (py >= 0 ? 1 : -1) * (qy / len);
        } else {
          ny = py >= 0 ? 1 : -1;
        }

        if (edgeDist < bezelPx) {
          const t = edgeDist / bezelPx;
          const sIdx = Math.min(samples - 1, Math.floor(t * (samples - 1)));
          const mag = profile[sIdx] / normMax;
          const shiftX = -nx * mag;
          const shiftY = -ny * mag;

          dData[idx] = Math.round((shiftX * 0.5 + 0.5) * 255);
          dData[idx + 1] = Math.round((shiftY * 0.5 + 0.5) * 255);
          dData[idx + 2] = 128;
          dData[idx + 3] = 255;

          // Rim specular caustic light from top-left (-0.42, -0.91)
          const rimFactor = Math.pow(1 - t, 2.3);
          const lightDot = Math.max(0, nx * -0.42 + ny * -0.91);
          const oppDot = Math.max(0, nx * 0.35 + ny * 0.94) * 0.45;
          const alpha = Math.min(1, rimFactor * (0.35 + lightDot * 0.95 + oppDot));
          sData[idx] = 255;
          sData[idx + 1] = 255;
          sData[idx + 2] = 255;
          sData[idx + 3] = Math.round(alpha * 210);
        } else {
          dData[idx] = 128;
          dData[idx + 1] = 128;
          dData[idx + 2] = 128;
          dData[idx + 3] = 255;
          sData[idx + 3] = 0;
        }
      } else {
        dData[idx] = 128;
        dData[idx + 1] = 128;
        dData[idx + 2] = 128;
        dData[idx + 3] = 255;
        sData[idx + 3] = 0;
      }
    }
  }

  ctx.putImageData(dispImg, 0, 0);
  const displacementUrl = canvas.toDataURL('image/png');
  ctx.putImageData(specImg, 0, 0);
  const specularUrl = canvas.toDataURL('image/png');

  return { displacementUrl, specularUrl, maxDisplacement: normMax };
}
