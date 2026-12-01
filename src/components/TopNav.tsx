import React, { useState } from 'react';
import {
  Activity,
  Bot,
  Compass,
  FileBarChart2,
  FolderKanban,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Play,
  Settings,
  ShieldAlert,
  UploadCloud,
  X,
} from 'lucide-react';
import type { Mission, UserRole } from '../types/disastera';

export type AppView =
  | 'landing'
  | 'dashboard'
  | 'missions'
  | 'upload'
  | 'analysis'
  | 'agents'
  | 'map'
  | 'planner'
  | 'analytics'
  | 'settings';

interface TopNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  missions: Mission[];
  activeMissionId: string;
  onSelectMission: (id: string) => void;
  onLaunchDemo: () => void;
  isDemoLaunching: boolean;
  operatorRole: UserRole;
  geminiConfigured: boolean;
}

const PRIMARY_NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'missions', label: 'Missions' },
  { id: 'agents', label: 'AI Agents' },
  { id: 'map', label: 'Live Map' },
  { id: 'analytics', label: 'Reports' },
];

const WORKSPACE_TABS: Array<{ id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'missions', label: 'Missions', icon: FolderKanban },
  { id: 'upload', label: 'Data Upload', icon: UploadCloud },
  { id: 'analysis', label: 'AI Analysis', icon: Activity },
  { id: 'agents', label: 'AI Agents', icon: Bot },
  { id: 'map', label: 'Live Map', icon: MapIcon },
  { id: 'planner', label: 'Response Planner', icon: ShieldAlert },
  { id: 'analytics', label: 'Analytics & Reports', icon: FileBarChart2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const TopNav: React.FC<TopNavProps> = React.memo(({
  activeView,
  onNavigate,
  missions,
  activeMissionId,
  onSelectMission,
  onLaunchDemo,
  isDemoLaunching,
  operatorRole,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (view: AppView) => {
    setMobileMenuOpen(false);
    onNavigate(view);
  };

  return (
    <>
      {/* Strict 3-Zone Top Bar Contract — Sticky 64px header only */}
      <div className="sticky top-0 z-40 bg-[#080D1A]/95 backdrop-blur-md border-b border-slate-800/90">
        <header className="max-w-[1440px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => handleNavClick('landing')}
            aria-label="AIDRIX (AI-DRIVEN DISASTER INTELLIGENCE)"
            className="inline-flex items-baseline text-base sm:text-lg font-bold tracking-tight text-slate-100 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>AIDRIX</span>
            <span className="hidden xl:inline text-xs font-medium text-amber-400/90 ml-1.5">
              (AI-DRIVEN DISASTER INTELLIGENCE)
            </span>
          </button>

          {/* Zone 2: 5 concise single-line text navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300"
          >
            {PRIMARY_NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                  activeView === item.id
                    ? 'text-amber-400 border-amber-400'
                    : 'border-transparent hover:text-white hover:border-slate-600'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary CTA button + Mobile Menu Toggle (< md) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {activeView === 'landing' ? (
              <button
                type="button"
                onClick={() => handleNavClick('dashboard')}
                className="px-3 sm:px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Command Centre
              </button>
            ) : (
              <button
                type="button"
                onClick={onLaunchDemo}
                disabled={isDemoLaunching || operatorRole === 'Viewer'}
                title={operatorRole === 'Viewer' ? 'Viewer role has read-only access' : undefined}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{isDemoLaunching ? 'Launching...' : 'Launch Flood Demo'}</span>
              </button>
            )}

            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden inline-flex items-center justify-center p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-700 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-slate-800 bg-[#0B1222] px-4 py-3 grid grid-cols-2 gap-2"
          >
            {WORKSPACE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleNavClick(tab.id)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-left cursor-pointer ${
                    active
                      ? 'bg-slate-800 text-amber-300 border border-slate-700'
                      : 'text-slate-300 hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* Non-sticky Workspace Sub-Navigation Toolbar when inside Command Centre */}
      {activeView !== 'landing' && (
        <div className="border-b border-slate-800/80 bg-[#0B1222]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 w-full xl:w-auto">
              {WORKSPACE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleNavClick(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-slate-800 text-amber-300 border border-slate-700'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 text-xs text-slate-400 shrink-0 w-full sm:w-auto justify-between sm:justify-end">
              <label htmlFor="active-mission-select" className="sr-only">
                Active Mission
              </label>
              <div className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial">
                <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <select
                  id="active-mission-select"
                  value={activeMissionId}
                  onChange={(e) => onSelectMission(e.target.value)}
                  className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-md px-2 py-1.5 w-full sm:max-w-[220px] focus:outline-none focus:border-amber-400"
                >
                  {missions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.isSimulated ? '(Simulated)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-slate-500 2xl:inline hidden">·</span>
              <span className="text-slate-400 shrink-0 text-[11px]">{operatorRole}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
});
TopNav.displayName = 'TopNav';

