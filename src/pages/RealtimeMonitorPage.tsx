import React, { useEffect, useRef, useState } from 'react';
import { Activity, Mic, MicOff, Save, Shield } from 'lucide-react';
import { api } from '../services/api';
import { extractDspFeaturesFromPcm } from '../utils/dspEngine';
import { classifyAcousticSignal, detectAcousticAnomalies } from '../utils/mlEngine';
import {
  ChartCard,
  DataTable,
  ErrorState,
  MetricCard,
  StatusBadge,
} from '../components/ui/EnterprisePrimitives';
import type { AnalysisRecord, DspSettings, SoundCategory } from '../types/acoustic';

interface MonitorLogItem {
  id: string;
  time: string;
  rmsDbfs: number;
  peakHz: number;
  category: SoundCategory;
  confidence: number;
  anomalyScore: number;
}

interface RealtimeMonitorPageProps {
  settings: DspSettings;
  onSavedRecord: (record: AnalysisRecord) => void;
}

export const RealtimeMonitorPage: React.FC<RealtimeMonitorPageProps> = ({
  settings,
  onSavedRecord,
}) => {
  const [consentGranted, setConsentGranted] = useState(false);
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [liveStats, setLiveStats] = useState<{
    rmsDbfs: number;
    peakHz: number;
    category: SoundCategory;
    confidence: number;
    anomalyScore: number;
  }>({
    rmsDbfs: -60,
    peakHz: 0,
    category: 'Background noise',
    confidence: 0,
    anomalyScore: 0,
  });
  const [history, setHistory] = useState<MonitorLogItem[]>([]);
  const [savingWindow, setSavingWindow] = useState(false);

  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const specCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const ringBufferRef = useRef<Float32Array>(new Float32Array(44100 * 2));
  const ringWriteIdxRef = useRef(0);
  const sampleRateRef = useRef(44100);
  const lastWindowEvalRef = useRef(0);

  useEffect(() => {
    if (!isMonitoring) return;
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isMonitoring]);

  const stopMonitoring = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setIsMonitoring(false);
  };

  useEffect(() => {
    return () => stopMonitoring();
  }, []);

  const getOrderedRingBuffer = (): Float32Array => {
    const buf = ringBufferRef.current;
    const idx = ringWriteIdxRef.current;
    const out = new Float32Array(buf.length);
    out.set(buf.subarray(idx), 0);
    out.set(buf.subarray(0, idx), buf.length - idx);
    return out;
  };

  const startMonitoring = async () => {
    if (!consentGranted) {
      setError('Please confirm the microphone privacy notice before starting monitoring.');
      return;
    }
    setError(null);
    setElapsedSec(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      sampleRateRef.current = ctx.sampleRate;
      ringBufferRef.current = new Float32Array(ctx.sampleRate * 2);
      ringWriteIdxRef.current = 0;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      const processor = ctx.createScriptProcessor(2048, 1, 1);
      source.connect(processor);
      processor.connect(ctx.destination);
      processor.onaudioprocess = (ev) => {
        const input = ev.inputBuffer.getChannelData(0);
        const buf = ringBufferRef.current;
        let idx = ringWriteIdxRef.current;
        for (let i = 0; i < input.length; i++) {
          buf[idx] = input[i];
          idx = (idx + 1) % buf.length;
        }
        ringWriteIdxRef.current = idx;
      };

      const timeData = new Float32Array(analyser.fftSize);
      const freqData = new Uint8Array(analyser.frequencyBinCount);
      setIsMonitoring(true);

      const draw = () => {
        analyser.getFloatTimeDomainData(timeData);
        analyser.getByteFrequencyData(freqData);

        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) sumSq += timeData[i] * timeData[i];
        const rms = Math.sqrt(sumSq / timeData.length);
        const rmsDbfs = 20 * Math.log10(Math.max(rms, 1e-6));

        let maxBin = 0;
        let maxVal = 0;
        for (let k = 1; k < freqData.length; k++) {
          if (freqData[k] > maxVal) {
            maxVal = freqData[k];
            maxBin = k;
          }
        }
        const peakHz = (maxBin * ctx.sampleRate) / analyser.fftSize;

        const wc = waveCanvasRef.current;
        if (wc) {
          const wctx = wc.getContext('2d');
          if (wctx) {
            wctx.fillStyle = '#F8FAFC';
            wctx.fillRect(0, 0, wc.width, wc.height);
            wctx.strokeStyle = '#E2E8F0';
            wctx.beginPath();
            wctx.moveTo(0, wc.height / 2);
            wctx.lineTo(wc.width, wc.height / 2);
            wctx.stroke();

            wctx.strokeStyle = '#2563EB';
            wctx.lineWidth = 1.8;
            wctx.beginPath();
            const step = wc.width / timeData.length;
            for (let i = 0; i < timeData.length; i++) {
              const x = i * step;
              const y = wc.height / 2 + timeData[i] * (wc.height * 0.42);
              if (i === 0) wctx.moveTo(x, y);
              else wctx.lineTo(x, y);
            }
            wctx.stroke();
          }
        }

        const sc = specCanvasRef.current;
        if (sc) {
          const sctx = sc.getContext('2d');
          if (sctx) {
            sctx.fillStyle = '#F8FAFC';
            sctx.fillRect(0, 0, sc.width, sc.height);
            const bars = 64;
            const barW = sc.width / bars;
            for (let b = 0; b < bars; b++) {
              const val = freqData[b * 4] / 255;
              const bh = val * (sc.height - 10);
              sctx.fillStyle = val > 0.72 ? '#D97706' : '#0D9488';
              sctx.fillRect(b * barW + 1, sc.height - bh, Math.max(2, barW - 2), bh);
            }
          }
        }

        const now = performance.now();
        if (now - lastWindowEvalRef.current > 1200) {
          lastWindowEvalRef.current = now;
          const ordered = getOrderedRingBuffer();
          const dsp = extractDspFeaturesFromPcm(ordered, ctx.sampleRate, 1, 1024);
          const cls = classifyAcousticSignal(dsp);
          const anom = detectAcousticAnomalies(dsp, cls.predictedCategory, settings.anomalyThresholdSigma);

          setLiveStats({
            rmsDbfs: Number(rmsDbfs.toFixed(1)),
            peakHz: Number(peakHz.toFixed(0)),
            category: cls.predictedCategory,
            confidence: cls.confidence,
            anomalyScore: anom.anomalyScore,
          });

          setHistory((prev) =>
            [
              {
                id: `evt-${Date.now()}`,
                time: new Date().toLocaleTimeString(),
                rmsDbfs: Number(rmsDbfs.toFixed(1)),
                peakHz: Number(peakHz.toFixed(0)),
                category: cls.predictedCategory,
                confidence: cls.confidence,
                anomalyScore: anom.anomalyScore,
              },
              ...prev,
            ].slice(0, 20)
          );
        } else {
          setLiveStats((prev) => ({
            ...prev,
            rmsDbfs: Number(rmsDbfs.toFixed(1)),
            peakHz: Number(peakHz.toFixed(0)),
          }));
        }

        rafRef.current = requestAnimationFrame(draw);
      };

      rafRef.current = requestAnimationFrame(draw);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? `Microphone access denied or unavailable: ${err.message}`
          : 'Unable to access microphone.'
      );
      stopMonitoring();
    }
  };

  const handleSaveWindowToHistory = async () => {
    if (!isMonitoring) return;
    setSavingWindow(true);
    setError(null);
    try {
      const ordered = getOrderedRingBuffer();
      const dsp = extractDspFeaturesFromPcm(ordered, sampleRateRef.current, 1, settings.fftSize);
      const saved = await api.analyzeAndSave({
        fileName: `live_capture_${new Date().toISOString().replace(/[:.]/g, '-')}.wav`,
        fileSizeBytes: ordered.length * 2,
        mimeType: 'audio/wav',
        sourceType: 'live_capture',
        dsp,
        thresholdSigma: settings.anomalyThresholdSigma,
        notes: 'Explicitly saved 2-second live Web Audio monitoring window.',
      });
      await api.saveMonitorSnapshot({
        rmsDbfs: liveStats.rmsDbfs,
        peakHz: liveStats.peakHz,
        predictedCategory: liveStats.category,
        confidence: liveStats.confidence,
        anomalyScore: liveStats.anomalyScore,
      });
      onSavedRecord(saved);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save monitoring snapshot.');
    } finally {
      setSavingWindow(false);
    }
  };

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const meterPercent = Math.min(100, Math.max(0, ((liveStats.rmsDbfs + 60) / 60) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] font-semibold text-[#172033]">
            Live Acoustic Monitoring
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Real-time browser microphone oscilloscope, FFT frequency spectrum, and rolling 2.0s event classifier.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge
            label={isMonitoring ? `RECORDING LIVE · ${formatDuration(elapsedSec)}` : 'Microphone Idle'}
            tone={isMonitoring ? 'error' : 'neutral'}
          />

          {!isMonitoring ? (
            <button
              onClick={startMonitoring}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer"
            >
              <Mic className="h-4 w-4" />
              <span>Start Monitoring</span>
            </button>
          ) : (
            <>
              <button
                onClick={handleSaveWindowToHistory}
                disabled={savingWindow || settings.saveLiveCapturesLocallyOnly}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#172033] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-4 w-4 text-[#2563EB]" />
                <span>{savingWindow ? 'Saving...' : 'Save 2s Snapshot'}</span>
              </button>
              <button
                onClick={stopMonitoring}
                className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors cursor-pointer"
              >
                <MicOff className="h-4 w-4" />
                <span>Stop Monitoring</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Explicit Privacy & Consent Notice */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Shield className="h-5 w-5 text-[#2563EB] shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5">
            <p className="font-semibold text-[#172033]">Microphone Privacy &amp; Consent Notice</p>
            <p className="text-[#64748B]">
              Microphone audio stays in browser Web Audio memory and is never uploaded or stored unless you click &quot;Save 2s Snapshot&quot;.
            </p>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#172033] shrink-0 cursor-pointer">
          <input
            type="checkbox"
            checked={consentGranted}
            onChange={(e) => setConsentGranted(e.target.checked)}
            className="h-4 w-4 accent-[#2563EB] rounded"
          />
          <span>I consent to local mic access</span>
        </label>
      </div>

      {error && <ErrorState message={error} onDismiss={() => setError(null)} />}

      {/* Live Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-medium text-[#64748B]">Input Audio Level</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[#172033]">
            {liveStats.rmsDbfs.toFixed(1)} dBFS
          </p>
          <div className="mt-2.5 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full transition-all duration-75 ${
                meterPercent > 82 ? 'bg-[#DC2626]' : meterPercent > 55 ? 'bg-[#D97706]' : 'bg-[#0D9488]'
              }`}
              style={{ width: `${meterPercent}%` }}
            />
          </div>
        </div>

        <MetricCard
          title="Dominant Peak Frequency"
          value={`${liveStats.peakHz} Hz`}
          description="Live FFT spectral bin peak"
          icon={Activity}
          tone="blue"
        />

        <MetricCard
          title="Short-Window Category"
          value={isMonitoring ? liveStats.category : 'Idle'}
          description={`Confidence ${(liveStats.confidence * 100).toFixed(0)}%`}
          icon={Mic}
          tone="teal"
        />

        <MetricCard
          title="Window Anomaly Score"
          value={isMonitoring ? liveStats.anomalyScore.toFixed(2) : '0.00'}
          description={`Duration ${formatDuration(elapsedSec)}`}
          icon={Activity}
          tone={liveStats.anomalyScore >= 0.45 ? 'amber' : 'green'}
        />
      </div>

      {/* Live Waveform & Spectrum */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="Live Oscilloscope Waveform" subtitle="Time-domain microphone amplitude">
          <canvas
            ref={waveCanvasRef}
            width={620}
            height={170}
            className="w-full h-44 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]"
          />
        </ChartCard>

        <ChartCard title="Live FFT Frequency Spectrum" subtitle="0 – 11 kHz real-time energy bars">
          <canvas
            ref={specCanvasRef}
            width={620}
            height={170}
            className="w-full h-44 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]"
          />
        </ChartCard>
      </div>

      {/* Event Timeline Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#172033]">Detected Event Timeline</h2>
          <span className="text-xs font-mono tabular-nums text-[#64748B]">
            {history.length} rolling window(s)
          </span>
        </div>
        {history.length === 0 ? (
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-8 text-center text-xs text-[#64748B]">
            Start monitoring to observe 1.2s rolling classification and frequency peak events.
          </div>
        ) : (
          <DataTable
            headers={[
              { label: 'Timestamp' },
              { label: 'Predicted Category' },
              { label: 'Peak Frequency', align: 'right' },
              { label: 'Input Level', align: 'right' },
              { label: 'Anomaly Score', align: 'right' },
            ]}
          >
            {history.map((item) => (
              <tr key={item.id} className="hover:bg-[#F7F9FC]">
                <td className="px-4 py-2.5 font-mono tabular-nums text-[#64748B]">{item.time}</td>
                <td className="px-4 py-2.5 font-medium text-[#172033]">
                  {item.category} ({(item.confidence * 100).toFixed(0)}%)
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#2563EB]">
                  {item.peakHz} Hz
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#172033]">
                  {item.rmsDbfs} dBFS
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                  <StatusBadge
                    compact
                    label={item.anomalyScore.toFixed(2)}
                    tone={item.anomalyScore >= 0.45 ? 'warning' : 'success'}
                  />
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </div>
    </div>
  );
};
