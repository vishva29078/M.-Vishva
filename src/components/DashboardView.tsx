import React, { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Building2,
  FileText,
  MapPin,
  Radar,
  ShieldAlert,
} from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MissionBundle } from '../lib/api';
import {
  computeDamageDistribution,
  computeObjectDistribution,
  countBuildingsRequiringAssessment,
} from '../lib/analytics';
import type {
  LiveCycloneEvent,
  LiveEarthquakeEvent,
  Mission,
  UserRole,
} from '../types/disastera';
import { CycloneMonitorPanel } from './CycloneMonitorPanel';
import { DisasterMapView } from './DisasterMapView';
import { EarthquakeMonitorPanel } from './EarthquakeMonitorPanel';
import type { AppView } from './TopNav';

interface DashboardViewProps {
  missions: Mission[];
  bundle: MissionBundle | null;
  isLoading: boolean;
  onNavigate: (view: AppView) => void;
  onSelectMission: (id: string) => void;
  operatorRole?: UserRole;
  onCreateCycloneMission?: (cyc: LiveCycloneEvent) => Promise<void>;
  onCreateEarthquakeMission?: (eq: LiveEarthquakeEvent) => Promise<void>;
}

export const DashboardView: React.FC<DashboardViewProps> = React.memo(({
  missions,
  bundle,
  isLoading,
  onNavigate,
  onSelectMission,
  operatorRole = 'Commander',
  onCreateCycloneMission,
  onCreateEarthquakeMission,
}) => {
  const detections = bundle?.detections ?? [];
  const agentExecutions = bundle?.agentExecutions ?? [];

  const buildingsFlagged = useMemo(() => countBuildingsRequiringAssessment(detections), [detections]);
  const objectDist = useMemo(() => computeObjectDistribution(detections), [detections]);
  const damageDist = useMemo(() => computeDamageDistribution(detections), [detections]);
  const activeAgentsCount = useMemo(
    () => agentExecutions.filter((e) => e.status === 'Running').length,
    [agentExecutions]
  );
  const completedAgentsCount = useMemo(
    () => agentExecutions.filter((e) => e.status === 'Completed').length,
    [agentExecutions]
  );

  if (isLoading || !bundle) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className="h-24 rounded-xl bg-[#0F172A] border border-slate-800 animate-pulse" />
          ))}
        </div>
        <div className="h-80 rounded-xl bg-[#0F172A] border border-slate-800 animate-pulse" />
      </div>
    );
  }

  const { mission, files, recommendations, reports } = bundle;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header & Simulation Disclosure */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Command Centre</span>
            <span aria-hidden="true">·</span>
            <span>{mission.category}</span>
            <span aria-hidden="true">·</span>
            <span>{mission.locationName}</span>
          </div>
          <h1 className="text-2xl font-bold text-white mt-0.5">{mission.name}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {mission.isSimulated && (
            <span className="text-xs font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-3 py-1.5 rounded-md">
              SIMULATED DEMONSTRATION DATA
            </span>
          )}
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="px-3.5 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            Upload New Imagery
          </button>
        </div>
      </div>

      {/* 7 Dashboard KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Missions</span>
            <Radar className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-white mt-2">{missions.length}</p>
        </div>

        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Analysed Assets</span>
            <Activity className="w-3.5 h-3.5 text-sky-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-white mt-2">{files.length}</p>
        </div>

        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Detected Objects</span>
            <MapPin className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-white mt-2">{detections.length}</p>
        </div>

        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Affected Area</span>
            <MapPin className="w-3.5 h-3.5 text-orange-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-white mt-2">
            {mission.affectedAreaSqKm.toFixed(1)} <span className="text-xs font-normal text-slate-400">km²</span>
          </p>
        </div>

        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Buildings Flagged</span>
            <Building2 className="w-3.5 h-3.5 text-orange-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-white mt-2">{buildingsFlagged}</p>
        </div>

        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Priority Alerts</span>
            <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-white mt-2">{recommendations.length}</p>
        </div>

        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>AI Pipeline</span>
            <Bot className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <p className="text-sm font-semibold text-white mt-2.5 truncate">{mission.status}</p>
          <p className="text-[11px] font-mono tabular-nums text-slate-400">
            {activeAgentsCount > 0
              ? `${activeAgentsCount} running`
              : `${completedAgentsCount}/7 complete`}
          </p>
        </div>
      </div>

      {/* Hazard-Specific Intelligence Module (Cyclone / Earthquake) — Flood stays 100% unchanged */}
      {mission.category === 'Cyclone' && (
        <CycloneMonitorPanel
          mission={mission}
          operatorRole={operatorRole}
          onCreateCycloneMission={onCreateCycloneMission}
        />
      )}

      {mission.category === 'Earthquake' && (
        <EarthquakeMonitorPanel
          mission={mission}
          operatorRole={operatorRole}
          onCreateEarthquakeMission={onCreateEarthquakeMission}
        />
      )}

      {/* Main Grid: Interactive Map + Agent Status Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-[#0F172A] border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-white">1. Interactive Disaster Map</h2>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
            >
              Full-Screen GIS View <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <DisasterMapView
            mission={mission}
            detections={detections}
            geospatialRecords={bundle.geospatialRecords}
            compact
            onOpenFullMap={() => onNavigate('map')}
          />
        </div>

        <div className="lg:col-span-4 bg-[#0F172A] border border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-white">2. AI Agent Status Panel</h2>
              <button
                type="button"
                onClick={() => onNavigate('agents')}
                className="text-xs font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
              >
                Orchestrator
              </button>
            </div>
            <div className="divide-y divide-slate-800/80">
              {agentExecutions.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No execution run yet for this mission.
                </p>
              ) : (
                agentExecutions.map((ex) => (
                  <div key={ex.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-100 truncate">
                        {ex.order}. {ex.agentName}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">{ex.currentTask}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                          ex.status === 'Completed'
                            ? 'text-emerald-300 bg-emerald-500/10'
                            : ex.status === 'Running'
                              ? 'text-amber-300 bg-amber-500/15'
                              : ex.status === 'Failed'
                                ? 'text-red-300 bg-red-500/15'
                                : 'text-slate-400 bg-slate-800'
                        }`}
                      >
                        {ex.status}
                      </span>
                      {ex.durationMs !== null && (
                        <p className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5">
                          {ex.durationMs}ms
                        </p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('analysis')}
            className="mt-4 w-full py-2 px-3 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            Inspect Computer Vision Detections
          </button>
        </div>
      </div>

      {/* Middle Row: Detection Statistics + Disaster Severity Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-[#0F172A] border border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">3. Detection Statistics</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={objectDist} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1222',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="count" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-[#0F172A] border border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">4. Disaster Severity Overview</h2>
          <div className="space-y-3">
            {damageDist.map((item) => {
              const total = Math.max(1, detections.length);
              const pct = Math.round((item.count / total) * 100);
              const barColor =
                item.category === 'Severe damage'
                  ? 'bg-red-500'
                  : item.category === 'Possible major damage' || item.category === 'Moderate damage'
                    ? 'bg-orange-500'
                    : item.category === 'Possible minor damage' || item.category === 'Minor damage'
                      ? 'bg-amber-400'
                      : item.category === 'No visible damage'
                        ? 'bg-emerald-500'
                        : 'bg-slate-500';
              return (
                <div key={item.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-200">{item.category}</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: Emergency Recommendations + Recent Mission Activity & Reports */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-[#0F172A] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              5. Emergency Recommendations (Human Review)
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              Open Planner
            </button>
          </div>
          {recommendations.length === 0 ? (
            <p className="text-xs text-slate-400">No recommendations generated yet.</p>
          ) : (
            <div className="space-y-3">
              {recommendations.slice(0, 3).map((rec) => (
                <div key={rec.id} className="p-3.5 rounded-lg bg-[#0B1222] border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-amber-300">{rec.priority} Priority</span>
                    <span className="text-slate-400 font-mono tabular-nums">
                      Status: {rec.humanVerificationStatus.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-white">{rec.identifiedProblem}</p>
                  <p className="text-[11px] text-slate-400">{rec.suggestedResponse}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-[#0F172A] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-sky-400" />
              6. Recent Missions &amp; Reports
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              Export Reports
            </button>
          </div>

          <div className="divide-y divide-slate-800">
            {missions.slice(0, 4).map((m) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectMission(m.id)}
                    className="text-xs font-medium text-slate-100 hover:text-amber-300 truncate block text-left cursor-pointer"
                  >
                    {m.name}
                  </button>
                  <p className="text-[11px] text-slate-400 truncate">
                    {m.category} · {m.locationName} {m.isSimulated ? '· SIMULATED' : ''}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-300 shrink-0">{m.status}</span>
              </div>
            ))}
          </div>

          {reports.length > 0 && (
            <div className="pt-2 border-t border-slate-800 text-xs text-slate-300">
              <p className="font-medium text-white">Latest Report: {reports[0].title}</p>
              <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{reports[0].executiveSummary}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
DashboardView.displayName = 'DashboardView';

