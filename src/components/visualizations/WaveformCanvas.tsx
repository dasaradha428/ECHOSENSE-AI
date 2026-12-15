import React, { useEffect, useRef } from 'react';
import type { UnusualSegment } from '../../types/acoustic';

interface WaveformCanvasProps {
  envelope: Array<{ timeSec: number; min: number; max: number }>;
  durationSec: number;
  currentTimeSec?: number;
  unusualSegments?: UnusualSegment[];
  onSeek?: (timeSec: number) => void;
  height?: number;
  accentColor?: string;
}

export const WaveformCanvas: React.FC<WaveformCanvasProps> = ({
  envelope,
  durationSec,
  currentTimeSec = 0,
  unusualSegments = [],
  onSeek,
  height = 148,
  accentColor = '#06b6d4',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = height;
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let y = 0.25; y <= 0.75; y += 0.25) {
      ctx.beginPath();
      ctx.moveTo(0, h * y);
      ctx.lineTo(w, h * y);
      ctx.stroke();
    }

    // Highlight unusual segments
    if (durationSec > 0 && unusualSegments.length > 0) {
      for (const seg of unusualSegments) {
        const x1 = Math.max(0, (seg.startSec / durationSec) * w);
        const x2 = Math.min(w, (seg.endSec / durationSec) * w);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
        ctx.fillRect(x1, 0, Math.max(3, x2 - x1), h);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.6)';
        ctx.strokeRect(x1, 0.5, Math.max(3, x2 - x1), h - 1);
      }
    }

    // Center axis
    const midY = h / 2;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    // Waveform bars
    if (envelope.length > 0) {
      const barWidth = w / envelope.length;
      for (let i = 0; i < envelope.length; i++) {
        const pt = envelope[i];
        const x = i * barWidth;
        const yTop = midY - Math.min(1, Math.abs(pt.max)) * (h * 0.44);
        const yBot = midY + Math.min(1, Math.abs(pt.min)) * (h * 0.44);
        const barH = Math.max(1.5, yBot - yTop);
        const progressRatio = durationSec > 0 ? currentTimeSec / durationSec : 0;
        const isPlayed = i / envelope.length <= progressRatio;
        ctx.fillStyle = isPlayed ? '#a78bfa' : accentColor;
        ctx.fillRect(x, yTop, Math.max(1, barWidth - 0.6), barH);
      }
    }

    // Playhead
    if (durationSec > 0 && currentTimeSec > 0) {
      const px = Math.min(w, Math.max(0, (currentTimeSec / durationSec) * w));
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
  }, [envelope, durationSec, currentTimeSec, unusualSegments, height, accentColor]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSeek || durationSec <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * durationSec);
  };

  return (
    <div className="relative w-full">
      <canvas
        ref={canvasRef}
        onClick={handleClick}
        style={{ height: `${height}px` }}
        className={`w-full rounded-lg border border-slate-800/80 block ${
          onSeek ? 'cursor-pointer' : 'cursor-crosshair'
        }`}
      />
      <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
        <span>0.00s</span>
        {unusualSegments.length > 0 && (
          <span className="text-amber-400">
            Amber regions indicate detected temporal deviation windows
          </span>
        )}
        <span>{durationSec.toFixed(2)}s</span>
      </div>
    </div>
  );
};
