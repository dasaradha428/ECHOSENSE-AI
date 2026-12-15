import React, { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Loader2,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import {
  ChartCard,
  EmptyState,
  ErrorState,
  StatusBadge,
} from '../components/ui/EnterprisePrimitives';
import type { AnalysisRecord } from '../types/acoustic';
import type { WorkspacePage } from '../components/layout/Sidebar';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  groundedFile?: string;
}

interface AiAssistantPageProps {
  records: AnalysisRecord[];
  activeRecord: AnalysisRecord | null;
  onSelectRecord: (rec: AnalysisRecord) => void;
  onNavigate: (page: WorkspacePage) => void;
}

const SUGGESTED_QUESTIONS = [
  'Why is the acoustic health score at its current level, and which frequency bands drove it?',
  'Explain the Explainable AI spectrogram hotspots and temporal segments in plain engineering terms.',
  'Compare the spectral centroid, bandwidth, and crest factor against typical stationary machine behavior.',
  'Draft a concise non-diagnostic inspection note and recommended next steps based on these measurements.',
];

export const AiAssistantPage: React.FC<AiAssistantPageProps> = ({
  records,
  activeRecord,
  onSelectRecord,
  onNavigate,
}) => {
  const selected = activeRecord ?? records[0] ?? null;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
  }, [selected?.id]);

  const buildGroundedContext = (rec: AnalysisRecord | null) => {
    if (!rec) return null;
    return {
      fileName: rec.fileName,
      sourceType: rec.sourceType,
      durationSec: rec.dsp.durationSec,
      sampleRate: rec.dsp.sampleRate,
      rmsDbfs: rec.dsp.rmsDbfs,
      rmsMean: rec.dsp.rmsMean,
      crestFactor: rec.dsp.crestFactor,
      zcrMean: rec.dsp.zcrMean,
      spectralCentroidHz: rec.dsp.spectralCentroidHz,
      spectralBandwidthHz: rec.dsp.spectralBandwidthHz,
      spectralRolloffHz: rec.dsp.spectralRolloffHz,
      spectralFlatness: rec.dsp.spectralFlatness,
      mfccMean: rec.dsp.mfccMean,
      frequencyBands: rec.dsp.frequencyBands,
      healthScore: rec.healthScore,
      classification: {
        predictedCategory: rec.classification.predictedCategory,
        confidence: rec.classification.confidence,
        alternatives: rec.classification.alternatives,
        modelName: rec.classification.modelName,
        rationale: rec.classification.rationale,
      },
      anomaly: rec.anomaly,
      explainability: rec.explainability
        ? {
            hotspots: rec.explainability.hotspots,
            featureAttributions: rec.explainability.featureAttributions,
            narrativeSummary: rec.explainability.narrativeSummary,
          }
        : undefined,
      recommendations: rec.recommendations,
    };
  };

  const handleSend = async (promptText?: string) => {
    const query = (promptText ?? input).trim();
    if (!query || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      groundedFile: selected?.fileName,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!promptText) setInput('');
    setLoading(true);
    setError(null);

    try {
      const res = await api.askEchoAssistant({
        message: query,
        analysisContext: buildGroundedContext(selected),
      });
      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        timestamp: new Date(res.timestamp).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        groundedFile: selected?.fileName,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reach Ask Your Audio assistant.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">
            Ask Your Audio · AI Assistant
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Conversational acoustic interpretation grounded strictly in measured DSP metrics, Explainable AI hotspots, and anomaly findings.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {records.length > 0 && (
            <select
              value={selected?.id ?? ''}
              onChange={(e) => {
                const found = records.find((r) => r.id === e.target.value);
                if (found) onSelectRecord(found);
              }}
              aria-label="Select recording context"
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#172033] focus:border-[#2563EB] focus:outline-none"
            >
              {records.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.fileName} ({r.classification.predictedCategory})
                </option>
              ))}
            </select>
          )}
          {messages.length > 0 && (
            <button
              onClick={() => setMessages([])}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#64748B] hover:text-[#DC2626] hover:border-red-200 transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Thread</span>
            </button>
          )}
        </div>
      </div>

      {records.length === 0 ? (
        <EmptyState
          title="No recordings available for context"
          description="Analyze an audio recording or load a sample in Audio Intelligence Studio to ground AI answers in real DSP measurements."
          actionLabel="Open Audio Studio"
          onAction={() => onNavigate('studio')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Audio Context Telemetry Panel */}
          <div className="lg:col-span-4 space-y-5">
            {selected && (
              <ChartCard
                title="Grounded Recording Context"
                subtitle={selected.fileName}
                action={
                  <StatusBadge
                    label={selected.anomaly.classification}
                    tone={
                      selected.anomaly.classification === 'Unusual'
                        ? 'warning'
                        : selected.anomaly.classification === 'Unknown'
                          ? 'neutral'
                          : 'success'
                    }
                    compact
                  />
                }
              >
                <dl className="space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">Predicted Class</dt>
                    <dd className="font-semibold text-[#172033]">
                      {selected.classification.predictedCategory} (
                      {(selected.classification.confidence * 100).toFixed(0)}%)
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">Acoustic Health Score</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#0D9488]">
                      {selected.healthScore ?? '—'} / 100
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">Anomaly Score</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#172033]">
                      {selected.anomaly.anomalyScore.toFixed(2)} ({selected.anomaly.severity})
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">Spectral Centroid</dt>
                    <dd className="font-mono tabular-nums text-[#172033]">
                      {selected.dsp.spectralCentroidHz.toFixed(1)} Hz
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">RMS Level / Crest</dt>
                    <dd className="font-mono tabular-nums text-[#172033]">
                      {selected.dsp.rmsDbfs.toFixed(1)} dBFS · {selected.dsp.crestFactor.toFixed(2)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">Top XAI Driver</dt>
                    <dd className="font-medium text-[#2563EB] truncate max-w-[160px]">
                      {selected.explainability?.featureAttributions[0]?.feature ?? 'Measured Broadband'}
                    </dd>
                  </div>
                </dl>

                {selected.explainability && selected.explainability.hotspots.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-[#E2E8F0]">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-2">
                      Highlighted Hotspots ({selected.explainability.hotspots.length})
                    </p>
                    <div className="space-y-1.5">
                      {selected.explainability.hotspots.slice(0, 3).map((h) => (
                        <div
                          key={h.id}
                          className="rounded-md bg-[#F7F9FC] border border-[#E2E8F0] px-2.5 py-1.5 text-[11px] flex justify-between font-mono tabular-nums text-[#172033]"
                        >
                          <span>
                            {h.startSec.toFixed(2)}–{h.endSec.toFixed(2)}s
                          </span>
                          <span className="text-[#0D9488]">
                            {h.freqMinHz}–{h.freqMaxHz} Hz
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </ChartCard>
            )}

            <ChartCard
              title="Suggested Questions"
              subtitle="Click any prompt to query grounded metrics"
            >
              <div className="space-y-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => handleSend(q)}
                    disabled={loading}
                    className="w-full text-left rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2.5 text-xs text-[#172033] hover:border-[#2563EB] hover:bg-blue-50/40 transition-colors flex items-start gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{q}</span>
                  </button>
                ))}
              </div>
            </ChartCard>
          </div>

          {/* Right: Clean Conversational Workspace */}
          <div className="lg:col-span-8 rounded-lg border border-[#E2E8F0] bg-white flex flex-col min-h-[580px] max-h-[720px]">
            <div className="border-b border-[#E2E8F0] px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 border border-blue-100 text-[#2563EB]">
                  <Bot className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#172033]">ECHO ASSISTANT Workspace</h2>
                  <p className="text-[11px] text-[#64748B]">
                    Server-side Gemini reasoning · Non-diagnostic acoustic interpretation
                  </p>
                </div>
              </div>
              {selected && (
                <span className="hidden sm:inline font-mono text-[11px] text-[#0D9488] truncate max-w-[200px]">
                  {selected.fileName}
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F7F9FC]/50">
              {messages.length === 0 && (
                <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-2">
                  <p className="text-sm font-semibold text-[#172033]">
                    Ask questions about your active acoustic recording
                  </p>
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    Every prompt automatically includes the selected recording&apos;s DSP telemetry, MFCC coefficients, classification probabilities, Explainable AI hotspots, and non-diagnostic health score. Choose a suggested question on the left or type your own below.
                  </p>
                </div>
              )}

              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-lg px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-white border border-[#E2E8F0] text-[#172033]'
                    }`}
                  >
                    {msg.text}
                  </div>
                  <div className="mt-1.5 flex items-center gap-3 text-[11px] text-[#64748B]">
                    <span className="font-mono tabular-nums">
                      {msg.role === 'user' ? 'You' : 'ECHO ASSISTANT'} · {msg.timestamp}
                      {msg.groundedFile ? ` · ${msg.groundedFile}` : ''}
                    </span>
                    {msg.role === 'assistant' && (
                      <button
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="inline-flex items-center gap-1 text-[#2563EB] hover:underline cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="h-3 w-3 text-[#16A34A]" />
                            <span className="text-[#16A34A]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy Response</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-[#2563EB] font-medium">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Interpreting acoustic telemetry...</span>
                </div>
              )}

              {error && <ErrorState message={error} onDismiss={() => setError(null)} />}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="border-t border-[#E2E8F0] bg-white p-4 flex items-center gap-2.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about spectral centroid, anomaly score, frequency bands, or maintenance guidance..."
                className="flex-1 rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#172033] placeholder-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
