import React, { useEffect, useRef } from 'react';
import { auroraEngine } from '../core/audioEngine';

interface AudioVisualizerProps {
  isPlaying: boolean;
  barCount?: number;
  height?: number;
  className?: string;
}

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({
  isPlaying,
  barCount = 20,
  height = 24,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    let phase = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth || 120;
      const h = height;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const live = auroraEngine.getVisualizerBars(barCount);
      const allFlat = live.every((v) => v <= 0.09);
      phase += isPlaying ? 0.09 : 0.015;

      const gap = 3;
      const barW = Math.max(2, (w - gap * (barCount - 1)) / barCount);

      for (let i = 0; i < barCount; i++) {
        let level = live[i] ?? 0.1;
        if (isPlaying && allFlat) {
          // Graceful organic motion if Web Audio graph is bypassed or in preview mode
          level = 0.25 + 0.55 * Math.abs(Math.sin(phase + i * 0.42) * Math.cos(phase * 0.65 - i * 0.2));
        } else if (!isPlaying) {
          level = 0.12;
        }
        const barH = Math.max(3, level * h);
        const x = i * (barW + gap);
        const y = h - barH;
        const grad = ctx.createLinearGradient(0, y, 0, h);
        grad.addColorStop(0, 'rgba(110, 243, 197, 0.92)');
        grad.addColorStop(1, 'rgba(92, 225, 230, 0.35)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, barW / 2);
        ctx.fill();
      }
      ctx.restore();
      raf = window.requestAnimationFrame(render);
    };

    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [isPlaying, barCount, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height }}
      className={`w-full block ${className}`}
      aria-hidden="true"
    />
  );
};
