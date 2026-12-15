import React from 'react';
import {
  Activity,
  ArrowRight,
  AudioWaveform,
  CheckCircle2,
  Cpu,
  FileText,
  Layers,
  Mic,
  ShieldCheck,
} from 'lucide-react';

interface LandingPageProps {
  onLaunchStudio: () => void;
  onOpenAuth: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onLaunchStudio, onOpenAuth }) => {
  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#172033] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#14233D] whitespace-nowrap shrink-0"
          >
            ECHOSENSE AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#64748B]">
            <a href="#platform" className="hover:text-[#172033] transition-colors whitespace-nowrap shrink-0">
              Platform
            </a>
            <a href="#capabilities" className="hover:text-[#172033] transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#architecture" className="hover:text-[#172033] transition-colors whitespace-nowrap shrink-0">
              Architecture
            </a>
            <button
              onClick={onOpenAuth}
              className="hover:text-[#172033] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              onClick={onLaunchStudio}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Launch Studio</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="mx-auto max-w-7xl px-6 pt-14 pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
              <p className="text-xs font-mono uppercase tracking-wider text-[#0D9488] font-semibold">
                Enterprise Acoustic Intelligence · Software-Only DSP &amp; Explainable AI
              </p>
              <h1
                className="font-display font-semibold tracking-tight text-[#172033] leading-[1.12]"
                style={{ fontSize: 'clamp(2rem, 3.6vw, 3rem)', textWrap: 'balance' }}
              >
                Analyze sound, explain spectral anomalies, and monitor acoustic health
              </h1>
              <p className="text-base text-[#64748B] leading-relaxed max-w-xl">
                ECHOSENSE AI transforms raw WAV, MP3, FLAC, and live microphone audio into
                verifiable digital signal measurements, explainable spectrogram saliency maps,
                virtual digital twin baselines, and engineering-ready PDF reports.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  onClick={onLaunchStudio}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer"
                >
                  <span>Open Command Center</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  onClick={onOpenAuth}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-medium text-[#172033] hover:border-[#CBD5E1] hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <span>Engineer Sign In</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[320px] overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#14233D]">
                <img
                  src="/src/assets/images/hero_acoustic_chamber_1797344584743.jpg"
                  alt="Acoustic testing chamber and precision waveform analysis environment"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#14233D]/90 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-white">
                  <span>Radix-2 FFT · 32-Band Mel · 13 MFCCs</span>
                  <span className="text-[#5EEAD4]">Explainable AI + Digital Twin Telemetry</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Metric Summary */}
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
              <p className="text-xs font-medium text-[#64748B]">Signal Processing Engine</p>
              <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#172033]">
                8 Core DSP Metrics
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                RMS, ZCR, Centroid, Bandwidth, Rolloff, Flatness, Mel, MFCC
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
              <p className="text-xs font-medium text-[#64748B]">Explainable AI &amp; Events</p>
              <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#172033]">
                Saliency + Timeline
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Spectrogram anomaly hotspots and event segmentation
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
              <p className="text-xs font-medium text-[#64748B]">Acoustic Digital Twin</p>
              <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#172033]">
                Drift &amp; Health Score
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Virtual asset baselines and historical stability tracking
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
              <p className="text-xs font-medium text-[#64748B]">Source Separation &amp; AI</p>
              <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#172033]">
                Denoise + Ask Audio
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Spectral noise gate, 3-band isolation &amp; Gemini assistant
              </p>
            </div>
          </div>
        </section>

        {/* Platform Modules */}
        <section id="platform" className="border-t border-[#E2E8F0] bg-white py-14">
          <div className="mx-auto max-w-7xl px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-semibold text-[#172033]">
                Complete acoustic intelligence workflow
              </h2>
              <p className="mt-2 text-sm text-[#64748B] leading-relaxed">
                Designed for engineering evaluations and enterprise acoustic diagnostics. Every
                measurement is computed directly from audio waveforms with honest simulation labels.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] overflow-hidden">
                <div className="h-44 overflow-hidden border-b border-[#E2E8F0]">
                  <img
                    src="/src/assets/images/spectrograph_studio_1797344586911.jpg"
                    alt="Acoustic frequency spectrum and waveform workstation"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-5 space-y-2">
                  <div className="flex items-center gap-2 text-[#2563EB] text-xs font-semibold">
                    <AudioWaveform className="h-4 w-4" />
                    <span>01. Studio &amp; Noise Reduction</span>
                  </div>
                  <h3 className="text-base font-semibold text-[#172033]">
                    Signal extraction &amp; band separation
                  </h3>
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    Decode WAV, MP3, or FLAC audio, apply spectral-subtraction noise reduction,
                    isolate low/mid/high frequency stems, and inspect sound event timelines.
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] overflow-hidden">
                <div className="h-44 overflow-hidden border-b border-[#E2E8F0]">
                  <img
                    src="/src/assets/images/industrial_turbine_diag_1797344586180.jpg"
                    alt="Precision turbine rotor and bearing housing assembly"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-5 space-y-2">
                  <div className="flex items-center gap-2 text-[#0D9488] text-xs font-semibold">
                    <Layers className="h-4 w-4" />
                    <span>02. Explainable AI &amp; Digital Twins</span>
                  </div>
                  <h3 className="text-base font-semibold text-[#172033]">
                    Spectrogram saliency &amp; drift tracking
                  </h3>
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    Highlight exact time-frequency hotspots on Mel spectrograms, match similar
                    recordings via MFCC cosine similarity, and track acoustic health over time.
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-5 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-[#2563EB] text-xs font-semibold">
                    <FileText className="h-4 w-4" />
                    <span>03. Monitoring, Drift &amp; Reports</span>
                  </div>
                  <h3 className="text-base font-semibold text-[#172033]">
                    Live Web Audio, Model Drift &amp; Ask Audio
                  </h3>
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    Monitor browser microphones with explicit consent, inspect model confidence and
                    feature drift, generate inspection recommendations, and export PDF reports.
                  </p>
                  <ul className="space-y-2 pt-2 text-xs text-[#172033]">
                    <li className="flex items-center gap-2">
                      <Mic className="h-3.5 w-3.5 text-[#2563EB]" />
                      <span>Consent-gated live waveform &amp; FFT monitor</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Cpu className="h-3.5 w-3.5 text-[#0D9488]" />
                      <span>Leave-one-out k-NN validation &amp; drift metrics</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" />
                      <span>Grounded Gemini AI technical interpretations</span>
                    </li>
                  </ul>
                </div>

                <button
                  onClick={onLaunchStudio}
                  className="mt-5 w-full rounded-lg bg-[#14233D] py-2.5 text-xs font-semibold text-white hover:bg-[#1E3358] transition-colors cursor-pointer"
                >
                  Launch Analysis Workspace
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Architecture & Engineering Integrity */}
        <section id="capabilities" className="border-t border-[#E2E8F0] py-14">
          <div id="architecture" className="mx-auto max-w-7xl px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-3">
              <h2 className="font-display text-2xl font-semibold text-[#172033]">
                Scientific transparency by design
              </h2>
              <p className="text-sm text-[#64748B] leading-relaxed">
                Every classification, health score, and anomaly hotspot traces back to extracted
                acoustic metrics. Simulated reference profiles are explicitly labeled and never
                presented as certified physical equipment diagnoses.
              </p>
              <div className="pt-2 flex items-center gap-2 text-xs font-medium text-[#16A34A]">
                <CheckCircle2 className="h-4 w-4" />
                <span>Includes standalone Python FastAPI &amp; PostgreSQL blueprint</span>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
                <h3 className="text-sm font-semibold text-[#172033]">Light Enterprise Workspace</h3>
                <p className="mt-1 text-xs text-[#64748B] leading-relaxed">
                  High-legibility React + TypeScript + Recharts interface with deep navy navigation
                  and tabular telemetry alignment.
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
                <h3 className="text-sm font-semibold text-[#172033]">Full-Stack Express &amp; Gemini</h3>
                <p className="mt-1 text-xs text-[#64748B] leading-relaxed">
                  REST endpoints for audio upload, similarity matching, digital twins, drift
                  tracking, and server-side Gemini AI explanations.
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
                <h3 className="text-sm font-semibold text-[#172033]">Modular ML Readiness</h3>
                <p className="mt-1 text-xs text-[#64748B] leading-relaxed">
                  Combine transparent DSP baselines with user-labeled k-NN adaptation or deploy the
                  included Python Librosa / Scikit-learn microservice.
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
                <h3 className="text-sm font-semibold text-[#172033]">Exportable Documentation</h3>
                <p className="mt-1 text-xs text-[#64748B] leading-relaxed">
                  Printable inspection reports and downloadable PDF documents containing waveform
                  snapshots, DSP tables, and model limitations.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white py-6 px-6">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <span>ECHOSENSE AI · Enterprise Acoustic Intelligence Platform</span>
          <span>Acoustic anomaly detection &amp; health scores indicate signal patterns, not physical diagnoses</span>
        </div>
      </footer>
    </div>
  );
};
