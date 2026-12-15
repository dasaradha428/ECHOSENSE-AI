import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Info,
  Search,
  X,
} from 'lucide-react';

export interface MetricCardProps {
  title: string;
  value: string | number;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  trend?: string;
  tone?: 'blue' | 'teal' | 'green' | 'amber' | 'red' | 'slate';
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  description,
  icon: Icon,
  trend,
  tone = 'blue',
}) => {
  const iconToneMap: Record<NonNullable<MetricCardProps['tone']>, string> = {
    blue: 'bg-blue-50 text-[#2563EB] border-blue-100',
    teal: 'bg-teal-50 text-[#0D9488] border-teal-100',
    green: 'bg-emerald-50 text-[#16A34A] border-emerald-100',
    amber: 'bg-amber-50 text-[#D97706] border-amber-100',
    red: 'bg-red-50 text-[#DC2626] border-red-100',
    slate: 'bg-slate-100 text-[#172033] border-slate-200',
  };

  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 transition-shadow hover:shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-[#64748B] truncate">{title}</p>
          <p className="mt-2 font-display text-[28px] leading-tight font-semibold text-[#172033] tabular-nums">
            {value}
          </p>
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${iconToneMap[tone]}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs">
        <span className="text-[#64748B] truncate">{description}</span>
        {trend && <span className="font-mono tabular-nums font-medium text-[#0D9488] shrink-0">{trend}</span>}
      </div>
    </div>
  );
};

interface ChartCardProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  action,
  children,
  className = '',
}) => (
  <div className={`rounded-lg border border-[#E2E8F0] bg-white p-5 ${className}`}>
    <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
      <div>
        <h3 className="text-base font-semibold text-[#172033]">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-[#64748B]">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
    {children}
  </div>
);

export type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

export const StatusBadge: React.FC<{
  label: string;
  tone: StatusTone;
  compact?: boolean;
}> = ({ label, tone, compact = false }) => {
  const styles: Record<StatusTone, string> = {
    success: 'bg-emerald-50 text-[#16A34A] border-emerald-200',
    warning: 'bg-amber-50 text-[#D97706] border-amber-200',
    error: 'bg-red-50 text-[#DC2626] border-red-200',
    info: 'bg-blue-50 text-[#2563EB] border-blue-200',
    neutral: 'bg-slate-100 text-[#64748B] border-slate-200',
  };

  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
        ? AlertTriangle
        : tone === 'error'
          ? AlertCircle
          : tone === 'info'
            ? Info
            : HelpCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-medium whitespace-nowrap ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      } ${styles[tone]}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="rounded-lg border border-[#E2E8F0] bg-white p-10 text-center space-y-3">
    <p className="text-base font-semibold text-[#172033]">{title}</p>
    <p className="text-sm text-[#64748B] max-w-md mx-auto">{description}</p>
    {actionLabel && onAction && (
      <button
        onClick={onAction}
        className="mt-2 inline-flex items-center rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading acoustic telemetry...' }) => (
  <div className="rounded-lg border border-[#E2E8F0] bg-white p-8 space-y-4">
    <div className="flex items-center gap-3 text-sm text-[#64748B]">
      <div className="h-4 w-4 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin" />
      <span>{label}</span>
    </div>
    <div className="space-y-2.5 animate-pulse">
      <div className="h-4 bg-slate-100 rounded w-3/4" />
      <div className="h-4 bg-slate-100 rounded w-1/2" />
    </div>
  </div>
);

export const ErrorState: React.FC<{ message: string; onDismiss?: () => void }> = ({
  message,
  onDismiss,
}) => (
  <div
    role="alert"
    className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626] flex items-center justify-between gap-3"
  >
    <div className="flex items-center gap-2">
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
    {onDismiss && (
      <button
        onClick={onDismiss}
        aria-label="Dismiss error"
        className="rounded p-1 hover:bg-red-100 cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    )}
  </div>
);

export const FilterPanel: React.FC<{
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  children?: React.ReactNode;
}> = ({ search, onSearchChange, searchPlaceholder = 'Search recordings...', children }) => (
  <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 flex flex-wrap items-center gap-3">
    <div className="relative flex-1 min-w-[200px]">
      <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
      <input
        type="text"
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={searchPlaceholder}
        className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] pl-9 pr-3 py-2 text-xs text-[#172033] placeholder-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
      />
    </div>
    {children}
  </div>
);

export const DataTable: React.FC<{
  headers: Array<{ label: string; align?: 'left' | 'right' }>;
  children: React.ReactNode;
}> = ({ headers, children }) => (
  <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
    <table className="w-full text-left text-xs">
      <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
        <tr>
          {headers.map((h) => (
            <th
              key={h.label}
              className={`px-4 py-3 font-semibold ${h.align === 'right' ? 'text-right' : 'text-left'}`}
            >
              {h.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-[#E2E8F0] text-[#172033]">{children}</tbody>
    </table>
  </div>
);

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  tone: StatusTone;
  onClick?: () => void;
}

export const NotificationPanel: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  items: NotificationItem[];
}> = ({ isOpen, onClose, items }) => {
  if (!isOpen) return null;

  return (
    <div className="absolute right-0 top-12 z-50 w-80 sm:w-96 rounded-lg border border-[#E2E8F0] bg-white shadow-lg">
      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
        <span className="text-xs font-semibold text-[#172033]">Acoustic System Alerts</span>
        <button
          onClick={onClose}
          className="rounded p-1 text-[#64748B] hover:bg-slate-100 cursor-pointer"
          aria-label="Close notifications"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0]">
        {items.length === 0 ? (
          <p className="p-4 text-xs text-[#64748B] text-center">No active alerts or anomalies.</p>
        ) : (
          items.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                item.onClick?.();
                onClose();
              }}
              className="w-full text-left px-4 py-3 hover:bg-[#F7F9FC] transition-colors space-y-1 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <StatusBadge label={item.title} tone={item.tone} compact />
                <span className="text-[11px] font-mono tabular-nums text-[#64748B]">{item.time}</span>
              </div>
              <p className="text-xs text-[#172033] leading-snug">{item.detail}</p>
            </button>
          ))
        )}
      </div>
    </div>
  );
};
