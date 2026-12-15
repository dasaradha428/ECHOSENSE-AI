import React, { useMemo } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { HeartPulse, ShieldAlert, Activity, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  ChartCard,
  DataTable,
  MetricCard,
  StatusBadge,
} from '../components/ui/EnterprisePrimitives';
import type { AnalysisRecord, DigitalTwinEquipment } from '../types/acoustic';

interface HealthAnalyticsPageProps {
  records: AnalysisRecord[];
  twins: DigitalTwinEquipment[];
  onSelectRecord: (rec: AnalysisRecord) => void;
}

export const HealthAnalyticsPage: React.FC<HealthAnalyticsPageProps> = ({
  records,
  twins,
  onSelectRecord,
}) => {
  const analytics = useMemo(() => {
    const scores = records.map((r) => r.healthScore ?? 80);
    const avgHealth =
      scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    const minHealth = scores.length > 0 ? Math.min(...scores) : 0;
    const unusualCount = records.filter((r) => r.anomaly.classification === 'Unusual').length;

    const trendSeries = [...records]
      .reverse()
      .map((r, idx) => ({
        index: `#${idx + 1}`,
        name: r.fileName.slice(0, 18),
        healthScore: r.healthScore ?? 80,
        anomalyPct: Math.round(r.anomaly.anomalyScore * 100),
      }));

    // Category-wise average health
    const catStats = new Map<string, { sum: number; count: number; unusual: number }>();
    for (const r of records) {
      const key = r.classification.predictedCategory;
      const cur = catStats.get(key) ?? { sum: 0, count: 0, unusual: 0 };
      cur.sum += r.healthScore ?? 80;
      cur.count += 1;
      if (r.anomaly.classification === 'Unusual') cur.unusual += 1;
      catStats.set(key, cur);
    }

    const byCategory = Array.from(catStats.entries()).map(([category, v]) => ({
      category: category.replace(' sound', ''),
      avgHealth: Math.round(v.sum / v.count),
      recordings: v.count,
      unusual: v.unusual,
    }));

    return { avgHealth, minHealth, unusualCount, trendSeries, byCategory };
  }, [records]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[28px] font-semibold text-[#172033]">
          Historical Acoustic Health Analytics
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Track acoustic signal stability, abnormality frequency, and equipment-level health comparisons over time.
        </p>
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 flex items-start gap-3 text-xs text-[#172033]">
        <ShieldAlert className="h-5 w-5 text-[#D97706] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <span className="font-semibold text-[#D97706]">Interpretation Disclaimer: </span>
          The Acoustic Health Score (0–100) summarizes signal stability, temporal variance, and spectral deviation relative to baseline references. It does not constitute a certified physical machine diagnosis.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Average Acoustic Health"
          value={`${analytics.avgHealth}/100`}
          description={`Across ${records.length} historical recording(s)`}
          icon={HeartPulse}
          tone={analytics.avgHealth >= 75 ? 'green' : 'amber'}
        />
        <MetricCard
          title="Lowest Recorded Health"
          value={`${analytics.minHealth}/100`}
          description="Minimum stability score observed"
          icon={AlertTriangle}
          tone={analytics.minHealth < 60 ? 'red' : 'teal'}
        />
        <MetricCard
          title="Abnormal Recordings"
          value={analytics.unusualCount}
          description="Flagged unusual acoustic events"
          icon={Activity}
          tone="amber"
        />
        <MetricCard
          title="Monitored Virtual Assets"
          value={twins.length}
          description="Active Digital Twin equipment profiles"
          icon={CheckCircle2}
          tone="blue"
        />
      </div>

      {/* Health Trend + Category Health Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <ChartCard
          className="lg:col-span-7"
          title="Historical Acoustic Health & Abnormality Trend"
          subtitle="Chronological sequence of Health Score (0–100) vs. Anomaly Intensity (%)"
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.trendSeries}>
                <defs>
                  <linearGradient id="healthGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="index" stroke="#64748B" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} stroke="#64748B" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="healthScore"
                  name="Acoustic Health Score"
                  stroke="#0D9488"
                  fill="url(#healthGrad)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="anomalyPct"
                  name="Anomaly Score (%)"
                  stroke="#D97706"
                  fill="none"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          className="lg:col-span-5"
          title="Category & Signal Class Health Comparison"
          subtitle="Average Acoustic Health Score grouped by sound category"
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.byCategory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="category" stroke="#64748B" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} stroke="#64748B" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="avgHealth" name="Avg Health Score" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Equipment-wise Summary Table */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-[#172033]">Equipment-Wise Acoustic Health Summary</h2>
        <DataTable
          headers={[
            { label: 'Asset Code' },
            { label: 'Equipment Name' },
            { label: 'Baseline Source' },
            { label: 'Health Score', align: 'right' },
            { label: 'Status', align: 'right' },
          ]}
        >
          {twins.map((t) => (
            <tr key={t.id} className="hover:bg-[#F7F9FC]">
              <td className="px-4 py-3 font-mono font-semibold text-[#2563EB]">{t.assetCode}</td>
              <td className="px-4 py-3 font-medium text-[#172033]">
                {t.name} <span className="text-[#64748B] font-normal">({t.location})</span>
              </td>
              <td className="px-4 py-3 text-[#64748B]">
                {t.referenceSource === 'simulated_profile'
                  ? 'Simulated Baseline'
                  : 'User Calibrated'}
              </td>
              <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#172033]">
                {t.healthScore}/100
              </td>
              <td className="px-4 py-3 text-right">
                <StatusBadge
                  compact
                  label={t.status}
                  tone={t.status === 'Nominal' ? 'success' : t.status === 'Watch' ? 'warning' : 'error'}
                />
              </td>
            </tr>
          ))}
        </DataTable>
      </div>

      {/* Abnormality History */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-[#172033]">Recording Health Ledger</h2>
        <DataTable
          headers={[
            { label: 'Recording' },
            { label: 'Date' },
            { label: 'Category' },
            { label: 'Health Score', align: 'right' },
            { label: 'Action', align: 'right' },
          ]}
        >
          {records.slice(0, 10).map((r) => (
            <tr key={r.id} className="hover:bg-[#F7F9FC]">
              <td className="px-4 py-3 font-medium text-[#172033]">{r.fileName}</td>
              <td className="px-4 py-3 font-mono tabular-nums text-[#64748B]">
                {new Date(r.createdAt).toLocaleDateString()}
              </td>
              <td className="px-4 py-3 text-[#64748B]">{r.classification.predictedCategory}</td>
              <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#172033]">
                {r.healthScore ?? 85}/100
              </td>
              <td className="px-4 py-3 text-right">
                <button
                  onClick={() => onSelectRecord(r)}
                  className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  Open in Studio
                </button>
              </td>
            </tr>
          ))}
        </DataTable>
      </div>
    </div>
  );
};
