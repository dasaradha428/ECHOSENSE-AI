import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Bot, ShieldAlert } from 'lucide-react';
import { WaveformViewer } from '../components/visualizations/WaveformViewer';
import { SpectrogramViewer } from '../components/visualizations/SpectrogramViewer';
import {
  ChartCard,
  DataTable,
  EmptyState,
  MetricCard,
  StatusBadge,
} from '../components/ui/EnterprisePrimitives';
import type { AnalysisRecord } from '../types/acoustic';
import type { WorkspacePage } from '../components/layout/Sidebar';
import { AlertTriangle, CheckCircle2, Activity } from 'lucide-react';

interface AnomalyDetectionPageProps {
  activeRecord: AnalysisRecord | null;
  historyRecords: AnalysisRecord[];
  onSelectRecord: (rec: AnalysisRecord) => void;
  onAskAssistant: () => void;
  onNavigate: (page: WorkspacePage) => void;
}

export const AnomalyDetectionPage: React.FC<AnomalyDetectionPageProps> = ({
  activeRecord,
  historyRecords,
  onSelectRecord,
  onAskAssistant,
  onNavigate,
}) => {
  const severityCounts = useMemo(() => {
    const counts = { Low: 0, Moderate: 0, Elevated: 0 };
    for (const r of historyRecords) {
      counts[r.anomaly.severity] = (counts[r.anomaly.severity] ?? 0) + 1;
    }
    return [
      { severity: 'Low', count: counts.Low },
      { severity: 'Moderate', count: counts.Moderate },
      { severity: 'Elevated', count: counts.Elevated },
    ];
  }, [historyRecords]);

  if (!activeRecord) {
    return (
      <EmptyState
        title="No recording selected for anomaly analysis"
        description="Analyze an audio file in Audio Intelligence Studio to inspect Z-score feature deviations and spectrogram saliency hotspots."
        actionLabel="Open Audio Studio"
        onAction={() => onNavigate('studio')}
      />
    );
  }

  const { anomaly, dsp } = activeRecord;
  const anomalyTone =
    anomaly.classification === 'Unusual'
      ? anomaly.severity === 'Elevated'
        ? 'error'
        : 'warning'
      : anomaly.classification === 'Unknown'
        ? 'neutral'
        : 'success';

  const anomalyRecords = historyRecords.filter((r) => r.anomaly.classification !== 'Normal');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] font-semibold text-[#172033]">
            Acoustic Anomaly Detection
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Recording: <span className="font-medium text-[#172033]">{activeRecord.fileName}</span> ·{' '}
            {anomaly.method}
          </p>
        </div>
        <button
          onClick={onAskAssistant}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
        >
          <Bot className="h-4 w-4" />
          <span>Explain Anomalies with AI</span>
        </button>
      </div>

      {/* Non-diagnostic Scope Notice */}
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 text-[#D97706] shrink-0 mt-0.5" />
        <p className="text-xs text-[#172033] leading-relaxed">
          <span className="font-semibold text-[#D97706]">Scientific Scope: </span>
          {anomaly.disclaimer}
        </p>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MetricCard
          title="Anomaly Classification"
          value={anomaly.classification}
          description={`Severity: ${anomaly.severity}`}
          icon={anomaly.classification === 'Normal' ? CheckCircle2 : AlertTriangle}
          tone={
            anomaly.classification === 'Normal'
              ? 'green'
              : anomaly.severity === 'Elevated'
                ? 'red'
                : 'amber'
          }
        />
        <MetricCard
          title="Composite Anomaly Score"
          value={anomaly.anomalyScore.toFixed(3)}
          description="0.00 (nominal) to 1.00 (high deviation)"
          icon={Activity}
          tone={anomaly.anomalyScore >= 0.45 ? 'amber' : 'teal'}
        />
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">Assessment Explanation</span>
            <StatusBadge label={anomaly.severity} tone={anomalyTone} compact />
          </div>
          <p className="mt-2 text-xs text-[#172033] leading-relaxed">{anomaly.summary}</p>
        </div>
      </div>

      {/* Waveform + Explainable Spectrogram Saliency */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Temporal Deviation Localization (Waveform)"
          subtitle="Amber segments highlight frames exceeding MAD baseline threshold"
        >
          <WaveformViewer
            envelope={dsp.waveformEnvelope}
            durationSec={dsp.durationSec}
            unusualSegments={anomaly.unusualSegments}
          />
        </ChartCard>

        <ChartCard
          title="Explainable Spectrogram Saliency Map"
          subtitle="Red/yellow overlays isolate anomalous time-frequency energy regions"
        >
          <SpectrogramViewer
            melSpectrogram={dsp.melSpectrogram}
            saliencyMatrix={activeRecord.explainability?.saliencyMatrix}
            hotspots={activeRecord.explainability?.hotspots}
            showSaliencyOverlay
            durationSec={dsp.durationSec}
            maxFreqHz={dsp.melMaxFreqHz}
          />
        </ChartCard>
      </div>

      {/* Feature Deviation + Severity Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ChartCard
          className="lg:col-span-7"
          title="Feature Comparison vs. Category Reference (Z-Score)"
          subtitle={`Deviations measured relative to ${activeRecord.classification.predictedCategory} baseline`}
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={anomaly.featureDeviations} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" stroke="#64748B" tick={{ fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="feature"
                  stroke="#172033"
                  width={135}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="zScore" name="Z-Score Deviation (σ)" fill="#D97706" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          className="lg:col-span-5"
          title="Fleet Anomaly Severity Distribution"
          subtitle="Counts across all stored acoustic analyses"
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={severityCounts}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="severity" stroke="#64748B" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748B" tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Recordings" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Historical Anomaly Records */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-[#172033]">Historical Unusual &amp; Unknown Records</h2>
        {anomalyRecords.length === 0 ? (
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-center text-xs text-[#64748B]">
            No unusual or unknown recordings flagged in history.
          </div>
        ) : (
          <DataTable
            headers={[
              { label: 'Recording' },
              { label: 'Predicted Category' },
              { label: 'Severity' },
              { label: 'Score', align: 'right' },
              { label: 'Inspect', align: 'right' },
            ]}
          >
            {anomalyRecords.map((rec) => (
              <tr key={rec.id} className="hover:bg-[#F7F9FC]">
                <td className="px-4 py-3 font-medium text-[#172033]">{rec.fileName}</td>
                <td className="px-4 py-3 text-[#64748B]">{rec.classification.predictedCategory}</td>
                <td className="px-4 py-3">
                  <StatusBadge
                    compact
                    label={`${rec.anomaly.classification} · ${rec.anomaly.severity}`}
                    tone={rec.anomaly.severity === 'Elevated' ? 'error' : 'warning'}
                  />
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-[#172033]">
                  {rec.anomaly.anomalyScore.toFixed(3)}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => onSelectRecord(rec)}
                    className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Inspect
                  </button>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </div>
    </div>
  );
};
