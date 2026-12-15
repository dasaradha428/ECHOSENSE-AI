import React from 'react';
import {
  AreaChart,
  Area,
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
  AlertTriangle,
  ArrowUpRight,
  AudioWaveform,
  CheckCircle2,
  Cpu,
  Layers,
  Server,
  Upload,
} from 'lucide-react';
import {
  ChartCard,
  DataTable,
  LoadingState,
  MetricCard,
  StatusBadge,
} from '../components/ui/EnterprisePrimitives';
import type { AnalysisRecord, DashboardStatistics, DigitalTwinEquipment } from '../types/acoustic';
import type { WorkspacePage } from '../components/layout/Sidebar';

interface DashboardPageProps {
  stats: DashboardStatistics | null;
  twins: DigitalTwinEquipment[];
  loading: boolean;
  modelsStatus: {
    activeEngine: {
      name: string;
      version: string;
      mode: string;
      status: string;
      userLabeledSamples: number;
    };
    integrations: {
      expressApi: { connected: boolean; label: string };
      geminiAssistant: { connected: boolean; label: string };
      pythonFastApiService: { connected: boolean; label: string; note: string };
    };
  } | null;
  onSelectRecord: (record: AnalysisRecord) => void;
  onNavigate: (page: WorkspacePage) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  stats,
  twins,
  loading,
  modelsStatus,
  onSelectRecord,
  onNavigate,
}) => {
  if (loading && !stats) {
    return <LoadingState label="Loading Command Center acoustic telemetry..." />;
  }

  if (!stats) {
    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
        Unable to load dashboard telemetry.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Command Center Hero Header */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] sm:text-[30px] font-semibold tracking-tight text-[#172033]">
            ECHOSENSE AI Intelligent Acoustic Intelligence Platform
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Analyze sound. Understand patterns. Detect anomalies.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={() => onNavigate('twin')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3.5 py-2 text-xs font-semibold text-[#172033] hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <Layers className="h-4 w-4 text-[#0D9488]" />
            <span>Digital Twins</span>
          </button>
          <button
            onClick={() => onNavigate('studio')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            <span>Analyze Audio</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          title="Total Audio Analyses"
          value={stats.totalAnalyzed}
          description={`${stats.userUploadCount} user upload(s) · ${stats.sampleDataCount} sample ref(s)`}
          icon={AudioWaveform}
          tone="blue"
          trend={`Health avg ${stats.averageHealthScore}/100`}
        />
        <MetricCard
          title="Normal Recordings"
          value={stats.normalCount}
          description="Within reference acoustic bounds"
          icon={CheckCircle2}
          tone="green"
        />
        <MetricCard
          title="Detected Anomalies"
          value={stats.unusualCount}
          description={`${stats.unknownCount} unknown or low-signal profile(s)`}
          icon={AlertTriangle}
          tone={stats.unusualCount > 0 ? 'amber' : 'teal'}
        />
        <MetricCard
          title="Classification Performance"
          value={stats.accuracyLabel}
          description={stats.accuracyNote}
          icon={Cpu}
          tone="teal"
        />
      </div>

      {/* Charts Row: Activity + Category Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ChartCard
          className="lg:col-span-7"
          title="Audio Analysis Activity & Anomaly Timeline"
          subtitle="Daily recording volume compared with flagged unusual acoustic patterns"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.timeline}>
                <defs>
                  <linearGradient id="lightBlueArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="lightAmberArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#D97706" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#D97706" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" stroke="#64748B" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748B" tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#172033',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Total Analyses"
                  stroke="#2563EB"
                  fill="url(#lightBlueArea)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="unusual"
                  name="Unusual Detected"
                  stroke="#D97706"
                  fill="url(#lightAmberArea)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          className="lg:col-span-5"
          title="Sound Category Distribution"
          subtitle="Predicted acoustic classes across stored analyses"
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.categoryDistribution} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" stroke="#64748B" tick={{ fontSize: 11 }} allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="category"
                  stroke="#172033"
                  width={120}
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
                <Bar dataKey="count" name="Recordings" fill="#0D9488" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Anomaly Health Timeline + Multi-Machine Fleet Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ChartCard
          className="lg:col-span-5"
          title="Acoustic Health Stability Trend"
          subtitle="Average historical Acoustic Health Score (0–100) by date"
          action={
            <button
              onClick={() => onNavigate('health')}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              Open Health Analytics
            </button>
          }
        >
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats.timeline}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" stroke="#64748B" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} stroke="#64748B" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="avgHealth"
                  name="Avg Health Score"
                  stroke="#0D9488"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          className="lg:col-span-7"
          title="Multi-Machine Acoustic Monitoring Fleet"
          subtitle="Virtual equipment twins comparing bound recordings against reference signatures"
          action={
            <button
              onClick={() => onNavigate('twin')}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              Manage Twins
            </button>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {twins.slice(0, 3).map((twin) => (
              <div
                key={twin.id}
                className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#64748B]">
                    {twin.assetCode}
                  </span>
                  <StatusBadge
                    compact
                    label={twin.status}
                    tone={
                      twin.status === 'Nominal'
                        ? 'success'
                        : twin.status === 'Watch'
                          ? 'warning'
                          : 'error'
                    }
                  />
                </div>
                <p className="text-xs font-semibold text-[#172033] truncate">{twin.name}</p>
                <div className="flex items-baseline justify-between pt-1 border-t border-[#E2E8F0]">
                  <span className="text-[11px] text-[#64748B]">Health Score</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-[#172033]">
                    {twin.healthScore}/100
                  </span>
                </div>
                <p className="text-[10px] text-[#64748B] truncate">
                  {twin.referenceSource === 'simulated_profile'
                    ? 'Simulated Reference Profile'
                    : 'Calibrated from User Audio'}
                </p>
              </div>
            ))}
          </div>
        </ChartCard>
      </div>

      {/* Recent Analysis Table + System Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#172033]">Recent Audio Analyses</h2>
            <button
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              View full history
            </button>
          </div>
          <DataTable
            headers={[
              { label: 'Recording' },
              { label: 'Predicted Class' },
              { label: 'Health', align: 'right' },
              { label: 'Status', align: 'right' },
              { label: 'Action', align: 'right' },
            ]}
          >
            {stats.recentAnalyses.map((rec) => (
              <tr key={rec.id} className="hover:bg-[#F7F9FC] transition-colors">
                <td className="px-4 py-3">
                  <p className="font-medium text-[#172033] truncate max-w-[210px]">{rec.fileName}</p>
                  <p className="text-[11px] text-[#64748B]">
                    {rec.sourceType === 'sample_reference'
                      ? 'Sample Reference'
                      : rec.sourceType === 'live_capture'
                        ? 'Live Capture'
                        : 'User Upload'}{' '}
                    · {rec.dsp.durationSec.toFixed(2)}s
                  </p>
                </td>
                <td className="px-4 py-3">
                  <span className="text-[#172033]">{rec.classification.predictedCategory}</span>
                  <span className="ml-1 font-mono tabular-nums text-[#64748B]">
                    ({(rec.classification.confidence * 100).toFixed(0)}%)
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#172033]">
                  {rec.healthScore ?? 85}/100
                </td>
                <td className="px-4 py-3 text-right">
                  <StatusBadge
                    compact
                    label={`${rec.anomaly.classification} · ${rec.anomaly.anomalyScore.toFixed(2)}`}
                    tone={
                      rec.anomaly.classification === 'Unusual'
                        ? 'warning'
                        : rec.anomaly.classification === 'Unknown'
                          ? 'neutral'
                          : 'success'
                    }
                  />
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => {
                      onSelectRecord(rec);
                      onNavigate('studio');
                    }}
                    className="inline-flex items-center gap-1 font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <span>Inspect</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </DataTable>
        </div>

        {/* System Activity & Integration Panel */}
        <div className="lg:col-span-4 rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-base font-semibold text-[#172033]">System Activity &amp; Engines</h2>
          </div>

          <div className="space-y-3 text-xs">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#172033]">Express + Web Audio DSP</span>
                <StatusBadge label="Operational" tone="success" compact />
              </div>
              <p className="mt-1.5 text-[#64748B]">
                FFT spectral extraction, Mel saliency, noise gate, and persistence active.
              </p>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#172033]">Ask Your Audio (Gemini)</span>
                <StatusBadge
                  label={modelsStatus?.integrations.geminiAssistant.connected ? 'Connected' : 'Key Required'}
                  tone={modelsStatus?.integrations.geminiAssistant.connected ? 'success' : 'warning'}
                  compact
                />
              </div>
              <p className="mt-1.5 text-[#64748B]">
                Server-side Gemini Interactions API grounded in measured acoustic data.
              </p>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#172033]">Python FastAPI Worker</span>
                <StatusBadge label="Blueprint" tone="neutral" compact />
              </div>
              <p className="mt-1.5 text-[#64748B]">
                Standalone Librosa / Scikit-learn / PostgreSQL microservice in{' '}
                <code className="text-[#2563EB]">/backend-fastapi</code>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
