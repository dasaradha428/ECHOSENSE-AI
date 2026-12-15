import React, { useState } from 'react';
import { Eye, FileDown, History, Loader2, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { exportAnalysisReportPdf } from '../utils/pdfReport';
import { WaveformViewer } from '../components/visualizations/WaveformViewer';
import { SpectrogramViewer } from '../components/visualizations/SpectrogramViewer';
import {
  ChartCard,
  EmptyState,
  ErrorState,
  StatusBadge,
} from '../components/ui/EnterprisePrimitives';
import { HistoryPage } from './HistoryPage';
import type { AnalysisRecord } from '../types/acoustic';
import type { WorkspacePage } from '../components/layout/Sidebar';

interface ReportsPageProps {
  records: AnalysisRecord[];
  activeRecord: AnalysisRecord | null;
  onSelectRecord: (rec: AnalysisRecord) => void;
  onDeleteRecord: (id: string) => Promise<void>;
  onNavigate: (page: WorkspacePage) => void;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  records,
  activeRecord,
  onSelectRecord,
  onDeleteRecord,
  onNavigate,
}) => {
  const [subView, setSubView] = useState<'report' | 'history'>('report');
  const selected = activeRecord ?? records[0] ?? null;
  const [aiReportNarrative, setAiReportNarrative] = useState<string | null>(null);
  const [showSaliency, setShowSaliency] = useState(true);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerateAiSummary = async () => {
    if (!selected) return;
    setGeneratingAi(true);
    setError(null);
    try {
      const res = await api.askEchoAssistant({
        message:
          'Generate a concise, structured 3-paragraph technical acoustic report summary grounded strictly in these DSP metrics, classification confidence, Explainable AI hotspots, and anomaly findings. State clearly that anomalies indicate statistical deviations rather than confirmed physical hardware faults.',
        analysisContext: {
          fileName: selected.fileName,
          durationSec: selected.dsp.durationSec,
          sampleRate: selected.dsp.sampleRate,
          rmsDbfs: selected.dsp.rmsDbfs,
          spectralCentroidHz: selected.dsp.spectralCentroidHz,
          spectralBandwidthHz: selected.dsp.spectralBandwidthHz,
          spectralRolloffHz: selected.dsp.spectralRolloffHz,
          zcrMean: selected.dsp.zcrMean,
          healthScore: selected.healthScore,
          classification: selected.classification,
          anomaly: selected.anomaly,
          explainability: selected.explainability,
        },
      });
      setAiReportNarrative(res.reply);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to generate AI narrative.');
    } finally {
      setGeneratingAi(false);
    }
  };

  if (subView === 'history') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1">
            <button
              onClick={() => setSubView('report')}
              className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#172033] cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Inspection Report &amp; PDF</span>
            </button>
            <button
              onClick={() => setSubView('history')}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <History className="h-3.5 w-3.5" />
              <span>Analysis History ({records.length})</span>
            </button>
          </div>
        </div>

        <HistoryPage
          records={records}
          onInspect={(rec) => onSelectRecord(rec)}
          onDelete={onDeleteRecord}
          onNavigate={onNavigate}
        />
      </div>
    );
  }

  if (!selected) {
    return (
      <EmptyState
        title="No analysis records available"
        description="Analyze an audio file or load a reference acoustic signal to generate an inspection report."
        actionLabel="Open Audio Studio"
        onAction={() => onNavigate('studio')}
      />
    );
  }

  const recordWithNarrative: AnalysisRecord = aiReportNarrative
    ? { ...selected, aiSummary: aiReportNarrative }
    : selected;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">Reports Center</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Generate structured acoustic inspection reports, draft AI narratives, export PDFs, or browse analysis history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1">
            <button
              onClick={() => setSubView('report')}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Report Preview</span>
            </button>
            <button
              onClick={() => setSubView('history')}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#172033] cursor-pointer"
            >
              <History className="h-3.5 w-3.5" />
              <span>History ({records.length})</span>
            </button>
          </div>

          <select
            value={selected.id}
            onChange={(e) => {
              const found = records.find((r) => r.id === e.target.value);
              if (found) {
                setAiReportNarrative(null);
                onSelectRecord(found);
              }
            }}
            aria-label="Select recording for report"
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#172033] focus:border-[#2563EB] focus:outline-none"
          >
            {records.map((r) => (
              <option key={r.id} value={r.id}>
                {r.fileName} ({new Date(r.createdAt).toLocaleDateString()})
              </option>
            ))}
          </select>

          <button
            onClick={handleGenerateAiSummary}
            disabled={generatingAi}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#172033] hover:bg-[#F7F9FC] disabled:opacity-50 cursor-pointer"
          >
            {generatingAi ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
            ) : (
              <Sparkles className="h-4 w-4 text-[#0D9488]" />
            )}
            <span>Draft AI Summary</span>
          </button>

          <button
            onClick={() => exportAnalysisReportPdf(recordWithNarrative)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
          >
            <FileDown className="h-4 w-4" />
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} onDismiss={() => setError(null)} />}

      {/* Printable Enterprise Inspection Report Sheet */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 sm:p-8 space-y-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E2E8F0] pb-5">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#2563EB] font-semibold">
              ECHOSENSE AI · Acoustic Inspection Report
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#172033]">
              {selected.fileName}
            </h2>
            <p className="mt-1 text-xs font-mono tabular-nums text-[#64748B]">
              ID: {selected.id} · Source: {selected.sourceType} · Analyzed:{' '}
              {new Date(selected.createdAt).toLocaleString()}
            </p>
          </div>
          <div className="flex flex-col sm:items-end gap-1.5">
            <StatusBadge
              label={`${selected.anomaly.classification} (${selected.anomaly.anomalyScore.toFixed(2)})`}
              tone={
                selected.anomaly.classification === 'Unusual'
                  ? selected.anomaly.severity === 'Elevated'
                    ? 'error'
                    : 'warning'
                  : selected.anomaly.classification === 'Unknown'
                    ? 'neutral'
                    : 'success'
              }
            />
            {selected.healthScore !== undefined && (
              <span className="text-xs font-mono tabular-nums text-[#0D9488] font-semibold">
                Non-Diagnostic Health Index: {selected.healthScore} / 100
              </span>
            )}
          </div>
        </div>

        {/* File & Signal Specs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3">
            <p className="text-[#64748B]">Duration</p>
            <p className="mt-0.5 font-mono tabular-nums font-semibold text-[#172033]">
              {selected.dsp.durationSec.toFixed(2)} sec
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3">
            <p className="text-[#64748B]">Sample Rate / Channels</p>
            <p className="mt-0.5 font-mono tabular-nums font-semibold text-[#172033]">
              {selected.dsp.sampleRate} Hz · {selected.dsp.channels} ch
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3">
            <p className="text-[#64748B]">RMS Level / Crest</p>
            <p className="mt-0.5 font-mono tabular-nums font-semibold text-[#172033]">
              {selected.dsp.rmsDbfs.toFixed(1)} dBFS · {selected.dsp.crestFactor.toFixed(2)}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3">
            <p className="text-[#64748B]">Predicted Class</p>
            <p className="mt-0.5 font-semibold text-[#2563EB]">
              {selected.classification.predictedCategory} (
              {(selected.classification.confidence * 100).toFixed(1)}%)
            </p>
          </div>
        </div>

        {/* DSP Table & Alternatives */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-[#E2E8F0] pt-5">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-3">
              Extracted Signal Measurements
            </h3>
            <dl className="space-y-2 text-xs font-mono tabular-nums">
              <div className="flex justify-between py-1 border-b border-[#F1F5F9]">
                <dt className="text-[#64748B] font-sans">Spectral Centroid</dt>
                <dd className="text-[#172033] font-medium">
                  {selected.dsp.spectralCentroidHz.toFixed(1)} Hz
                </dd>
              </div>
              <div className="flex justify-between py-1 border-b border-[#F1F5F9]">
                <dt className="text-[#64748B] font-sans">Spectral Bandwidth</dt>
                <dd className="text-[#172033] font-medium">
                  {selected.dsp.spectralBandwidthHz.toFixed(1)} Hz
                </dd>
              </div>
              <div className="flex justify-between py-1 border-b border-[#F1F5F9]">
                <dt className="text-[#64748B] font-sans">Spectral Rolloff (85%)</dt>
                <dd className="text-[#172033] font-medium">
                  {selected.dsp.spectralRolloffHz.toFixed(1)} Hz
                </dd>
              </div>
              <div className="flex justify-between py-1 border-b border-[#F1F5F9]">
                <dt className="text-[#64748B] font-sans">Zero Crossing Rate</dt>
                <dd className="text-[#172033] font-medium">{selected.dsp.zcrMean.toFixed(4)}</dd>
              </div>
              <div className="flex justify-between py-1">
                <dt className="text-[#64748B] font-sans">Spectral Flatness</dt>
                <dd className="text-[#172033] font-medium">
                  {selected.dsp.spectralFlatness.toFixed(4)}
                </dd>
              </div>
            </dl>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-3">
              Alternative Candidates &amp; Deviations
            </h3>
            <ul className="space-y-2 text-xs text-[#172033]">
              {selected.classification.alternatives.map((alt) => (
                <li
                  key={alt.category}
                  className="flex justify-between py-1 border-b border-[#F1F5F9]"
                >
                  <span>{alt.category}</span>
                  <span className="font-mono tabular-nums text-[#64748B]">
                    {(alt.probability * 100).toFixed(1)}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Visual Snapshots */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 border-t border-[#E2E8F0] pt-5">
          <ChartCard title="Waveform Envelope" subtitle="Red highlights indicate unusual segments">
            <WaveformViewer
              envelope={selected.dsp.waveformEnvelope}
              durationSec={selected.dsp.durationSec}
              unusualSegments={selected.anomaly.unusualSegments}
              height={130}
            />
          </ChartCard>

          <ChartCard
            title="Mel Spectrogram Snapshot"
            subtitle="Interactive time-frequency energy distribution"
            action={
              selected.explainability ? (
                <button
                  onClick={() => setShowSaliency((s) => !s)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    showSaliency
                      ? 'border-blue-200 bg-blue-50 text-[#2563EB]'
                      : 'border-[#E2E8F0] bg-white text-[#64748B]'
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  <span>{showSaliency ? 'XAI On' : 'XAI Off'}</span>
                </button>
              ) : undefined
            }
          >
            <SpectrogramViewer
              melSpectrogram={selected.dsp.melSpectrogram}
              saliencyMatrix={selected.explainability?.saliencyMatrix}
              hotspots={selected.explainability?.hotspots}
              showSaliencyOverlay={showSaliency}
              durationSec={selected.dsp.durationSec}
              maxFreqHz={selected.dsp.melMaxFreqHz}
              height={130}
            />
          </ChartCard>
        </div>

        {/* Summary & Limitations */}
        <div className="border-t border-[#E2E8F0] pt-5 space-y-3 text-xs">
          <h3 className="font-semibold uppercase tracking-wider text-[#64748B]">
            Final Summary &amp; Model Limitations
          </h3>
          <p className="text-[#172033] leading-relaxed">{selected.anomaly.summary}</p>
          {aiReportNarrative && (
            <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-4 text-[#172033] whitespace-pre-wrap leading-relaxed">
              {aiReportNarrative}
            </div>
          )}
          <p className="text-[#64748B] leading-relaxed">
            {selected.classification.modelName}: {selected.classification.modelDisclaimer}{' '}
            {selected.anomaly.disclaimer}
          </p>
        </div>
      </div>
    </div>
  );
};
