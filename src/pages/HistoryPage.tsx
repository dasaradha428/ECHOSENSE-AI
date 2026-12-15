import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Download, FileDown, Trash2 } from 'lucide-react';
import { SOUND_CATEGORIES } from '../utils/mlEngine';
import { exportAnalysisReportPdf } from '../utils/pdfReport';
import {
  DataTable,
  EmptyState,
  FilterPanel,
  StatusBadge,
} from '../components/ui/EnterprisePrimitives';
import type { AnalysisRecord } from '../types/acoustic';
import type { WorkspacePage } from '../components/layout/Sidebar';

interface HistoryPageProps {
  records: AnalysisRecord[];
  onInspect: (rec: AnalysisRecord) => void;
  onDelete: (id: string) => Promise<void>;
  onNavigate: (page: WorkspacePage) => void;
}

export const HistoryPage: React.FC<HistoryPageProps> = ({
  records,
  onInspect,
  onDelete,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [anomalyFilter, setAnomalyFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return records.filter((r) => {
      const matchesSearch =
        !search.trim() ||
        r.fileName.toLowerCase().includes(search.toLowerCase()) ||
        r.classification.predictedCategory.toLowerCase().includes(search.toLowerCase());
      const matchesCategory =
        categoryFilter === 'All' || r.classification.predictedCategory === categoryFilter;
      const matchesAnomaly =
        anomalyFilter === 'All' || r.anomaly.classification === anomalyFilter;
      const matchesDate = !dateFilter || r.createdAt.slice(0, 10) === dateFilter;
      return matchesSearch && matchesCategory && matchesAnomaly && matchesDate;
    });
  }, [records, search, categoryFilter, anomalyFilter, dateFilter]);

  const handleExportJson = (rec: AnalysisRecord) => {
    const blob = new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rec.fileName.replace(/\.[^/.]+$/, '')}_analysis.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">Analysis History</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Search, filter, inspect, export, or remove persisted acoustic analysis records.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-[#64748B]">
          Showing {filtered.length} of {records.length} record(s)
        </span>
      </div>

      <FilterPanel
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search filename or sound class..."
      >
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by sound category"
          className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
        >
          <option value="All">All Sound Categories</option>
          {SOUND_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={anomalyFilter}
          onChange={(e) => setAnomalyFilter(e.target.value)}
          aria-label="Filter by anomaly state"
          className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
        >
          <option value="All">All Anomaly States</option>
          <option value="Normal">Normal</option>
          <option value="Unusual">Unusual</option>
          <option value="Unknown">Unknown</option>
        </select>

        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          aria-label="Filter by analysis date"
          className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-2 text-xs text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
        />
      </FilterPanel>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching analysis records"
          description="Adjust your search filters or upload a new recording in Audio Intelligence Studio."
          actionLabel="Open Audio Studio"
          onAction={() => onNavigate('studio')}
        />
      ) : (
        <DataTable
          headers={[
            { label: 'Recording & Origin' },
            { label: 'Predicted Class' },
            { label: 'Duration', align: 'right' },
            { label: 'Health', align: 'right' },
            { label: 'Status' },
            { label: 'Actions', align: 'right' },
          ]}
        >
          {filtered.map((rec) => (
            <tr key={rec.id} className="hover:bg-[#F7F9FC] transition-colors">
              <td className="px-4 py-3">
                <div className="font-medium text-[#172033]">{rec.fileName}</div>
                <div className="text-[11px] text-[#64748B] font-mono tabular-nums">
                  {rec.sourceType === 'sample_reference'
                    ? 'Sample Ref'
                    : rec.sourceType === 'live_capture'
                      ? 'Live Capture'
                      : 'User Upload'}{' '}
                  · {new Date(rec.createdAt).toLocaleString()}
                </div>
              </td>
              <td className="px-4 py-3 text-[#172033]">
                <span className="font-medium">{rec.classification.predictedCategory}</span>
                <span className="ml-1.5 font-mono tabular-nums text-[#64748B]">
                  ({(rec.classification.confidence * 100).toFixed(0)}%)
                </span>
              </td>
              <td className="px-4 py-3 text-right font-mono tabular-nums text-[#172033]">
                {rec.dsp.durationSec.toFixed(2)}s
              </td>
              <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0D9488]">
                {rec.healthScore ?? '—'}
              </td>
              <td className="px-4 py-3">
                <StatusBadge
                  label={`${rec.anomaly.classification} (${rec.anomaly.anomalyScore.toFixed(2)})`}
                  tone={
                    rec.anomaly.classification === 'Unusual'
                      ? rec.anomaly.severity === 'Elevated'
                        ? 'error'
                        : 'warning'
                      : rec.anomaly.classification === 'Unknown'
                        ? 'neutral'
                        : 'success'
                  }
                  compact
                />
              </td>
              <td className="px-4 py-3 text-right">
                <div className="inline-flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      onInspect(rec);
                      onNavigate('studio');
                    }}
                    title="Open in Studio"
                    className="rounded p-1.5 text-[#2563EB] hover:bg-blue-50 transition-colors cursor-pointer"
                  >
                    <ArrowUpRight className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => exportAnalysisReportPdf(rec)}
                    title="Download PDF Report"
                    className="rounded p-1.5 text-[#0D9488] hover:bg-teal-50 transition-colors cursor-pointer"
                  >
                    <FileDown className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleExportJson(rec)}
                    title="Export JSON"
                    className="rounded p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#172033] transition-colors cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  <button
                    disabled={deletingId === rec.id}
                    onClick={async () => {
                      setDeletingId(rec.id);
                      await onDelete(rec.id);
                      setDeletingId(null);
                    }}
                    title="Delete Record"
                    className="rounded p-1.5 text-[#DC2626] hover:bg-red-50 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </div>
  );
};
