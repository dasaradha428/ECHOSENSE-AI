import React, { useState } from 'react';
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
import { Layers, Plus, Trash2, Link2, ShieldAlert } from 'lucide-react';
import { api } from '../services/api';
import {
  ChartCard,
  ErrorState,
  MetricCard,
  StatusBadge,
} from '../components/ui/EnterprisePrimitives';
import type { AnalysisRecord, DigitalTwinEquipment } from '../types/acoustic';

interface DigitalTwinPageProps {
  twins: DigitalTwinEquipment[];
  historyRecords: AnalysisRecord[];
  onRefresh: () => Promise<void>;
}

export const DigitalTwinPage: React.FC<DigitalTwinPageProps> = ({
  twins,
  historyRecords,
  onRefresh,
}) => {
  const [selectedTwinId, setSelectedTwinId] = useState<string>(twins[0]?.id ?? '');
  const [bindRecordId, setBindRecordId] = useState<string>(historyRecords[0]?.id ?? '');
  const [setAsReference, setSetAsReference] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newType, setNewType] = useState('Rotary Machinery');
  const [newLocation, setNewLocation] = useState('Bay 4 · West Wing');
  const [newRefId, setNewRefId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedTwin = twins.find((t) => t.id === selectedTwinId) ?? twins[0] ?? null;
  const boundRecord =
    historyRecords.find((r) => r.id === selectedTwin?.currentRecordId) ?? historyRecords[0] ?? null;

  const handleBind = async () => {
    if (!selectedTwin || !bindRecordId) return;
    setBusy(true);
    setError(null);
    try {
      await api.bindTwinRecording(selectedTwin.id, bindRecordId, setAsReference);
      setSetAsReference(false);
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to bind recording to twin.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTwin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await api.createDigitalTwin({
        name: newName,
        assetCode: newCode,
        equipmentType: newType,
        location: newLocation,
        referenceRecordId: newRefId || undefined,
      });
      setSelectedTwinId(created.id);
      setShowCreateForm(false);
      setNewName('');
      setNewCode('');
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to create virtual twin.');
    } finally {
      setBusy(false);
    }
  };

  const signatureComparisonData =
    selectedTwin && boundRecord
      ? [
          {
            metric: 'Centroid (÷10 Hz)',
            reference: Number((selectedTwin.referenceProfile.centroidHz / 10).toFixed(1)),
            current: Number((boundRecord.dsp.spectralCentroidHz / 10).toFixed(1)),
          },
          {
            metric: 'Bandwidth (÷10 Hz)',
            reference: Number((selectedTwin.referenceProfile.bandwidthHz / 10).toFixed(1)),
            current: Number((boundRecord.dsp.spectralBandwidthHz / 10).toFixed(1)),
          },
          {
            metric: 'Crest Factor (×10)',
            reference: Number((selectedTwin.referenceProfile.crestFactor * 10).toFixed(1)),
            current: Number((boundRecord.dsp.crestFactor * 10).toFixed(1)),
          },
          {
            metric: 'Abs dBFS',
            reference: Number(Math.abs(selectedTwin.referenceProfile.rmsDbfs).toFixed(1)),
            current: Number(Math.abs(boundRecord.dsp.rmsDbfs).toFixed(1)),
          },
        ]
      : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] font-semibold text-[#172033]">
            Acoustic Digital Twin &amp; Multi-Machine Monitoring
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Compare real uploaded recordings against virtual equipment reference acoustic signatures and track drift over time.
          </p>
        </div>
        <button
          onClick={() => setShowCreateForm((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>New Virtual Equipment Twin</span>
        </button>
      </div>

      {/* Simulation vs Real Recording Notice */}
      <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-4 flex items-start gap-3 text-xs text-[#172033]">
        <ShieldAlert className="h-5 w-5 text-[#2563EB] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <span className="font-semibold">Reference Transparency: </span>
          Virtual twins marked <span className="font-semibold">Simulated Reference Profile</span> use synthesized acoustic baselines until calibrated with your own uploaded recording. Acoustic Digital Twin scores track signal drift, not confirmed physical wear.
        </p>
      </div>

      {error && <ErrorState message={error} onDismiss={() => setError(null)} />}

      {/* Create New Twin Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateTwin}
          className="rounded-lg border border-[#E2E8F0] bg-white p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Equipment Name</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Cooling Blower B-12"
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Asset Code</label>
            <input
              type="text"
              required
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="BLW-B12"
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Location</label>
            <input
              type="text"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">
              Calibrate From Recording
            </label>
            <select
              value={newRefId}
              onChange={(e) => setNewRefId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033]"
            >
              <option value="">Simulated Baseline</option>
              {historyRecords.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.fileName}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F766E] cursor-pointer"
          >
            Create Twin
          </button>
        </form>
      )}

      {/* Multi-Machine Fleet Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {twins.map((twin) => {
          const active = selectedTwin?.id === twin.id;
          return (
            <div
              key={twin.id}
              onClick={() => setSelectedTwinId(twin.id)}
              className={`rounded-lg border p-5 cursor-pointer transition-all ${
                active
                  ? 'border-[#2563EB] bg-white shadow-xs'
                  : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] font-semibold text-[#64748B]">
                    {twin.assetCode} · {twin.location}
                  </span>
                  <h2 className="mt-1 text-base font-semibold text-[#172033]">{twin.name}</h2>
                </div>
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

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E2E8F0] pt-3 text-xs">
                <div>
                  <p className="text-[#64748B]">Health Score</p>
                  <p className="font-mono tabular-nums text-lg font-bold text-[#172033]">
                    {twin.healthScore}/100
                  </p>
                </div>
                <div>
                  <p className="text-[#64748B]">Acoustic Drift</p>
                  <p className="font-mono tabular-nums text-lg font-bold text-[#0D9488]">
                    {(twin.driftScore * 100).toFixed(0)}%
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-[11px] text-[#64748B]">
                <span>
                  {twin.referenceSource === 'simulated_profile'
                    ? 'Simulated Reference Profile'
                    : `Calibrated: ${twin.referenceFileName ?? 'User Audio'}`}
                </span>
                {twins.length > 1 && (
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      await api.deleteDigitalTwin(twin.id);
                      await onRefresh();
                    }}
                    title="Delete Twin"
                    className="p-1 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Digital Twin Inspection */}
      {selectedTwin && (
        <div className="space-y-6">
          {/* Bind Recording Toolbar */}
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[#172033]">
                Bind Recording to {selectedTwin.name} ({selectedTwin.assetCode})
              </h3>
              <p className="text-xs text-[#64748B]">
                Evaluate a new recording against this equipment&apos;s reference acoustic signature or recalibrate the reference baseline.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={bindRecordId}
                onChange={(e) => setBindRecordId(e.target.value)}
                className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033]"
              >
                {historyRecords.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fileName} ({r.classification.predictedCategory})
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs text-[#64748B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={setAsReference}
                  onChange={(e) => setSetAsReference(e.target.checked)}
                  className="h-4 w-4 accent-[#2563EB]"
                />
                <span>Set as new healthy reference</span>
              </label>
              <button
                onClick={handleBind}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
              >
                <Link2 className="h-4 w-4" />
                <span>Evaluate Against Twin</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <MetricCard
              title="Reference Centroid"
              value={`${selectedTwin.referenceProfile.centroidHz.toFixed(0)} Hz`}
              description={`RMS ${selectedTwin.referenceProfile.rmsDbfs.toFixed(1)} dBFS`}
              icon={Layers}
              tone="blue"
            />
            <MetricCard
              title="Current Health Score"
              value={`${selectedTwin.healthScore}/100`}
              description={`Drift index ${(selectedTwin.driftScore * 100).toFixed(1)}%`}
              icon={Layers}
              tone={selectedTwin.healthScore >= 70 ? 'green' : 'amber'}
            />
            <MetricCard
              title="Evaluated Snapshots"
              value={selectedTwin.history.length}
              description={
                selectedTwin.referenceSource === 'calibrated_recording'
                  ? 'User-calibrated baseline'
                  : 'Simulated baseline profile'
              }
              icon={Layers}
              tone="teal"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ChartCard
              title="Reference vs. Current Acoustic Signature"
              subtitle={
                boundRecord
                  ? `Comparing baseline against ${boundRecord.fileName}`
                  : 'Bind a recording to compare'
              }
            >
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={signatureComparisonData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="metric" stroke="#64748B" tick={{ fontSize: 11 }} />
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
                    <Bar dataKey="reference" name="Reference Baseline" fill="#2563EB" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="current" name="Current Recording" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="Twin Health & Anomaly Trend"
              subtitle="Historical health score and drift evolution across bound recordings"
            >
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={selectedTwin.history.map((h, i) => ({
                      idx: `#${i + 1}`,
                      health: h.healthScore,
                      driftPct: Math.round(h.driftScore * 100),
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="idx" stroke="#64748B" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} stroke="#64748B" tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line type="monotone" dataKey="health" name="Health Score" stroke="#16A34A" strokeWidth={2} />
                    <Line type="monotone" dataKey="driftPct" name="Acoustic Drift %" stroke="#D97706" strokeWidth={2} />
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
