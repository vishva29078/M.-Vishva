import React, { useMemo } from 'react';
import { Activity, Play, Waves, Wind } from 'lucide-react';
import { mapMissionCategoryToUnifiedHazard, summarizeMultiHazardMissions } from '../lib/hazards';
import type { Mission, UnifiedHazardType, UserRole } from '../types/disastera';

interface UnifiedHazardBarProps {
  missions: Mission[];
  activeMission: Mission | null;
  onSelectHazard: (hazard: UnifiedHazardType) => void;
  onLaunchHazardDemo: (hazard: UnifiedHazardType) => void;
  launchingHazard: UnifiedHazardType | null;
  operatorRole: UserRole;
}

const HAZARD_META: Record<
  UnifiedHazardType,
  { label: string; icon: React.ComponentType<{ className?: string }>; subtitle: string }
> = {
  Flood: {
    label: 'FLOOD',
    icon: Waves,
    subtitle: 'Inundation & UAV Triage',
  },
  Cyclone: {
    label: 'CYCLONE',
    icon: Wind,
    subtitle: 'Track, Surge & Coastal Wind',
  },
  Earthquake: {
    label: 'EARTHQUAKE',
    icon: Activity,
    subtitle: 'Seismic, Aftershocks & USAR',
  },
};

export const UnifiedHazardBar: React.FC<UnifiedHazardBarProps> = React.memo(({
  missions,
  activeMission,
  onSelectHazard,
  onLaunchHazardDemo,
  launchingHazard,
  operatorRole,
}) => {
  const summaries = useMemo(() => summarizeMultiHazardMissions(missions), [missions]);
  const activeHazard: UnifiedHazardType = activeMission
    ? mapMissionCategoryToUnifiedHazard(activeMission.category)
    : 'Flood';
  const isViewer = operatorRole === 'Viewer';

  return (
    <section
      aria-label="Unified Multi-Hazard Selector"
      className="border-b border-slate-800/80 bg-[#080D1A]"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Hazard Intelligence Modules">
          {summaries.map((item) => {
            const meta = HAZARD_META[item.hazard];
            const Icon = meta.icon;
            const isSelected = activeHazard === item.hazard;

            return (
              <button
                key={item.hazard}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`hazard-tab-${item.hazard.toLowerCase()}`}
                onClick={() => onSelectHazard(item.hazard)}
                className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-amber-400/15 border-amber-400 text-white'
                    : 'bg-[#0F172A] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${isSelected ? 'text-amber-400' : 'text-slate-400'}`}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold tracking-wider">{meta.label}</span>
                    <span className="text-[10px] font-mono tabular-nums text-slate-400">
                      ({item.missionCount})
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 hidden sm:block truncate">
                    {item.verifiedStatusLabel}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Quick-replay control for Cyclone / Earthquake without altering Flood TopNav button */}
        <div className="flex items-center gap-2 flex-wrap">
          {activeHazard !== 'Flood' && (
            <button
              type="button"
              disabled={launchingHazard !== null || isViewer}
              onClick={() => onLaunchHazardDemo(activeHazard)}
              title={isViewer ? 'Viewer role has read-only access' : undefined}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/40 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {launchingHazard === activeHazard
                  ? `Running ${activeHazard} Pipeline...`
                  : `Replay ${activeHazard} Demo`}
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
});
UnifiedHazardBar.displayName = 'UnifiedHazardBar';
