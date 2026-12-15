import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Bot, GitCompare, Loader2, Upload } from 'lucide-react';
import { api } from '../services/api';
import { decodeAndAnalyzeAudioFile } from '../utils/dspEngine';
import { WaveformViewer } from '../components/visualizations/WaveformViewer';
import { SpectrogramViewer } from '../components/visualizations/SpectrogramViewer';
import { ChartCard, ErrorState } from '../components/ui/EnterprisePrimitives';
import type { AnalysisRecord, DspSettings } from '../types/acoustic';

interface AudioComparisonPageProps {
  historyRecords: AnalysisRecord[];
  settings: DspSettings;
  onNewRecord: (rec: AnalysisRecord) => void;
  onAskAssistantWithComparison: (comparisonSummary: unknown) => void;
}

export const AudioComparisonPage: React.FC<AudioComparisonPageProps> = ({
  historyRecords,
  settings,
  onNewRecord,
  onAskAssistantWithComparison,
}) => {
  const [recordA, setRecordA] = useState<AnalysisRecord | null>(historyRecords[0] ?? null);
  const [recordB, setRecordB] = useState<AnalysisRecord | null>(historyRecords[1] ?? null);
  const [comparison, setComparison] = useState<{
    deltas: {
      durationDiffSec: number;
      rmsDbDiff: number;
      centroidDiffHz: number;
      bandwidthDiffHz: number;
      rolloffDiffHz: number;
      zcrDiff: number;
      mfccCosineSimilarity: number;
    };
    summary: string;
  } | null>(null);
  const [loadingSlot, setLoadingSlot] = useState<'A' | 'B' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!recordA && historyRecords[0]) setRecordA(historyRecords[0]);
    if (!recordB && historyRecords[1]) setRecordB(historyRecords[1]);
  }, [historyRecords, recordA, recordB]);

  useEffect(() => {
    if (!recordA || !recordB) {
      setComparison(null);
      return;
    }
    api
      .compareRecordings(recordA, recordB)
      .then(setComparison)
      .catch((err) => setError(err instanceof Error ? err.message : 'Comparison failed.'));
  }, [recordA, recordB]);

  const handleUploadSlot = async (slot: 'A' | 'B', file: File) => {
    setLoadingSlot(slot);
    setError(null);
    try {
      await api.uploadAudioFile(file);
      const { dsp } = await decodeAndAnalyzeAudioFile(file, settings.fftSize);
      const saved = await api.analyzeAndSave({
        fileName: file.name,
        fileSizeBytes: file.size,
        mimeType: file.type || 'audio/wav',
        sourceType: 'user_upload',
        dsp,
        thresholdSigma: settings.anomalyThresholdSigma,
      });
      onNewRecord(saved);
      if (slot === 'A') setRecordA(saved);
      else setRecordB(saved);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to decode uploaded file.');
    } finally {
      setLoadingSlot(null);
    }
  };

  const bandCompareData =
    recordA && recordB
      ? recordA.dsp.frequencyBands.map((b, idx) => ({
          band: b.band,
          recA: Number((b.energyRatio * 100).toFixed(1)),
          recB: Number(((recordB.dsp.frequencyBands[idx]?.energyRatio ?? 0) * 100).toFixed(1)),
        }))
      : [];

  const mfccCompareData =
    recordA && recordB
      ? recordA.dsp.mfccMean.map((val, idx) => ({
          coeff: `C${idx + 1}`,
          recA: val,
          recB: recordB.dsp.mfccMean[idx] ?? 0,
        }))
      : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] font-semibold text-[#172033]">
            Audio Comparison
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Side-by-side waveform, spectrogram, MFCC, and similarity inspection across two recordings.
          </p>
        </div>

        {comparison && recordA && recordB && (
          <button
            onClick={() =>
              onAskAssistantWithComparison({
                recordingA: {
                  fileName: recordA.fileName,
                  category: recordA.classification.predictedCategory,
                  rmsDbfs: recordA.dsp.rmsDbfs,
                  spectralCentroidHz: recordA.dsp.spectralCentroidHz,
                  anomalyScore: recordA.anomaly.anomalyScore,
                },
                recordingB: {
                  fileName: recordB.fileName,
                  category: recordB.classification.predictedCategory,
                  rmsDbfs: recordB.dsp.rmsDbfs,
                  spectralCentroidHz: recordB.dsp.spectralCentroidHz,
                  anomalyScore: recordB.anomaly.anomalyScore,
                },
                deltas: comparison.deltas,
                evidenceSummary: comparison.summary,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
          >
            <Bot className="h-4 w-4" />
            <span>Compare with AI Assistant</span>
          </button>
        )}
      </div>

      {error && <ErrorState message={error} onDismiss={() => setError(null)} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {(['A', 'B'] as const).map((slot) => {
          const current = slot === 'A' ? recordA : recordB;
          return (
            <div key={slot} className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-[#172033]">
                  Recording {slot} {slot === 'A' ? '(Reference)' : '(Comparison)'}
                </h2>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-1.5 text-xs font-medium text-[#172033] hover:bg-slate-100 cursor-pointer">
                  {loadingSlot === slot ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                  ) : (
                    <Upload className="h-3.5 w-3.5 text-[#2563EB]" />
                  )}
                  <span>Upload Audio</span>
                  <input
                    type="file"
                    accept=".wav,.mp3,.flac,audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadSlot(slot, f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              <select
                value={current?.id ?? ''}
                onChange={(e) => {
                  const found = historyRecords.find((r) => r.id === e.target.value) ?? null;
                  if (slot === 'A') setRecordA(found);
                  else setRecordB(found);
                }}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">Select from analyzed history...</option>
                {historyRecords.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fileName} ({r.classification.predictedCategory} · {r.dsp.durationSec.toFixed(1)}s)
                  </option>
                ))}
              </select>

              {current && (
                <div className="space-y-4">
                  <WaveformViewer
                    envelope={current.dsp.waveformEnvelope}
                    durationSec={current.dsp.durationSec}
                    unusualSegments={current.anomaly.unusualSegments}
                    height={110}
                    accentColor={slot === 'A' ? '#2563EB' : '#0D9488'}
                  />
                  <SpectrogramViewer
                    melSpectrogram={current.dsp.melSpectrogram}
                    durationSec={current.dsp.durationSec}
                    maxFreqHz={current.dsp.melMaxFreqHz}
                    height={135}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {comparison && recordA && recordB && (
        <div className="space-y-6">
          <ChartCard
            title="Similarity Score & Evidence-Based Summary"
            subtitle={comparison.summary}
            action={<GitCompare className="h-4 w-4 text-[#2563EB]" />}
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-[#64748B]">MFCC Similarity</p>
                <p className="mt-1 font-mono tabular-nums text-base font-bold text-[#0D9488]">
                  {(comparison.deltas.mfccCosineSimilarity * 100).toFixed(1)}%
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-[#64748B]">Duration Delta</p>
                <p className="mt-1 font-mono tabular-nums text-base font-semibold text-[#172033]">
                  {comparison.deltas.durationDiffSec > 0 ? '+' : ''}
                  {comparison.deltas.durationDiffSec.toFixed(2)}s
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-[#64748B]">RMS Level Delta</p>
                <p className="mt-1 font-mono tabular-nums text-base font-semibold text-[#2563EB]">
                  {comparison.deltas.rmsDbDiff > 0 ? '+' : ''}
                  {comparison.deltas.rmsDbDiff.toFixed(1)} dB
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-[#64748B]">Centroid Shift</p>
                <p className="mt-1 font-mono tabular-nums text-base font-semibold text-[#172033]">
                  {comparison.deltas.centroidDiffHz > 0 ? '+' : ''}
                  {comparison.deltas.centroidDiffHz.toFixed(0)} Hz
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-[#64748B]">Bandwidth Shift</p>
                <p className="mt-1 font-mono tabular-nums text-base font-semibold text-[#172033]">
                  {comparison.deltas.bandwidthDiffHz > 0 ? '+' : ''}
                  {comparison.deltas.bandwidthDiffHz.toFixed(0)} Hz
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-[#64748B]">ZCR Delta</p>
                <p className="mt-1 font-mono tabular-nums text-base font-semibold text-[#172033]">
                  {comparison.deltas.zcrDiff > 0 ? '+' : ''}
                  {comparison.deltas.zcrDiff.toFixed(4)}
                </p>
              </div>
            </div>
          </ChartCard>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ChartCard title="Frequency Band Distribution Overlay (%)">
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bandCompareData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="band" stroke="#64748B" tick={{ fontSize: 11 }} />
                    <YAxis stroke="#64748B" tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="recA" name="Recording A (%)" fill="#2563EB" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="recB" name="Recording B (%)" fill="#0D9488" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="MFCC Cepstral Pattern Comparison">
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={mfccCompareData}>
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
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line type="monotone" dataKey="recA" name="Recording A" stroke="#2563EB" strokeWidth={2} />
                    <Line type="monotone" dataKey="recB" name="Recording B" stroke="#0D9488" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>
        </div>
      )}
    </div>
  );
};
