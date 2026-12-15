import React, { useEffect, useRef, useState } from 'react';

interface SpectrogramCanvasProps {
  melSpectrogram: number[][]; // [time][melBin] 0..1
  durationSec: number;
  maxFreqHz: number;
  height?: number;
}

/**
 * Maps normalized 0..1 intensity to scientific dark-navy -> cyan -> violet -> amber colormap.
 */
function intensityToRgb(v: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, v));
  if (x < 0.25) {
    const t = x / 0.25;
    return [Math.round(7 + t * 8), Math.round(11 + t * 40), Math.round(22 + t * 78)];
  }
  if (x < 0.55) {
    const t = (x - 0.25) / 0.3;
    return [Math.round(15 - t * 9), Math.round(51 + t * 131), Math.round(100 + t * 112)];
  }
  if (x < 0.82) {
    const t = (x - 0.55) / 0.27;
    return [Math.round(6 + t * 133), Math.round(182 - t * 90), Math.round(212 + t * 34)];
  }
  const t = (x - 0.82) / 0.18;
  return [Math.round(139 + t * 110), Math.round(92 + t * 130), Math.round(246 - t * 150)];
}

export const SpectrogramCanvas: React.FC<SpectrogramCanvasProps> = ({
  melSpectrogram,
  durationSec,
  maxFreqHz,
  height = 180,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [probe, setProbe] = useState<{ timeSec: number; freqHz: number; intensity: number } | null>(
    null
  );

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
        // Low mel bins at bottom, high mel bins at top
        const y = h - (r + 1) * cellH;
        ctx.fillRect(c * cellW, y, Math.ceil(cellW), Math.ceil(cellH));
      }
    }
  }, [melSpectrogram, height]);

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

    setProbe({
      timeSec: Number((rx * durationSec).toFixed(2)),
      freqHz: Math.round(ry * maxFreqHz),
      intensity: Number((val * 100).toFixed(0)),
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
          className="w-full rounded-lg border border-slate-800/80 block cursor-crosshair"
        />
        {probe && (
          <div className="pointer-events-none absolute top-2 right-2 rounded bg-slate-950/90 border border-slate-700/80 px-2.5 py-1 text-[11px] font-mono tabular-nums text-cyan-200">
            t={probe.timeSec.toFixed(2)}s · ~{probe.freqHz} Hz · {probe.intensity}% energy
          </div>
        )}
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
        <span>20 Hz – {Math.round(maxFreqHz)} Hz (Mel Scale)</span>
        <div className="flex items-center gap-2">
          <span>Low</span>
          <div className="h-2 w-24 rounded-sm bg-gradient-to-r from-[#070b16] via-[#06b6d4] via-[#8b5cf6] to-[#f59e0b]" />
          <span>Peak</span>
        </div>
      </div>
    </div>
  );
};
