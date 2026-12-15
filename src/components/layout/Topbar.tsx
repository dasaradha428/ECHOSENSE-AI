import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  LogIn,
  LogOut,
  Menu,
  Search,
  Settings,
  User as UserIcon,
} from 'lucide-react';
import type { AnalysisRecord, UserProfile } from '../../types/acoustic';
import { NotificationPanel, type NotificationItem } from '../ui/EnterprisePrimitives';
import type { WorkspacePage } from './Sidebar';

interface TopbarProps {
  pageTitle: string;
  user: UserProfile | null;
  records: AnalysisRecord[];
  activeRecord: AnalysisRecord | null;
  onOpenMobileMenu: () => void;
  onSelectRecord: (rec: AnalysisRecord) => void;
  onNavigate: (page: WorkspacePage) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({
  pageTitle,
  user,
  records,
  activeRecord,
  onOpenMobileMenu,
  onSelectRecord,
  onNavigate,
  onOpenAuth,
  onLogout,
}) => {
  const [globalQuery, setGlobalQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  const searchMatches = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    return records
      .filter(
        (r) =>
          r.fileName.toLowerCase().includes(q) ||
          r.classification.predictedCategory.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [globalQuery, records]);

  const notifications: NotificationItem[] = useMemo(() => {
    return records
      .filter((r) => r.anomaly.classification === 'Unusual')
      .slice(0, 5)
      .map((r) => ({
        id: r.id,
        title: `Unusual · ${r.anomaly.severity}`,
        detail: `${r.fileName} flagged (${r.anomaly.anomalyScore.toFixed(2)} anomaly score)`,
        time: new Date(r.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        tone: r.anomaly.severity === 'Elevated' ? 'error' : 'warning',
        onClick: () => {
          onSelectRecord(r);
          onNavigate('anomaly');
        },
      }));
  }, [records, onSelectRecord, onNavigate]);

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-[#E2E8F0] bg-white px-4 sm:px-6 flex items-center justify-between gap-4">
      {/* Left: Mobile toggle + Breadcrumb / Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden rounded-lg border border-[#E2E8F0] p-2 text-[#172033] hover:bg-[#F7F9FC]"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <span className="hidden sm:inline">ECHOSENSE AI</span>
            <span className="hidden sm:inline">/</span>
            <span className="font-semibold text-[#172033] truncate">{pageTitle}</span>
          </div>
          {activeRecord && (
            <p className="hidden md:block text-[11px] font-mono text-[#0D9488] truncate max-w-xs">
              Active: {activeRecord.fileName}
            </p>
          )}
        </div>
      </div>

      {/* Center/Right: Global Search + Status + Bell + Settings + User */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        {/* Global Search */}
        <div className="relative hidden md:block w-60 lg:w-72">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
          <input
            type="text"
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder="Search recordings or sound class..."
            aria-label="Global recording search"
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] pl-8 pr-3 py-1.5 text-xs text-[#172033] placeholder-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />
          {searchMatches.length > 0 && (
            <div className="absolute left-0 right-0 top-10 z-50 rounded-lg border border-[#E2E8F0] bg-white shadow-lg divide-y divide-[#E2E8F0]">
              {searchMatches.map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    onSelectRecord(m);
                    setGlobalQuery('');
                    onNavigate('studio');
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-[#F7F9FC] text-xs cursor-pointer"
                >
                  <p className="font-medium text-[#172033] truncate">{m.fileName}</p>
                  <p className="text-[11px] text-[#64748B]">
                    {m.classification.predictedCategory} · Score {m.anomaly.anomalyScore.toFixed(2)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* System Status */}
        <div className="hidden xl:flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-[#16A34A] whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>DSP Engine Ready</span>
        </div>

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => setNotifOpen((o) => !o)}
            aria-label="Open notifications"
            className="relative rounded-lg border border-[#E2E8F0] bg-white p-2 text-[#64748B] hover:text-[#172033] hover:bg-[#F7F9FC] transition-colors cursor-pointer"
          >
            <Bell className="h-4 w-4" />
            {notifications.length > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#DC2626] text-[10px] font-bold text-white tabular-nums">
                {notifications.length}
              </span>
            )}
          </button>
          <NotificationPanel
            isOpen={notifOpen}
            onClose={() => setNotifOpen(false)}
            items={notifications}
          />
        </div>

        {/* Account Settings shortcut */}
        <button
          onClick={() => onNavigate('settings')}
          aria-label="Account settings"
          title="Settings"
          className="rounded-lg border border-[#E2E8F0] bg-white p-2 text-[#64748B] hover:text-[#172033] hover:bg-[#F7F9FC] transition-colors cursor-pointer"
        >
          <Settings className="h-4 w-4" />
        </button>

        {/* User Profile / Sign In */}
        {user ? (
          <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] pl-2 pr-1.5 py-1">
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2563EB] text-white text-xs font-semibold">
              <UserIcon className="h-3.5 w-3.5" />
            </div>
            <span className="hidden sm:inline text-xs font-medium text-[#172033] max-w-[120px] truncate">
              {user.name}
            </span>
            <button
              onClick={onLogout}
              title="Sign Out"
              aria-label="Sign out"
              className="rounded p-1 text-[#64748B] hover:text-[#DC2626] transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            onClick={onOpenAuth}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Sign In</span>
          </button>
        )}
      </div>
    </header>
  );
};
