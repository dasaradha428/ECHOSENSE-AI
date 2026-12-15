import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Bot, Cpu, Info, Sparkles, ArrowUpRight } from 'lucide-react';
import { api } from '../services/api';
import {
  ChartCard,
  EmptyState,
  StatusBadge,
} from '../components/ui/EnterprisePrimitives';
import type { AnalysisRecord, SimilarityMatch } from '../types/acoustic';
import type { WorkspacePage } from '../components/layout/Sidebar';

interface ClassificationPageProps {
  activeRecord: AnalysisRecord | null;
  onSelectRecord: (rec: AnalysisRecord) => void;
  onAskAssistant: () => void;
  onNavigate: (page: WorkspacePage) => void;
}

export const ClassificationPage: React.FC<ClassificationPageProps> = ({
  activeRecord,
  onSelectRecord,
  onAskAssistant,
  onNavigate,
}) => {
  const [similarityMatches, setSimilarityMatches] = useState<SimilarityMatch[]>([]);
  const [loadingSim, setLoadingSim] = useState(false);

  useEffect(() => {
    if (!activeRecord) return;
    setLoadingSim(true);
    api
      .getSimilarityMatches(activeRecord.id)
      .then((res) => setSimilarityMatches(res.matches))
      .catch(() => setSimilarityMatches([]))
      .finally(() => setLoadingSim(false));
  }, [activeRecord]);

  if (!activeRecord) {
    return (
      <EmptyState
        title="No recording selected for Sound Classification"
        description="Upload or select a sample recording in Audio Intelligence Studio to view 9-category probabilities and similar recordings."
        actionLabel="Open Audio Studio"
        onAction={() => onNavigate('studio')}
      />
    );
  }

  const { classification } = activeRecord;
  const chartData = classification.allScores.map((s) => ({
    category: s.category.replace(' sound', ''),
    probabilityPct: Number((s.probability * 100).toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] font-semibold text-[#172033]">
            Sound Classification &amp; Audio Similarity
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Recording: <span className="font-medium text-[#172033]">{activeRecord.fileName}</span> ·{' '}
            Analyzed {new Date(classification.timestamp).toLocaleString()}
          </p>
        </div>
        <button
          onClick={onAskAssistant}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
        >
          <Bot className="h-4 w-4" />
          <span>Explain Confidence with AI</span>
        </button>
      </div>

      {/* Classification Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-lg border border-[#E2E8F0] bg-white p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-[#64748B]">Primary Predicted Category</p>
            <h2 className="mt-1 font-display text-[28px] font-bold text-[#2563EB]">
              {classification.predictedCategory}
            </h2>
            <p className="mt-1 font-mono tabular-nums text-sm font-semibold text-[#172033]">
              Confidence: {(classification.confidence * 100).toFixed(1)}%
            </p>
          </div>

          <div className="border-t border-[#E2E8F0] pt-4 space-y-2">
            <p className="text-xs font-semibold text-[#172033]">Top Alternative Candidates</p>
            {classification.alternatives.map((alt) => (
              <div key={alt.category} className="flex items-center justify-between text-xs">
                <span className="text-[#64748B]">{alt.category}</span>
                <span className="font-mono tabular-nums font-medium text-[#172033]">
                  {(alt.probability * 100).toFixed(1)}%
                </span>
              </div>
            ))}
          </div>

          <div className="border-t border-[#E2E8F0] pt-4 space-y-2">
            <p className="text-xs font-semibold text-[#172033]">DSP Classification Rationale</p>
            <ul className="space-y-1.5 text-xs text-[#64748B] leading-relaxed">
              {classification.rationale.map((line, i) => (
                <li key={i}>• {line}</li>
              ))}
            </ul>
          </div>
        </div>

        <ChartCard
          className="lg:col-span-7"
          title="9-Category Softmax Probability Distribution"
          subtitle="Relative likelihoods derived from spectral centroid, flatness, ZCR, crest factor, and user k-NN"
        >
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ left: 25 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  stroke="#64748B"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => `${v}%`}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  stroke="#172033"
                  width={110}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(v: unknown) => `${v}%`}
                />
                <Bar dataKey="probabilityPct" name="Confidence %" fill="#2563EB" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* AI-Powered Audio Similarity Engine */}
      <ChartCard
        title="AI Audio Similarity Engine"
        subtitle="Finds acoustically similar historical recordings using MFCC cosine similarity (45%), spectral band distribution (35%), and DSP proximity (20%)"
        action={<Sparkles className="h-4 w-4 text-[#0D9488]" />}
      >
        {loadingSim ? (
          <p className="text-xs text-[#64748B]">Computing acoustic vector similarities...</p>
        ) : similarityMatches.length === 0 ? (
          <p className="text-xs text-[#64748B]">
            Analyze additional recordings to compare acoustic similarity across history.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {similarityMatches.map((m) => (
              <div
                key={m.recordId}
                className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#172033] truncate">{m.fileName}</p>
                    <p className="text-[11px] text-[#64748B]">{m.predictedCategory}</p>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-bold text-[#0D9488] shrink-0">
                    {(m.overallSimilarity * 100).toFixed(1)}%
                  </span>
                </div>

                <div className="space-y-1 text-[11px] font-mono tabular-nums text-[#64748B]">
                  <div className="flex justify-between">
                    <span>MFCC Timbral Match</span>
                    <span className="text-[#172033]">{(m.mfccSimilarity * 100).toFixed(0)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Spectral Band Match</span>
                    <span className="text-[#172033]">
                      {(m.spectralBandSimilarity * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>DSP Feature Proximity</span>
                    <span className="text-[#172033]">{(m.dspProximity * 100).toFixed(0)}%</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0]">
                  <StatusBadge
                    compact
                    label={m.anomalyClassification}
                    tone={
                      m.anomalyClassification === 'Unusual'
                        ? 'warning'
                        : m.anomalyClassification === 'Unknown'
                          ? 'neutral'
                          : 'success'
                    }
                  />
                  <button
                    onClick={async () => {
                      const rec = await api.getAnalysisById(m.recordId);
                      onSelectRecord(rec);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <span>Load</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </ChartCard>

      {/* Transparent Model Card */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#172033]">
          <Cpu className="h-4 w-4 text-[#0D9488]" />
          <span>Model Card &amp; Scope: {classification.modelName}</span>
        </div>
        <p className="text-xs text-[#64748B] leading-relaxed flex items-start gap-2">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#2563EB]" />
          <span>{classification.modelDisclaimer}</span>
        </p>
      </div>
    </div>
  );
};
