import React from 'react';
import {
  LayoutDashboard,
  AudioWaveform,
  Cpu,
  AlertTriangle,
  Mic,
  GitCompare,
  Layers,
  HeartPulse,
  Database,
  FileText,
  Bot,
  Settings,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';

export type WorkspacePage =
  | 'dashboard'
  | 'studio'
  | 'classification'
  | 'anomaly'
  | 'monitor'
  | 'compare'
  | 'twin'
  | 'health'
  | 'dataset'
  | 'reports'
  | 'history'
  | 'assistant'
  | 'settings';

export const SIDEBAR_ITEMS: Array<{
  id: WorkspacePage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'studio', label: 'Audio Intelligence Studio', icon: AudioWaveform },
  { id: 'classification', label: 'Sound Classification', icon: Cpu },
  { id: 'anomaly', label: 'Anomaly Detection', icon: AlertTriangle },
  { id: 'monitor', label: 'Live Monitoring', icon: Mic },
  { id: 'compare', label: 'Audio Comparison', icon: GitCompare },
  { id: 'twin', label: 'Acoustic Digital Twin', icon: Layers },
  { id: 'health', label: 'Health Analytics', icon: HeartPulse },
  { id: 'dataset', label: 'Dataset Laboratory', icon: Database },
  { id: 'reports', label: 'Reports Center', icon: FileText },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  activePage: WorkspacePage;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onSelectPage: (page: WorkspacePage) => void;
  onOpenLanding: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
  onSelectPage,
  onOpenLanding,
}) => {
  const isItemActive = (id: WorkspacePage) =>
    activePage === id || (id === 'reports' && activePage === 'history');

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 shrink-0 bg-[#14233D] text-white flex flex-col border-r border-[#1E3256] transition-all duration-200 ${
          collapsed ? 'lg:w-[74px]' : 'lg:w-64'
        } w-64 ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 h-16">
          <button
            onClick={onOpenLanding}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-white">
              <AudioWaveform className="h-4 w-4" />
            </div>
            {!collapsed && (
              <span className="font-display text-sm font-bold tracking-tight text-white whitespace-nowrap truncate">
                ECHOSENSE AI
              </span>
            )}
          </button>

          <button
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:flex rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>

          <button
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden rounded-md p-1.5 text-slate-300 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary Workspace Navigation" className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isItemActive(item.id);
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectPage(item.id);
                  onCloseMobile();
                }}
                title={collapsed ? item.label : undefined}
                className={`relative w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2563EB]/20 text-white'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#3B82F6]"
                  />
                )}
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-[#60A5FA]' : 'text-slate-400'}`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Bottom Enterprise Tag */}
        {!collapsed && (
          <div className="border-t border-white/10 px-4 py-3 text-[11px] text-slate-400">
            <p className="font-medium text-slate-200">Acoustic Intelligence Suite</p>
            <p className="mt-0.5">Software-Only DSP &amp; AI</p>
          </div>
        )}
      </aside>
    </>
  );
};
