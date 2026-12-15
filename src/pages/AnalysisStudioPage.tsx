import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Bot,
  Eye,
  FileAudio,
  FileDown,
  Info,
  Pause,
  Play,
  Sliders,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { api } from '../services/api';
import { decodeAndAnalyzeAudioFile, DSP_FEATURE_GLOSSARY } from '../utils/dspEngine';
import { SAMPLE_AUDIO_PRESETS, synthesizeSampleWavBlob } from '../utils/sampleAudio';
import {
  processNoiseReductionAndSeparation,
  type NoiseReductionResult,
  type SeparationStem,
} from '../utils/noiseReduction';
import { exportAnalysisReportPdf } from '../utils/pdfReport';
import { AudioUpload } from '../components/AudioUpload';
import { WaveformViewer } from '../components/visualizations/WaveformViewer';
import { SpectrogramViewer } from '../components/visualizations/SpectrogramViewer';
import {
  ChartCard,
  EmptyState,
  ErrorState,
  StatusBadge,
} from '../components/ui/EnterprisePrimitives';
import type { AnalysisRecord, DigitalTwinEquipment, DspSettings } from '../types/acoustic';
import type { WorkspacePage } from '../components/layout/Sidebar';

interface AnalysisStudioPageProps {
  activeRecord: AnalysisRecord | null;
  twins: DigitalTwinEquipment[];
  settings: DspSettings;
  onAnalysisComplete: (record: AnalysisRecord) => void;
  onAskAssistant: () => void;
  onNavigate: (page: WorkspacePage) => void;
}

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXT = ['.wav', '.mp3', '.flac'];

