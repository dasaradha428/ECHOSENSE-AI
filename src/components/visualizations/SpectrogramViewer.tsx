import React, { useEffect, useRef, useState } from 'react';
import type { ExplainableHotspot } from '../../types/acoustic';

interface SpectrogramViewerProps {
  melSpectrogram: number[][]; // [time][melBin] 0..1
  saliencyMatrix?: number[][];
  hotspots?: ExplainableHotspot[];
  showSaliencyOverlay?: boolean;
  durationSec: number;
  maxFreqHz: number;
  height?: number;
}

function intensityToRgb(v: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, v));
  if (x < 0.25) {
    const t = x / 0.25;
    return [Math.round(20 + t * 10), Math.round(35 + t * 45), Math.round(61 + t * 90)];
  }
  if (x < 0.55) {
    const t = (x - 0.25) / 0.3;
    return [Math.round(30 - t * 17), Math.round(80 + t * 68), Math.round(151 + t * 50)];
  }
  if (x < 0.82) {
    const t = (x - 0.55) / 0.27;
    return [Math.round(13 + t * 204), Math.round(148 - t * 29), Math.round(136 - t * 130)];
  }
  const t = (x - 0.82) / 0.18;
  return [Math.round(217 + t * 30), Math.round(119 + t * 105), Math.round(6 + t * 60)];
}

export const SpectrogramViewer: React.FC<SpectrogramViewerProps> = ({
  melSpectrogram,
  saliencyMatrix,
  hotspots = [],
  showSaliencyOverlay = false,
  durationSec,
  maxFreqHz,
  height = 180,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [probe, setProbe] = useState<{
    timeSec: number;
    freqHz: number;
    intensity: number;
    saliency?: number;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cols = melSpectrogram.length;
    const rows = cols > 0 ? melSpectrogram[0].length : 0;
    if (cols === 0 || rows === 0) return;

    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = height;
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cellW = w / cols;
    const cellH = h / rows;

    for (let c = 0; c < cols; c++) {
      const frame = melSpectrogram[c];
      for (let r = 0; r < rows; r++) {
        const [red, green, blue] = intensityToRgb(frame[r]);
        ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
        const y = h - (r + 1) * cellH;
        ctx.fillRect(c * cellW, y, Math.ceil(cellW), Math.ceil(cellH));

        // Explainable AI saliency heatmap overlay
        if (showSaliencyOverlay && saliencyMatrix?.[c]?.[r] && saliencyMatrix[c][r] > 0.45) {
          const alpha = Math.min(0.75, saliencyMatrix[c][r] * 0.78);
          ctx.fillStyle = `rgba(220, 38, 38, ${alpha})`;
          ctx.fillRect(c * cellW, y, Math.ceil(cellW), Math.ceil(cellH));
        }
      }
    }

    // Draw Explainable AI bounding boxes for concentrated hotspots
    if (showSaliencyOverlay && durationSec > 0 && maxFreqHz > 0) {
      for (const hs of hotspots) {
        const x1 = (hs.startSec / durationSec) * w;
        const x2 = Math.max(x1 + 6, (hs.endSec / durationSec) * w);
        const yTop = h - (hs.freqMaxHz / maxFreqHz) * h;
        const yBot = h - (hs.freqMinHz / maxFreqHz) * h;
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x1, Math.max(1, yTop), x2 - x1, Math.max(12, yBot - yTop));
      }
    }
  }, [melSpectrogram, saliencyMatrix, hotspots, showSaliencyOverlay, durationSec, maxFreqHz, height]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const cols = melSpectrogram.length;
    const rows = cols > 0 ? melSpectrogram[0].length : 0;
    if (cols === 0 || rows === 0) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const rx = Math.min(0.999, Math.max(0, (e.clientX - rect.left) / rect.width));
    const ry = Math.min(0.999, Math.max(0, 1 - (e.clientY - rect.top) / rect.height));
    const c = Math.floor(rx * cols);
    const r = Math.floor(ry * rows);
    const val = melSpectrogram[c]?.[r] ?? 0;
    const sal = saliencyMatrix?.[c]?.[r];

    setProbe({
      timeSec: Number((rx * durationSec).toFixed(2)),
      freqHz: Math.round(ry * maxFreqHz),
      intensity: Number((val * 100).toFixed(0)),
      saliency: typeof sal === 'number' ? Number((sal * 100).toFixed(0)) : undefined,
    });
  };

  return (
    <div className="relative w-full">
      <div className="relative">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setProbe(null)}
          style={{ height: `${height}px` }}
          className="w-full rounded-lg border border-[#E2E8F0] block cursor-crosshair"
        />
        {probe && (
          <div className="pointer-events-none absolute top-2 right-2 rounded bg-[#14233D]/95 px-2.5 py-1 text-[11px] font-mono tabular-nums text-white shadow">
            t={probe.timeSec.toFixed(2)}s · {probe.freqHz} Hz · {probe.intensity}%
            {showSaliencyOverlay && probe.saliency !== undefined
              ? ` · saliency ${probe.saliency}%`
              : ''}
          </div>
        )}
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#64748B]">
        <span>20 Hz – {Math.round(maxFreqHz)} Hz (Mel Scale)</span>
        <div className="flex items-center gap-2">
          <span>Low</span>
          <div className="h-2 w-24 rounded-sm bg-gradient-to-r from-[#14233D] via-[#0D9488] to-[#D97706]" />
          <span>Peak</span>
        </div>
      </div>
    </div>
  );
};
