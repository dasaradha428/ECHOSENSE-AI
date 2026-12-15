import React, { useEffect, useMemo, useState } from 'react';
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
import { Activity, Cpu, Database, Loader2, Trash2, Upload } from 'lucide-react';
import { api } from '../services/api';
import { decodeAndAnalyzeAudioFile } from '../utils/dspEngine';
import { buildFeatureVector, SOUND_CATEGORIES } from '../utils/mlEngine';
import {
  ChartCard,
  DataTable,
  ErrorState,
  MetricCard,
  StatusBadge,
} from '../components/ui/EnterprisePrimitives';
import type {
  DatasetSample,
  DspSettings,
  ModelDriftReport,
  SoundCategory,
} from '../types/acoustic';

interface DatasetPageProps {
  samples: DatasetSample[];
  settings: DspSettings;
  onRefresh: () => Promise<void>;
}

export const DatasetPage: React.FC<DatasetPageProps> = ({ samples, settings, onRefresh }) => {
  const [activeTab, setActiveTab] = useState<'dataset' | 'drift'>('dataset');
  const [selectedLabel, setSelectedLabel] = useState<SoundCategory>('Engine sound');
  const [splitRatioTrainPct, setSplitRatioTrainPct] = useState(80);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterSource, setFilterSource] = useState<'all' | 'user_uploaded' | 'builtin_reference'>(
    'all'
  );
  const [driftReport, setDriftReport] = useState<ModelDriftReport | null>(null);

  useEffect(() => {
    api
      .getModelDrift()
      .then(setDriftReport)
      .catch(() => {});
  }, [samples]);

  const stats = useMemo(() => {
    const userCount = samples.filter((s) => s.sourceType === 'user_uploaded').length;
    const builtinCount = samples.filter((s) => s.sourceType === 'builtin_reference').length;
    const trainCount = samples.filter((s) => s.split === 'train').length;
    const valCount = samples.filter((s) => s.split === 'validation').length;
    const verifiedCount = samples.filter((s) => s.qualityStatus === 'Verified').length;
    return { userCount, builtinCount, trainCount, valCount, verifiedCount };
  }, [samples]);

  const filtered = useMemo(() => {
    if (filterSource === 'all') return samples;
    return samples.filter((s) => s.sourceType === filterSource);
  }, [samples, filterSource]);

  const handleUploadSample = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const { dsp } = await decodeAndAnalyzeAudioFile(file, settings.fftSize);
      const vec = buildFeatureVector(dsp);
      const split: 'train' | 'validation' =
        Math.random() * 100 < splitRatioTrainPct ? 'train' : 'validation';

      await api.addDatasetSample({
        fileName: file.name,
        label: selectedLabel,
        split,
        durationSec: dsp.durationSec,
        sampleRate: dsp.sampleRate,
        rmsDbfs: dsp.rmsDbfs,
        featureVector: vec,
      });
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to extract features from audio.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] font-semibold text-[#172033]">
            Dataset Laboratory &amp; Model Drift
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Manage labeled training/validation datasets and monitor classification confidence &amp; feature drift.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1 text-xs">
          <button
            onClick={() => setActiveTab('dataset')}
            className={`px-3.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeTab === 'dataset' ? 'bg-[#2563EB] text-white' : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Dataset Inventory
          </button>
          <button
            onClick={() => setActiveTab('drift')}
            className={`px-3.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeTab === 'drift' ? 'bg-[#2563EB] text-white' : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Model Performance &amp; Drift
          </button>
        </div>
      </div>

      {activeTab === 'dataset' ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              title="User-Uploaded Samples"
              value={stats.userCount}
              description="Active in k-NN adaptation"
              icon={Database}
              tone="blue"
            />
            <MetricCard
              title="Reference Baseline Samples"
              value={stats.builtinCount}
              description="Synthesized demo library"
              icon={Database}
              tone="slate"
            />
            <MetricCard
              title="Train / Validation Split"
              value={`${stats.trainCount} / ${stats.valCount}`}
              description={`Target ${splitRatioTrainPct}% train`}
              icon={Cpu}
              tone="teal"
            />
            <MetricCard
              title="Quality Verified"
              value={`${stats.verifiedCount} / ${samples.length}`}
              description="Duration, clipping & SNR checks"
              icon={Activity}
              tone="green"
            />
          </div>

          {/* Upload Panel */}
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h2 className="text-base font-semibold text-[#172033]">
              Upload Labeled Audio Sample
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1.5">
                  Assign Sound Category
                </label>
                <select
                  value={selectedLabel}
                  onChange={(e) => setSelectedLabel(e.target.value as SoundCategory)}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033]"
                >
                  {SOUND_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1.5">
                  Train / Validation Split ({splitRatioTrainPct}% Train / {100 - splitRatioTrainPct}% Val)
                </label>
                <input
                  type="range"
                  min={50}
                  max={90}
                  step={5}
                  value={splitRatioTrainPct}
                  onChange={(e) => setSplitRatioTrainPct(Number(e.target.value))}
                  className="w-full accent-[#2563EB]"
                />
              </div>

              <label className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                <span>{uploading ? 'Extracting Vector...' : 'Upload Labeled Audio'}</span>
                <input
                  type="file"
                  accept=".wav,.mp3,.flac,audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadSample(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            {error && <ErrorState message={error} onDismiss={() => setError(null)} />}
          </div>

          {/* Filter & Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-[#172033]">Dataset Samples</h2>
              <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1 text-xs">
                {(
                  [
                    ['all', 'All'],
                    ['user_uploaded', 'User Uploaded'],
                    ['builtin_reference', 'Sample Baseline'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setFilterSource(key)}
                    className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                      filterSource === key
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <DataTable
              headers={[
                { label: 'Sample File' },
                { label: 'Origin' },
                { label: 'Label' },
                { label: 'Split' },
                { label: 'Duration / Level', align: 'right' },
                { label: 'Quality' },
                { label: 'Remove', align: 'right' },
              ]}
            >
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-[#F7F9FC]">
                  <td className="px-4 py-3 font-medium text-[#172033]">{s.fileName}</td>
                  <td className="px-4 py-3 text-[#64748B]">
                    {s.sourceType === 'user_uploaded' ? 'User Dataset' : 'Sample Baseline'}
                  </td>
                  <td className="px-4 py-3 font-medium text-[#2563EB]">{s.label}</td>
                  <td className="px-4 py-3 font-mono text-[#172033]">{s.split}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#64748B]">
                    {s.durationSec.toFixed(2)}s · {s.rmsDbfs.toFixed(1)} dBFS
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      compact
                      label={s.qualityStatus}
                      tone={s.qualityStatus === 'Verified' ? 'success' : 'warning'}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={async () => {
                        await api.deleteDatasetSample(s.id);
                        await onRefresh();
                      }}
                      className="p-1.5 rounded text-[#DC2626] hover:bg-red-50 cursor-pointer"
                      title="Delete sample"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        </>
      ) : (
        /* Model Performance & Drift Monitoring Tab */
        driftReport && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard
                title="Active Model Version"
                value={`v${driftReport.modelVersion}`}
                description={driftReport.modelName}
                icon={Cpu}
                tone="blue"
              />
              <MetricCard
                title="Measured Validation Accuracy"
                value={
                  driftReport.measuredValidationAccuracy !== null
                    ? `${(driftReport.measuredValidationAccuracy * 100).toFixed(1)}%`
                    : 'Uncalibrated'
                }
                description={driftReport.accuracyStatusLabel}
                icon={Activity}
                tone={driftReport.measuredValidationAccuracy !== null ? 'green' : 'slate'}
              />
              <MetricCard
                title="Mean Confidence"
                value={`${(driftReport.meanConfidence * 100).toFixed(1)}%`}
                description={`Low-confidence rate ${(driftReport.lowConfidenceRate * 100).toFixed(1)}%`}
                icon={Activity}
                tone="teal"
              />
              <MetricCard
                title="Feature Drift Status"
                value={driftReport.driftStatus}
                description={`Centroid Δ ${driftReport.centroidDriftHz} Hz · RMS Δ ${driftReport.rmsDriftDb} dB`}
                icon={Database}
                tone={
                  driftReport.driftStatus === 'Stable'
                    ? 'green'
                    : driftReport.driftStatus === 'Moderate Shift'
                      ? 'amber'
                      : 'red'
                }
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <ChartCard
                title="Prediction Confidence Distribution"
                subtitle="Histogram across all evaluated audio recordings"
              >
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={driftReport.confidenceHistogram}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="bucket" stroke="#64748B" tick={{ fontSize: 11 }} />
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

              <ChartCard
                title="Spectral Centroid & Confidence Drift Timeline"
                subtitle="Tracks recent recording shift relative to initial baseline"
              >
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={driftReport.driftTimeline}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="index" stroke="#64748B" tick={{ fontSize: 11 }} />
                      <YAxis yAxisId="left" domain={[0, 100]} stroke="#0D9488" tick={{ fontSize: 11 }} />
                      <YAxis yAxisId="right" orientation="right" stroke="#2563EB" tick={{ fontSize: 11 }} />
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
                        dataKey="confidence"
                        name="Confidence %"
                        stroke="#0D9488"
                        strokeWidth={2}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="centroidHz"
                        name="Centroid (Hz)"
                        stroke="#2563EB"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            </div>
          </div>
        )
      )}
    </div>
  );
};
