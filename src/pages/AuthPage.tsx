import React, { useState } from 'react';
import { ArrowLeft, Lock, Mail, User, Building2, Loader2, AlertCircle, AudioWaveform } from 'lucide-react';
import { api } from '../services/api';
import type { UserProfile } from '../types/acoustic';

interface AuthPageProps {
  onSuccess: (token: string, user: UserProfile) => void;
  onBack: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ onSuccess, onBack }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organization, setOrganization] = useState('ECHOSENSE Lab');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.login({ email, password });
        onSuccess(res.token, res.user);
      } else {
        const res = await api.register({ name, email, password, organization });
        onSuccess(res.token, res.user);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGuestAccess = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.loginGuest();
      onSuccess(res.token, res.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to start guest session.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#172033] flex flex-col justify-center px-6 py-12">
      <div className="mx-auto w-full max-w-md space-y-5">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#64748B] hover:text-[#172033] transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Overview</span>
        </button>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-7 shadow-xs space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#14233D] text-white">
              <AudioWaveform className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#0D9488] font-semibold">
                ECHOSENSE AI
              </p>
              <h1 className="font-display text-xl font-semibold text-[#172033]">
                {mode === 'login' ? 'Sign in to workspace' : 'Create engineer account'}
              </h1>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#F7F9FC] p-1 border border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-white text-[#172033] shadow-xs' : 'text-[#64748B] hover:text-[#172033]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'register' ? 'bg-white text-[#172033] shadow-xs' : 'text-[#64748B] hover:text-[#172033]'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626] flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#172033] mb-1.5">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Dr. Elena Rostova"
                      className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] pl-9 pr-3 py-2 text-sm text-[#172033] placeholder-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172033] mb-1.5">Organization</label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
                    <input
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="Acoustic Diagnostics Lab"
                      className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] pl-9 pr-3 py-2 text-sm text-[#172033] placeholder-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#172033] mb-1.5">Work Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="engineer@organization.com"
                  className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] pl-9 pr-3 py-2 text-sm text-[#172033] placeholder-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172033] mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] pl-9 pr-3 py-2 text-sm text-[#172033] placeholder-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
            </button>
          </form>

          <div className="border-t border-[#E2E8F0] pt-4">
            <button
              type="button"
              onClick={handleGuestAccess}
              disabled={loading}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] py-2.5 text-xs font-medium text-[#172033] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Continue with Evaluation Workspace (Guest Engineer)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