export const AnalysisStudioPage: React.FC<AnalysisStudioPageProps> = ({
  activeRecord,
  twins,
  settings,
  onAnalysisComplete,
  onAskAssistant,
  onNavigate,
}) => {
  const [processingStage, setProcessingStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string>('');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [showSaliency, setShowSaliency] = useState(true);

  // Noise reduction & source separation state
  const [rawMonoSamples, setRawMonoSamples] = useState<Float32Array | null>(null);
  const [rawSampleRate, setRawSampleRate] = useState<number>(22050);
  const [reductionStrength, setReductionStrength] = useState<number>(0.55);
  const [selectedStem, setSelectedStem] = useState<SeparationStem>('denoised');
  const [noiseResult, setNoiseResult] = useState<NoiseReductionResult | null>(null);
  const [denoisedUrl, setDenoisedUrl] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (denoisedUrl) URL.revokeObjectURL(denoisedUrl);
    };
  }, [audioUrl, denoisedUrl]);

  const attachPlaybackBlob = (blob: Blob) => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(URL.createObjectURL(blob));
    setIsPlaying(false);
    setCurrentTimeSec(0);
    setNoiseResult(null);
    if (denoisedUrl) {
      URL.revokeObjectURL(denoisedUrl);
      setDenoisedUrl(null);
    }
  };

  const processAudioBlob = async (
    blob: Blob,
    fileName: string,
    mimeType: string,
    sourceType: 'user_upload' | 'sample_reference'
  ) => {
    setError(null);
    setProcessingStage('Validating & uploading audio to server...');
    try {
      if (blob.size > MAX_FILE_SIZE_BYTES) {
        throw new Error('Audio file exceeds the 25 MB maximum upload limit.');
      }

      attachPlaybackBlob(blob);
      await api.uploadAudioFile(blob, fileName);

      setProcessingStage('Extracting FFT, Mel spectrogram, MFCCs, and saliency...');
      const { dsp, monoSamples, sampleRate } = await decodeAndAnalyzeAudioFile(blob, settings.fftSize);
      setRawMonoSamples(monoSamples);
      setRawSampleRate(sampleRate);

      setProcessingStage('Classifying sound, detecting events & anomalies...');
      const savedRecord = await api.analyzeAndSave({
        fileName,
        fileSizeBytes: blob.size,
        mimeType,
        sourceType,
        dsp,
        thresholdSigma: settings.anomalyThresholdSigma,
        equipmentId: selectedEquipmentId || undefined,
      });

      onAnalysisComplete(savedRecord);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to process audio file.');
    } finally {
      setProcessingStage(null);
    }
  };

  const handleFileSelection = async (file: File) => {
    const ext = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`;
    if (!ALLOWED_EXT.includes(ext)) {
      setError('Unsupported file format. Please upload a WAV, MP3, or FLAC audio recording.');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError('File size exceeds 25 MB limit.');
      return;
    }
    await processAudioBlob(file, file.name, file.type || 'audio/wav', 'user_upload');
  };

  const handleLoadPreset = async (presetId: string) => {
    const preset = SAMPLE_AUDIO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const wavBlob = synthesizeSampleWavBlob(preset);
    await processAudioBlob(wavBlob, preset.fileName, 'audio/wav', 'sample_reference');
  };

  const handleRunNoiseReduction = () => {
    if (!rawMonoSamples) return;
    const res = processNoiseReductionAndSeparation(
      rawMonoSamples,
      rawSampleRate,
      reductionStrength,
      selectedStem
    );
    if (denoisedUrl) URL.revokeObjectURL(denoisedUrl);
    setDenoisedUrl(URL.createObjectURL(res.wavBlob));
    setNoiseResult(res);
  };

  const handleAnalyzeCleanedAudio = async () => {
    if (!noiseResult || !activeRecord) return;
    const cleanName = `${activeRecord.fileName.replace(/\.[^/.]+$/, '')}_${selectedStem}.wav`;
    await processAudioBlob(noiseResult.wavBlob, cleanName, 'audio/wav', 'user_upload');
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const handleSeek = (timeSec: number) => {
    const el = audioRef.current;
    if (el) el.currentTime = timeSec;
    setCurrentTimeSec(timeSec);
  };

  const mfccChartData =
    activeRecord?.dsp.mfccMean.map((value, idx) => ({
      coeff: `C${idx + 1}`,
      value,
    })) ?? [];

  const eventColor = (type: string) => {
    switch (type) {
      case 'Transient Impulse':
        return 'bg-[#DC2626]';
      case 'Tonal Surge':
        return 'bg-[#D97706]';
      case 'Broadband Turbulence':
        return 'bg-[#2563EB]';
      case 'Low Energy / Quiet':
        return 'bg-slate-300';
      default:
        return 'bg-[#0D9488]';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] font-semibold text-[#172033]">
            Audio Intelligence Studio
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Upload audio, isolate frequency components, inspect explainable spectrogram saliency, and review sound events.
          </p>
        </div>

        {activeRecord && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={onAskAssistant}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#172033] hover:bg-slate-50 cursor-pointer"
            >
              <Bot className="h-4 w-4 text-[#2563EB]" />
              <span>Ask Your Audio</span>
            </button>
            <button
              onClick={() => exportAnalysisReportPdf(activeRecord)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
            >
              <FileDown className="h-4 w-4" />
              <span>Export PDF Report</span>
            </button>
          </div>
        )}
      </div>

      {/* Upload + Sample Library */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          <AudioUpload processingLabel={processingStage} onFileSelected={handleFileSelection} />
          <div className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-medium text-[#64748B]">
              Optional: Bind new upload directly to Digital Twin Asset
            </span>
            <select
              value={selectedEquipmentId}
              onChange={(e) => setSelectedEquipmentId(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-1.5 text-xs text-[#172033] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">None (Standalone Analysis)</option>
              {twins.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.assetCode} — {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#172033]">
              Sample Reference Library (Synthesized WAV)
            </h2>
            <Sparkles className="h-4 w-4 text-[#0D9488]" />
          </div>
          <p className="text-xs text-[#64748B]">
            Synthesize real PCM audio buffers in memory to test all DSP, Explainable AI, and separation tools:
          </p>
          <div className="space-y-2">
            {SAMPLE_AUDIO_PRESETS.map((preset) => (
              <button
                key={preset.id}
                disabled={Boolean(processingStage)}
                onClick={() => handleLoadPreset(preset.id)}
                className="w-full text-left rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2.5 hover:border-[#2563EB] hover:bg-blue-50/40 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#172033]">{preset.title}</span>
                  <span className="font-mono text-[11px] tabular-nums text-[#2563EB]">
                    {preset.durationSec.toFixed(1)}s
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#64748B]">{preset.description}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <ErrorState message={error} onDismiss={() => setError(null)} />}

      {activeRecord ? (
        <div className="space-y-6">
          {/* Audio Metadata + AI Analysis Results Header */}
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 border border-blue-100 text-[#2563EB]">
                  <FileAudio className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[#172033]">{activeRecord.fileName}</h2>
                  <p className="text-xs font-mono tabular-nums text-[#64748B]">
                    {activeRecord.dsp.durationSec.toFixed(2)}s · {activeRecord.dsp.sampleRate} Hz ·{' '}
                    {activeRecord.dsp.channels} ch · {(activeRecord.fileSizeBytes / 1024).toFixed(1)} KB ·{' '}
                    {activeRecord.sourceType === 'sample_reference'
                      ? 'Sample Reference'
                      : activeRecord.sourceType === 'live_capture'
                        ? 'Live Capture'
                        : 'User Upload'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <StatusBadge
                  label={`${activeRecord.classification.predictedCategory} (${(
                    activeRecord.classification.confidence * 100
                  ).toFixed(1)}%)`}
                  tone="info"
                />
                <StatusBadge
                  label={`${activeRecord.anomaly.classification} · Score ${activeRecord.anomaly.anomalyScore.toFixed(
                    2
                  )} (${activeRecord.anomaly.severity})`}
                  tone={
                    activeRecord.anomaly.classification === 'Unusual'
                      ? 'warning'
                      : activeRecord.anomaly.classification === 'Unknown'
                        ? 'neutral'
                        : 'success'
                  }
                />
                <StatusBadge
                  label={`Health ${activeRecord.healthScore ?? 85}/100`}
                  tone={(activeRecord.healthScore ?? 85) >= 75 ? 'success' : 'warning'}
                />
              </div>
            </div>

            {audioUrl ? (
              <div className="flex items-center gap-4 border-t border-[#E2E8F0] pt-4">
                <audio
                  ref={audioRef}
                  src={audioUrl}
                  onTimeUpdate={(e) => setCurrentTimeSec(e.currentTarget.currentTime)}
                  onEnded={() => setIsPlaying(false)}
                />
                <button
                  onClick={togglePlay}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#14233D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E3358] transition-colors cursor-pointer"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  <span>{isPlaying ? 'Pause' : 'Play Audio'}</span>
                </button>
                <input
                  type="range"
                  min={0}
                  max={activeRecord.dsp.durationSec}
                  step={0.01}
                  value={currentTimeSec}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  className="flex-1 accent-[#2563EB] cursor-pointer"
                />
                <span className="font-mono tabular-nums text-xs text-[#64748B] w-24 text-right">
                  {currentTimeSec.toFixed(2)}s / {activeRecord.dsp.durationSec.toFixed(2)}s
                </span>
              </div>
            ) : (
              <p className="text-xs text-[#64748B] border-t border-[#E2E8F0] pt-3">
                Audio playback stream is attached when uploading or loading a sample preset; historical records preserve full spectral, saliency, and DSP measurements.
              </p>
            )}
          </div>

          {/* Primary Visualization Focus: Waveform + Explainable Spectrogram */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <ChartCard
              title="Time-Domain Waveform Envelope"
              subtitle={`Peak ${activeRecord.dsp.rmsPeak.toFixed(3)} · Crest Factor ${activeRecord.dsp.crestFactor.toFixed(2)}`}
            >
              <WaveformViewer
                envelope={activeRecord.dsp.waveformEnvelope}
                durationSec={activeRecord.dsp.durationSec}
                currentTimeSec={currentTimeSec}
                unusualSegments={activeRecord.anomaly.unusualSegments}
                onSeek={audioUrl ? handleSeek : undefined}
              />
            </ChartCard>

            <ChartCard
              title="Explainable Mel-Frequency Spectrogram"
              subtitle="Hover canvas to inspect time, frequency (Hz), energy %, and AI saliency"
              action={
                <button
                  onClick={() => setShowSaliency((s) => !s)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    showSaliency
                      ? 'border-[#DC2626]/30 bg-red-50 text-[#DC2626]'
                      : 'border-[#E2E8F0] bg-[#F7F9FC] text-[#64748B]'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{showSaliency ? 'Saliency Overlay: On' : 'Saliency Overlay: Off'}</span>
                </button>
              }
            >
              <SpectrogramViewer
                melSpectrogram={activeRecord.dsp.melSpectrogram}
                saliencyMatrix={activeRecord.explainability?.saliencyMatrix}
                hotspots={activeRecord.explainability?.hotspots}
                showSaliencyOverlay={showSaliency}
                durationSec={activeRecord.dsp.durationSec}
                maxFreqHz={activeRecord.dsp.melMaxFreqHz}
              />
            </ChartCard>
          </div>

          {/* Sound Event Detection Timeline */}
          {activeRecord.events && activeRecord.events.length > 0 && (
            <ChartCard
              title="Sound Event Detection Timeline"
              subtitle="Segmented temporal acoustic events across recording duration (click an event to jump playhead)"
            >
              <div className="space-y-4">
                <div className="flex h-9 w-full overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F7F9FC]">
                  {activeRecord.events.map((ev) => {
                    const widthPct = Math.max(
                      3,
                      ((ev.endSec - ev.startSec) / Math.max(0.01, activeRecord.dsp.durationSec)) *
                        100
                    );
                    return (
                      <button
                        key={ev.id}
                        onClick={() => handleSeek(ev.startSec)}
                        style={{ width: `${widthPct}%` }}
                        title={`${ev.eventType} (${ev.startSec}s–${ev.endSec}s · ~${ev.dominantHz} Hz)`}
                        className={`${eventColor(
                          ev.eventType
                        )} h-full border-r border-white/40 hover:opacity-85 transition-opacity cursor-pointer`}
                      />
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-4 text-xs text-[#64748B]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#0D9488]" /> Steady Baseline
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#DC2626]" /> Transient Impulse
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#D97706]" /> Tonal Surge
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#2563EB]" /> Broadband Turbulence
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {activeRecord.events.slice(0, 6).map((ev) => (
                    <div
                      key={ev.id}
                      onClick={() => handleSeek(ev.startSec)}
                      className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3 text-xs hover:border-[#2563EB] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#172033]">{ev.eventType}</span>
                        <span className="font-mono tabular-nums text-[#64748B]">
                          {ev.startSec.toFixed(2)}s–{ev.endSec.toFixed(2)}s
                        </span>
                      </div>
                      <p className="mt-1 text-[#64748B]">{ev.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </ChartCard>
          )}

          {/* Explainable AI & Maintenance Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <ChartCard
              className="lg:col-span-6"
              title="Explainable AI Attribution & Spectrogram Hotspots"
              subtitle={activeRecord.explainability?.narrativeSummary}
            >
              <div className="space-y-4">
                <div className="space-y-2.5">
                  {activeRecord.explainability?.featureAttributions.map((attr) => (
                    <div key={attr.feature} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#172033]">{attr.feature}</span>
                        <span className="font-mono tabular-nums text-[#64748B]">
                          {attr.contributionPct.toFixed(1)}% weight
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full ${
                            attr.direction === 'increases_anomaly' ? 'bg-[#D97706]' : 'bg-[#0D9488]'
                          }`}
                          style={{ width: `${Math.min(100, attr.contributionPct)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#64748B]">{attr.detail}</p>
                    </div>
                  ))}
                </div>

                {activeRecord.explainability && activeRecord.explainability.hotspots.length > 0 && (
                  <div className="border-t border-[#E2E8F0] pt-3 space-y-2">
                    <p className="text-xs font-semibold text-[#172033]">
                      Detected Spectrogram Anomaly Hotspots
                    </p>
                    {activeRecord.explainability.hotspots.map((hs) => (
                      <div
                        key={hs.id}
                        className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-[#172033]"
                      >
                        <span className="font-mono font-semibold text-[#D97706]">
                          {hs.startSec.toFixed(2)}s–{hs.endSec.toFixed(2)}s · {hs.freqMinHz}–{hs.freqMaxHz} Hz
                        </span>
                        <p className="mt-0.5 text-[#64748B]">{hs.attribution}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </ChartCard>

            <ChartCard
              className="lg:col-span-6"
              title="Intelligent Inspection Recommendations"
              subtitle="Actionable acoustic next steps (not a substitute for physical equipment diagnosis)"
              action={<Wrench className="h-4 w-4 text-[#2563EB]" />}
            >
              <div className="space-y-3">
                {activeRecord.recommendations?.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#172033]">{rec.title}</span>
                      <StatusBadge
                        compact
                        label={rec.priority}
                        tone={
                          rec.priority === 'Inspect'
                            ? 'error'
                            : rec.priority === 'Monitor'
                              ? 'warning'
                              : 'info'
                        }
                      />
                    </div>
                    <p className="text-xs text-[#64748B]">{rec.rationale}</p>
                    <p className="text-xs font-medium text-[#172033]">{rec.suggestedAction}</p>
                    <p className="text-[11px] text-[#64748B] pt-1 border-t border-[#E2E8F0]">
                      {rec.nonDiagnosticNote}
                    </p>
                  </div>
                ))}
              </div>
            </ChartCard>
          </div>

          {/* Background Noise Reduction & Source Separation */}
          <ChartCard
            title="Background Noise Reduction & Sound Separation"
            subtitle="Apply real FFT spectral subtraction and frequency-band isolation on the active audio buffer"
            action={<Sliders className="h-4 w-4 text-[#0D9488]" />}
          >
            {rawMonoSamples ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                  <div>
                    <label className="block text-xs font-medium text-[#172033] mb-1.5">
                      Noise Gate Strength ({Math.round(reductionStrength * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.1}
                      max={1.0}
                      step={0.05}
                      value={reductionStrength}
                      onChange={(e) => setReductionStrength(Number(e.target.value))}
                      className="w-full accent-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#172033] mb-1.5">
                      Target Sound Separation Stem
                    </label>
                    <select
                      value={selectedStem}
                      onChange={(e) => setSelectedStem(e.target.value as SeparationStem)}
                      className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033]"
                    >
                      <option value="denoised">Full-Band Denoised Signal</option>
                      <option value="low_harmonic">Low Harmonic Component (&lt; 400 Hz)</option>
                      <option value="mid_mechanical">Mid Mechanical Band (400–2500 Hz)</option>
                      <option value="high_friction">High Friction / Hiss (&gt; 2500 Hz)</option>
                    </select>
                  </div>
                  <button
                    onClick={handleRunNoiseReduction}
                    className="rounded-lg bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] transition-colors cursor-pointer"
                  >
                    Process Noise Reduction / Isolate
                  </button>
                </div>

                {noiseResult && denoisedUrl && (
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[#172033]">
                        Processed Stem Ready ({noiseResult.stem})
                      </p>
                      <p className="text-xs font-mono tabular-nums text-[#64748B]">
                        Original: {noiseResult.originalRmsDbfs} dBFS → Processed:{' '}
                        {noiseResult.processedRmsDbfs} dBFS · Attenuation:{' '}
                        {noiseResult.estimatedNoiseReductionDb.toFixed(1)} dB
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <audio controls src={denoisedUrl} className="h-9" />
                      <button
                        onClick={handleAnalyzeCleanedAudio}
                        className="rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                      >
                        Analyze Cleaned Signal
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#64748B]">
                Upload a file or load a sample preset in this session to enable live PCM spectral subtraction and stem playback.
              </p>
            )}
          </ChartCard>

          {/* 6 Core DSP Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-[11px] font-medium text-[#64748B]">RMS Energy</p>
              <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#172033]">
                {activeRecord.dsp.rmsDbfs.toFixed(1)} dBFS
              </p>
              <p className="text-[11px] font-mono text-[#64748B]">
                {activeRecord.dsp.rmsMean.toFixed(4)} lin
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-[11px] font-medium text-[#64748B]">Zero Crossing Rate</p>
              <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#172033]">
                {activeRecord.dsp.zcrMean.toFixed(4)}
              </p>
              <p className="text-[11px] text-[#64748B]">per sample</p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-[11px] font-medium text-[#64748B]">Spectral Centroid</p>
              <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#2563EB]">
                {activeRecord.dsp.spectralCentroidHz.toFixed(0)} Hz
              </p>
              <p className="text-[11px] text-[#64748B]">spectral center</p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-[11px] font-medium text-[#64748B]">Spectral Bandwidth</p>
              <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#172033]">
                {activeRecord.dsp.spectralBandwidthHz.toFixed(0)} Hz
              </p>
              <p className="text-[11px] text-[#64748B]">frequency spread</p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-[11px] font-medium text-[#64748B]">Spectral Rolloff (85%)</p>
              <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#0D9488]">
                {activeRecord.dsp.spectralRolloffHz.toFixed(0)} Hz
              </p>
              <p className="text-[11px] text-[#64748B]">energy cutoff</p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
              <p className="text-[11px] font-medium text-[#64748B]">Spectral Flatness</p>
              <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#172033]">
                {activeRecord.dsp.spectralFlatness.toFixed(3)}
              </p>
              <p className="text-[11px] text-[#64748B]">0=tonal · 1=noise</p>
            </div>
          </div>

          {/* DSP Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ChartCard
              title="Frequency Band Energy Distribution"
              subtitle="Proportional acoustic energy across 7 sub-bands"
            >
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeRecord.dsp.frequencyBands}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="band" stroke="#64748B" tick={{ fontSize: 11 }} />
                    <YAxis
                      stroke="#64748B"
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) => `${(Number(v) * 100).toFixed(0)}%`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown) => `${(Number(val) * 100).toFixed(1)}%`}
                    />
                    <Bar dataKey="energyRatio" name="Band Energy" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="MFCC Mean Profile (Coefficients 1–13)"
              subtitle="Cepstral spectral envelope summary used for similarity & classification"
            >
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={mfccChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="coeff" stroke="#64748B" tick={{ fontSize: 11 }} />
                    <YAxis stroke="#64748B" tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="value" name="MFCC Mean" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          {/* Temporal Trajectory */}
          <ChartCard
            title="Frame-by-Frame Spectral Centroid & RMS Trajectory"
            subtitle="Tracks brightness shifts (Hz) and amplitude evolution across time"
          >
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={activeRecord.dsp.frames}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="timeSec"
                    stroke="#64748B"
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v) => `${Number(v).toFixed(1)}s`}
                  />
                  <YAxis yAxisId="left" stroke="#2563EB" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="right" orientation="right" stroke="#0D9488" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="spectralCentroidHz"
                    name="Spectral Centroid (Hz)"
                    stroke="#2563EB"
                    dot={false}
                    strokeWidth={2}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="rms"
                    name="Frame RMS"
                    stroke="#0D9488"
                    dot={false}
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          {/* DSP Glossary */}
          <ChartCard
            title="Signal Processing Feature Guide"
            subtitle="Plain-language definitions of each computed acoustic measurement"
            action={<Info className="h-4 w-4 text-[#2563EB]" />}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {DSP_FEATURE_GLOSSARY.map((item) => (
                <div key={item.name} className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#172033]">{item.name}</span>
                    <span className="text-[11px] font-mono text-[#0D9488]">{item.unit}</span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#172033] leading-relaxed">
                    {item.plainExplanation}
                  </p>
                  <p className="mt-1 text-[11px] text-[#64748B] leading-relaxed">
                    {item.diagnosticCue}
                  </p>
                </div>
              ))}
            </div>
          </ChartCard>
        </div>
      ) : (
        <EmptyState
          title="No recording active in Studio"
          description="Upload a WAV, MP3, or FLAC recording or select a synthesized sample preset to visualize waveforms, explainable spectrograms, and sound events."
          actionLabel="View Classification"
          onAction={() => onNavigate('classification')}
        />
      )}
    </div>
  );
};
