import React, { useState } from 'react';
import { Layers, Save, Server } from 'lucide-react';
import { api } from '../services/api';
import {
  ChartCard,
  ErrorState,
  StatusBadge,
} from '../components/ui/EnterprisePrimitives';
import type { DspSettings, UserProfile } from '../types/acoustic';

interface SettingsPageProps {
  user: UserProfile | null;
  settings: DspSettings;
  onUpdateSettings: (next: DspSettings) => void;
  onUserUpdated: (user: UserProfile) => void;
  onOpenAuth: () => void;
}

const API_ENDPOINTS = [
  ['POST /api/audio/upload', 'Multipart WAV/MP3/FLAC validation & WAV server PCM parsing'],
  ['POST /api/audio/analyze', 'Run classification, anomaly scan, XAI, health score & persist'],
  ['GET /api/audio/similarity/:id', 'Compute MFCC cosine + spectral band similarity neighbors'],
  ['GET/POST/DELETE /api/twins', 'Manage Acoustic Digital Twin baselines & recording bindings'],
  ['GET /api/models/drift', 'Measure validation accuracy & spectral centroid/RMS drift'],
  ['POST /api/audio/compare', 'Compare two recordings with MFCC cosine similarity'],
  ['POST /api/audio/monitor', 'Record explicitly saved live Web Audio monitoring snapshot'],
  ['GET /api/analysis/history', 'Retrieve persisted acoustic analysis history'],
  ['POST /api/echo-assistant', 'Grounded Ask Your Audio reasoning via Gemini API'],
  ['GET /api/dashboard/statistics', 'Aggregate metrics, timelines, and class counts'],
];

const FUTURE_ROADMAP = [
  {
    title: 'Multi-Week Predictive Forecasting',
    detail:
      'Longitudinal degradation curves linking historical drift to scheduled inspection windows (Planned Extension).',
  },
  {
    title: 'Edge AI & ONNX Runtime Workers',
    detail:
      'Concurrent multi-channel audio ingestion with hardware-accelerated inference workers (Planned Extension).',
  },
  {
    title: 'Industrial Telemetry & Mobile Sync',
    detail:
      'MQTT acoustic event streams, multilingual PDF summaries, and mobile field companion sync (Planned Extension).',
  },
];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  user,
  settings,
  onUpdateSettings,
  onUserUpdated,
  onOpenAuth,
}) => {
  const [name, setName] = useState(user?.name ?? '');
  const [role, setRole] = useState(user?.role ?? '');
  const [organization, setOrganization] = useState(user?.organization ?? '');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await api.updateProfile({ name, role, organization });
      onUserUpdated(res.user);
      setStatusMsg('Profile settings saved.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172033]">
          Settings &amp; User Profile
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Configure DSP processing parameters, user account profile, microphone privacy controls, and inspect API architecture.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Profile Card */}
        <div className="lg:col-span-6">
          <ChartCard
            title={user ? user.name : 'Unauthenticated Session'}
            subtitle={
              user ? `${user.email} · ${user.organization}` : 'Sign in to sync profile settings'
            }
          >
            <div className="flex items-center gap-4 mb-5">
              <img
                src="/src/assets/images/avatar_acoustic_engineer_1797344585717.jpg"
                alt="Acoustic systems engineer profile portrait"
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-full object-cover border border-[#E2E8F0]"
              />
              <div>
                <StatusBadge
                  label={user ? 'Authenticated Session' : 'Guest View'}
                  tone={user ? 'success' : 'neutral'}
                  compact
                />
                <p className="mt-1 text-xs text-[#64748B]">
                  {user ? user.role : 'Sign in to customize workspace identity'}
                </p>
              </div>
            </div>

            {user ? (
              <form onSubmit={handleSaveProfile} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#172033] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172033] mb-1">
                    Engineering Role
                  </label>
                  <input
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172033] mb-1">
                    Organization
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                  />
                </div>

                {statusMsg && <StatusBadge label={statusMsg} tone="success" compact />}
                {errorMsg && <ErrorState message={errorMsg} onDismiss={() => setErrorMsg(null)} />}

                <div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-4 w-4" />
                    <span>{saving ? 'Saving...' : 'Save Profile'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <button
                onClick={onOpenAuth}
                className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                Sign In or Create Account
              </button>
            )}
          </ChartCard>
        </div>

        {/* DSP & Privacy Settings */}
        <div className="lg:col-span-6">
          <ChartCard
            title="Signal Processing & Privacy Controls"
            subtitle="Persisted locally in your browser workspace"
          >
            <div className="space-y-4 text-xs">
              <div>
                <label className="block text-[#172033] font-semibold mb-1.5">
                  STFT Window Length (FFT Size)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {([1024, 2048] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, fftSize: sz })}
                      className={`rounded-lg border py-2 font-mono font-medium transition-colors cursor-pointer ${
                        settings.fftSize === sz
                          ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                          : 'border-[#E2E8F0] bg-[#F7F9FC] text-[#64748B] hover:text-[#172033]'
                      }`}
                    >
                      {sz} samples
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[#172033] font-semibold mb-1">
                  <span>Temporal Anomaly Sensitivity (MAD Z-Threshold)</span>
                  <span className="font-mono tabular-nums text-[#2563EB]">
                    {settings.anomalyThresholdSigma.toFixed(1)} σ
                  </span>
                </div>
                <input
                  type="range"
                  min={1.5}
                  max={4.0}
                  step={0.1}
                  value={settings.anomalyThresholdSigma}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      anomalyThresholdSigma: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#2563EB]"
                />
                <p className="text-[11px] text-[#64748B] mt-1">
                  Lower sigma values flag subtler transient fluctuations; higher values isolate pronounced impulses.
                </p>
              </div>

              <label className="flex items-start gap-3 rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.saveLiveCapturesLocallyOnly}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      saveLiveCapturesLocallyOnly: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-4 w-4 accent-[#2563EB]"
                />
                <div>
                  <p className="font-semibold text-[#172033]">
                    Keep Live Microphone Audio Browser-Only
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">
                    When enabled, &quot;Save 2s Snapshot&quot; in Live Monitoring is locked so microphone windows never leave browser memory.
                  </p>
                </div>
              </label>
            </div>
          </ChartCard>
        </div>
      </div>

      {/* API Documentation & Future Roadmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <ChartCard
            title="REST API Architecture & FastAPI Blueprint"
            subtitle="Production Express endpoints & modular Python reference"
            action={<Server className="h-4 w-4 text-[#2563EB]" />}
          >
            <div className="divide-y divide-[#E2E8F0] text-xs">
              {API_ENDPOINTS.map(([route, desc]) => (
                <div
                  key={route}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                >
                  <code className="font-mono text-[#2563EB] font-medium">{route}</code>
                  <span className="text-[#64748B]">{desc}</span>
                </div>
              ))}
            </div>
          </ChartCard>
        </div>

        <div className="lg:col-span-5">
          <ChartCard
            title="Future Extension Architecture"
            subtitle="Scoped modular extensions (not simulated as active)"
            action={<Layers className="h-4 w-4 text-[#0D9488]" />}
          >
            <div className="space-y-3">
              {FUTURE_ROADMAP.map((item) => (
                <div
                  key={item.title}
                  className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3"
                >
                  <p className="text-xs font-semibold text-[#172033]">{item.title}</p>
                  <p className="mt-1 text-[11px] text-[#64748B] leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>
          </ChartCard>
        </div>
      </div>
    </div>
  );
};
