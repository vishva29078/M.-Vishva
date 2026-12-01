import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CloudRain,
  Compass,
  ExternalLink,
  Gauge,
  Navigation,
  PlusCircle,
  RefreshCw,
  Waves,
  Wind,
} from 'lucide-react';
import { api } from '../lib/api';
import type { LiveCycloneEvent, Mission, UserRole } from '../types/disastera';

interface CycloneMonitorPanelProps {
  mission: Mission;
  operatorRole: UserRole;
  onCreateCycloneMission?: (cyclone: LiveCycloneEvent) => Promise<void>;
}

export const CycloneMonitorPanel: React.FC<CycloneMonitorPanelProps> = React.memo(({
  mission,
  operatorRole,
  onCreateCycloneMission,
}) => {
  const telemetry = mission.cycloneTelemetry;
  const [liveCyclones, setLiveCyclones] = useState<LiveCycloneEvent[]>([]);
  const [feedStatus, setFeedStatus] = useState<'LIVE' | 'UNAVAILABLE' | null>(null);
  const [feedWarning, setFeedWarning] = useState<string | null>(null);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [creatingId, setCreatingId] = useState<string | null>(null);
  const isViewer = operatorRole === 'Viewer';

  const loadLiveFeed = async (refresh = false) => {
    setLoadingFeed(true);
    try {
      const res = await api.getLiveCyclones(refresh);
      setLiveCyclones(res.cyclones);
      setFeedStatus(res.sourceStatus);
      setFeedWarning(
        res.sourceStatus === 'UNAVAILABLE'
          ? res.errorMessage || 'Live GDACS tropical cyclone feed is currently unreachable.'
          : null
      );
    } catch (err) {
      setFeedStatus('UNAVAILABLE');
      setFeedWarning(err instanceof Error ? err.message : 'Unable to query GDACS cyclone feed');
    } finally {
      setLoadingFeed(false);
    }
  };

  useEffect(() => {
    void loadLiveFeed(false);
  }, []);

  const handleTrackLiveCyclone = async (cyc: LiveCycloneEvent) => {
    if (!onCreateCycloneMission) return;
    setCreatingId(cyc.id);
    try {
      await onCreateCycloneMission(cyc);
    } finally {
      setCreatingId(null);
    }
  };

  return (
    <div className="space-y-5" data-testid="cyclone-monitor-panel">
      {/* Primary Cyclone Meteorological Dashboard */}
      {telemetry ? (
        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Wind className="w-4 h-4 text-amber-400" />
                <span className="font-semibold text-amber-300">Cyclone Intelligence Monitor</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-slate-400">{telemetry.basin}</span>
              </div>
              <h2 className="text-lg font-bold text-white">{telemetry.cycloneName}</h2>
              <p className="text-xs text-slate-300">{telemetry.warningStatus}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-[11px] font-semibold px-2.5 py-1 rounded border ${
                  telemetry.isSimulated
                    ? 'text-amber-300 bg-amber-500/10 border-amber-500/30'
                    : 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                }`}
              >
                {telemetry.isSimulated ? 'SIMULATED DEMO TELEMETRY' : 'OFFICIAL BULLETIN DATA'}
              </span>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded border border-sky-500/30 bg-sky-500/10 text-sky-300">
                FORECAST TRACK &amp; SURGE: ESTIMATE
              </span>
            </div>
          </div>

          {/* Core 12 Meteorological Fields */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800">
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <Compass className="w-3 h-3 text-amber-400" /> Current Position
              </p>
              <p className="text-sm font-bold font-mono tabular-nums text-white mt-1">
                {telemetry.currentLat.toFixed(2)}°, {telemetry.currentLon.toFixed(2)}°
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800">
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <Wind className="w-3 h-3 text-orange-400" /> Wind Speed &amp; Dir
              </p>
              <p className="text-sm font-bold font-mono tabular-nums text-white mt-1">
                {telemetry.windSpeedKmh} km/h
              </p>
              <p className="text-[11px] text-slate-400">{telemetry.windDirection}</p>
            </div>

            <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800">
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <Gauge className="w-3 h-3 text-sky-400" /> Central Pressure
              </p>
              <p className="text-sm font-bold font-mono tabular-nums text-white mt-1">
                {telemetry.pressureHpa ? `${telemetry.pressureHpa} hPa` : 'N/A'}
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800">
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <Navigation className="w-3 h-3 text-emerald-400" /> Storm Movement
              </p>
              <p className="text-sm font-bold font-mono tabular-nums text-white mt-1">
                {telemetry.movementSpeedKmh} km/h
              </p>
              <p className="text-[11px] text-slate-400">{telemetry.movementDirection}</p>
            </div>

            <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800">
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <CloudRain className="w-3 h-3 text-sky-400" /> Rainfall Est.
              </p>
              <p className="text-xs font-semibold text-white mt-1 leading-snug">
                {telemetry.rainfallEstimateMm}
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800">
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <Waves className="w-3 h-3 text-red-400" /> Storm Surge Risk
              </p>
              <p className="text-xs font-semibold text-amber-200 mt-1 leading-snug">
                {telemetry.stormSurgeRisk}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
            <div className="lg:col-span-6 p-3.5 rounded-lg bg-[#0B1222] border border-slate-800 space-y-1.5">
              <p className="text-slate-400 font-medium">Estimated Landfall Outlook (Forecast Advisory)</p>
              <p className="text-slate-100 leading-relaxed">{telemetry.estimatedLandfallInfo}</p>
              <p className="text-[11px] text-slate-400 pt-1">Source: {telemetry.dataSourceLabel}</p>
            </div>

            <div className="lg:col-span-6 p-3.5 rounded-lg bg-[#0B1222] border border-slate-800 space-y-2">
              <p className="text-slate-400 font-medium">Affected Coastal Regions</p>
              <div className="flex flex-wrap gap-1.5">
                {telemetry.affectedCoastalRegions.map((reg) => (
                  <span
                    key={reg}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-200 text-[11px]"
                  >
                    {reg}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Track Timeline Table */}
          {telemetry.trackPoints.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                    <th className="py-2 pr-3">Window</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Coordinates</th>
                    <th className="py-2 pr-3">Wind (km/h)</th>
                    <th className="py-2 pr-3">Pressure</th>
                    <th className="py-2">Classification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                  {telemetry.trackPoints.map((pt, i) => (
                    <tr key={`${pt.timestamp}-${i}`} className="text-slate-200">
                      <td className="py-2 pr-3 font-sans">{pt.timestamp}</td>
                      <td className="py-2 pr-3 font-sans">
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                            pt.kind === 'current'
                              ? 'bg-red-500/20 text-red-300'
                              : pt.kind === 'forecast'
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {pt.kind.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-2 pr-3">
                        {pt.latitude.toFixed(2)}, {pt.longitude.toFixed(2)}
                      </td>
                      <td className="py-2 pr-3">{pt.windSpeedKmh}</td>
                      <td className="py-2 pr-3">{pt.pressureHpa ? `${pt.pressureHpa} hPa` : '—'}</td>
                      <td className="py-2 font-sans text-slate-300">{pt.categoryLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5 text-xs text-slate-300">
          This custom cyclone mission does not yet have attached meteorological bulletin telemetry. Use the Live GDACS feed below or upload satellite/UAV imagery.
        </div>
      )}

      {/* Live GDACS Official Tropical Cyclone Monitor */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-white">
                Global Official Tropical Cyclone Feed (GDACS / WMO)
              </h3>
              {feedStatus && (
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                    feedStatus === 'LIVE'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-red-500/15 text-red-300 border border-red-500/30'
                  }`}
                >
                  {feedStatus === 'LIVE' ? 'LIVE OFFICIAL FEED' : 'FEED UNAVAILABLE'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Real-time tropical cyclone bulletins. AIDRIX never invents independent cyclone landfall forecasts.
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadLiveFeed(true)}
            disabled={loadingFeed}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingFeed ? 'animate-spin' : ''}`} />
            Refresh GDACS
          </button>
        </div>

        {feedWarning && (
          <div className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{feedWarning}</span>
          </div>
        )}

        {liveCyclones.length === 0 && !loadingFeed ? (
          <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-800 rounded-lg">
            {feedStatus === 'LIVE'
              ? 'No active tropical cyclone alerts currently reported in the GDACS feed.'
              : 'Live GDACS feed unavailable. Simulated coastal cyclone demonstration scenario above remains ready.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {liveCyclones.slice(0, 6).map((cyc) => (
            <div
              key={cyc.id}
              className="p-3.5 rounded-lg bg-[#0B1222] border border-slate-800 space-y-2 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-white">{cyc.name}</p>
                  <p className="text-[11px] text-slate-400">{cyc.basin}</p>
                </div>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded shrink-0 ${
                    cyc.alertLevel === 'Red'
                      ? 'bg-red-500/20 text-red-300'
                      : cyc.alertLevel === 'Orange'
                        ? 'bg-orange-500/20 text-orange-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {cyc.alertLevel} Alert
                </span>
              </div>

              <p className="text-[11px] text-slate-300">{cyc.severityText}</p>
              <div className="text-[11px] font-mono tabular-nums text-slate-400">
                Coords: {cyc.lat.toFixed(2)}°, {cyc.lon.toFixed(2)}° · {cyc.affectedCountries}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                <a
                  href={cyc.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200"
                >
                  Official Bulletin <ExternalLink className="w-3 h-3" />
                </a>
                {onCreateCycloneMission && (
                  <button
                    type="button"
                    disabled={creatingId === cyc.id || isViewer}
                    onClick={() => handleTrackLiveCyclone(cyc)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:text-amber-200 disabled:opacity-50 cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    {creatingId === cyc.id ? 'Creating...' : 'Create Mission'}
                  </button>
                )}
              </div>
            </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
CycloneMonitorPanel.displayName = 'CycloneMonitorPanel';
