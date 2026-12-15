import React, { useState } from 'react';
import { Bot, Send, Sparkles, X, AlertCircle, Loader2 } from 'lucide-react';
import { api } from '../services/api';
import type { AnalysisRecord } from '../types/acoustic';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

interface EchoAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeRecord: AnalysisRecord | null;
  comparisonContext?: unknown;
}

const SUGGESTED_PROMPTS = [
  'Explain the spectral centroid, bandwidth, and MFCC measurements for this recording.',
  'Why did the anomaly detector assign this score and what do the flagged segments mean?',
  'Summarize this acoustic analysis in plain engineering language for a maintenance report.',
  'How reliable is the current classification confidence and what are the limitations?',
];

export const EchoAssistantDrawer: React.FC<EchoAssistantDrawerProps> = ({
  isOpen,
  onClose,
  activeRecord,
  comparisonContext,
}) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const buildGroundedContext = () => {
    if (!activeRecord) return null;
    return {
      fileName: activeRecord.fileName,
      sourceType: activeRecord.sourceType,
      durationSec: activeRecord.dsp.durationSec,
      sampleRate: activeRecord.dsp.sampleRate,
      rmsDbfs: activeRecord.dsp.rmsDbfs,
      rmsMean: activeRecord.dsp.rmsMean,
      crestFactor: activeRecord.dsp.crestFactor,
      zcrMean: activeRecord.dsp.zcrMean,
      spectralCentroidHz: activeRecord.dsp.spectralCentroidHz,
      spectralBandwidthHz: activeRecord.dsp.spectralBandwidthHz,
      spectralRolloffHz: activeRecord.dsp.spectralRolloffHz,
      spectralFlatness: activeRecord.dsp.spectralFlatness,
      mfccMean: activeRecord.dsp.mfccMean,
      frequencyBands: activeRecord.dsp.frequencyBands,
      healthScore: activeRecord.healthScore,
      classification: {
        predictedCategory: activeRecord.classification.predictedCategory,
        confidence: activeRecord.classification.confidence,
        alternatives: activeRecord.classification.alternatives,
        modelName: activeRecord.classification.modelName,
        rationale: activeRecord.classification.rationale,
      },
      anomaly: activeRecord.anomaly,
      explainability: activeRecord.explainability,
    };
  };

  const handleSend = async (promptText?: string) => {
    const query = (promptText ?? input).trim();
    if (!query || loading) return;

    const userMsg: Message = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!promptText) setInput('');
    setLoading(true);
    setError(null);

    try {
      const res = await api.askEchoAssistant({
        message: query,
        analysisContext: buildGroundedContext(),
        comparisonContext: comparisonContext ?? null,
      });

      const assistantMsg: Message = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        text: res.reply,
        timestamp: new Date(res.timestamp).toLocaleTimeString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to contact ECHO ASSISTANT.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[#E2E8F0] bg-white text-[#172033] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 border border-blue-100 text-[#2563EB]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#172033]">ECHO ASSISTANT</h2>
              <p className="text-xs text-[#64748B]">
                Grounded acoustic interpretation · Gemini server integration
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close ECHO ASSISTANT"
            className="rounded-lg p-2 text-[#64748B] hover:bg-[#F7F9FC] hover:text-[#172033] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Active Context Banner */}
        <div className="border-b border-[#E2E8F0] bg-[#F7F9FC] px-5 py-3 text-xs">
          {activeRecord ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="truncate text-[#64748B]">
                Context: <span className="font-semibold text-[#2563EB]">{activeRecord.fileName}</span>
              </div>
              <div className="font-mono tabular-nums text-[#172033]">
                {activeRecord.classification.predictedCategory} · Score{' '}
                {activeRecord.anomaly.anomalyScore.toFixed(2)}
              </div>
            </div>
          ) : (
            <p className="text-[#64748B]">
              No active recording selected. Open a recording in Studio or History to ground answers in real measurements.
            </p>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 bg-[#F7F9FC]/40">
          {messages.length === 0 && (
            <div className="space-y-4">
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 text-sm text-[#172033] leading-relaxed">
                Ask ECHO ASSISTANT to interpret DSP metrics, explain anomaly score deviations, compare two recordings, or draft an engineering summary based strictly on measured telemetry.
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#64748B]">Suggested questions</p>
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => handleSend(prompt)}
                    className="w-full text-left rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs text-[#172033] hover:border-[#2563EB] hover:bg-blue-50/40 transition-colors flex items-start gap-2.5 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                    <span>{prompt}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-lg px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-white border border-[#E2E8F0] text-[#172033]'
                }`}
              >
                {msg.text}
              </div>
              <span className="mt-1 text-[11px] font-mono tabular-nums text-[#64748B]">
                {msg.role === 'user' ? 'You' : 'ECHO ASSISTANT'} · {msg.timestamp}
              </span>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#2563EB] font-medium">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Analyzing acoustic measurements...</span>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#DC2626] flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="border-t border-[#E2E8F0] bg-white p-4 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about frequencies, MFCCs, anomaly score..."
            className="flex-1 rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3.5 py-2.5 text-sm text-[#172033] placeholder-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            <span>Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
};
