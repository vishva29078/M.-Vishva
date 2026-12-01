import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  ExternalLink,
  Layers,
  MapPin,
  PlusCircle,
  Radio,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { computeEpicenterDistanceKm, filterEarthquakeEvents } from '../lib/hazards';
import type { LiveEarthquakeEvent, Mission, UserRole } from '../types/disastera';

interface EarthquakeMonitorPanelProps {
  mission: Mission;
  operatorRole: UserRole;
  onCreateEarthquakeMission?: (eq: LiveEarthquakeEvent) => Promise<void>;
}

const REFERENCE_HUBS = [
  { id: 'mission_default', label: 'Mission Reference Point', lat: null, lon: null },
  { id: 'bhuj_eoc', label: 'Bhuj Civil EOC (Gujarat)', lat: 23.242, lon: 69.667 },
  { id: 'ahmedabad', label: 'Ahmedabad SEOC', lat: 23.0225, lon: 72.5714 },
  { id: 'mumbai', label: 'Mumbai Coastal EOC', lat: 19.076, lon: 72.8777 },
  { id: 'chennai', label: 'Chennai Operations Hub', lat: 13.0827, lon: 80.2707 },
  { id: 'delhi', label: 'New Delhi NDMA HQ', lat: 28.6139, lon: 77.209 },
] as const;

export const EarthquakeMonitorPanel: React.FC<EarthquakeMonitorPanelProps> = React.memo(({
  mission,
  operatorRole,
  onCreateEarthquakeMission,
}) => {
  const eq = mission.earthquakeTelemetry;
  const [rawLiveEvents, setRawLiveEvents] = useState<LiveEarthquakeEvent[]>([]);
  const [feedStatus, setFeedStatus] = useState<'LIVE' | 'UNAVAILABLE' | null>(null);
  const [feedWarning, setFeedWarning] = useState<string | null>(null);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [creatingId, setCreatingId] = useState<string | null>(null);
  const [refHubId, setRefHubId] = useState<string>('mission_default');

  const [minMag, setMinMag] = useState<number>(4.5);
  const [daysBack, setDaysBack] = useState<number>(7);
  const [regionQuery, setRegionQuery] = useState<string>('');
  const isViewer = operatorRole === 'Viewer';

  const fetchUsgs = async (refresh = false) => {
    setLoadingFeed(true);
    try {
      const res = await api.getLiveEarthquakes({
        minMag: 4.5,
        days: 7,
        refresh,
      });
      setRawLiveEvents(res.events);
      setFeedStatus(res.sourceStatus);
      setFeedWarning(
        res.sourceStatus === 'UNAVAILABLE'
          ? res.errorMessage || 'Live USGS seismic feed is currently unreachable.'
          : null
      );
    } catch (err) {
      setFeedStatus('UNAVAILABLE');
      setFeedWarning(err instanceof Error ? err.message : 'Unable to fetch USGS seismic feed');
    } finally {
      setLoadingFeed(false);
    }
  };

  const liveEvents = React.useMemo(
    () =>
      filterEarthquakeEvents(rawLiveEvents, {
        minMagnitude: minMag,
        regionQuery,
        daysBack,
      }),
    [rawLiveEvents, minMag, regionQuery, daysBack]
  );

  const selectedRefHub = REFERENCE_HUBS.find((h) => h.id === refHubId) ?? REFERENCE_HUBS[0];
  const computedDistanceKm =
    eq && selectedRefHub.lat !== null && selectedRefHub.lon !== null
      ? computeEpicenterDistanceKm(eq.latitude, eq.longitude, selectedRefHub.lat, selectedRefHub.lon)
      : eq?.distanceFromSelectedKm ?? 0;
  const activeRefLabel =
    selectedRefHub.lat !== null ? selectedRefHub.label : eq?.selectedReferencePointName ?? 'Reference EOC';

  useEffect(() => {
    void fetchUsgs(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAssessLiveEq = async (ev: LiveEarthquakeEvent) => {
    if (!onCreateEarthquakeMission) return;
    setCreatingId(ev.id);
    try {
      await onCreateEarthquakeMission(ev);
    } finally {
      setCreatingId(null);
    }
  };

  return (
    <div className="space-y-5" data-testid="earthquake-monitor-panel">
      {/* Primary Seismic Telemetry & Aftershock Panel */}
      {eq ? (
        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Activity className="w-4 h-4 text-amber-400" />
                <span className="font-semibold text-amber-300">Earthquake Intelligence Monitor</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="font-mono text-slate-400">Event ID: {eq.eventId}</span>
              </div>
              <h2 className="text-lg font-bold text-white">{eq.epicenterName}</h2>
              <p className="text-xs text-slate-300">{eq.seismicStatus}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-[11px] font-semibold px-2.5 py-1 rounded border ${
                  eq.isSimulated
                    ? 'text-amber-300 bg-amber-500/10 border-amber-500/30'
                    : 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                }`}
              >
                {eq.isSimulated ? 'SIMULATED SEISMIC DEMO' : 'MEASURED SEISMIC DATA (USGS)'}
              </span>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded border border-orange-500/30 bg-orange-500/10 text-orange-300">
                DAMAGE TIERS: PRELIMINARY ESTIMATE
              </span>
            </div>
          </div>

          {/* Core Seismic Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800">
              <p className="text-[11px] text-slate-400">Magnitude</p>
              <p className="text-xl font-bold font-mono tabular-nums text-red-400 mt-1">
                M {eq.magnitude.toFixed(1)}
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800">
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <Layers className="w-3 h-3 text-sky-400" /> Focal Depth
              </p>
              <p className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                {eq.depthKm} km
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800">
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-amber-400" /> Epicentre Coords
              </p>
              <p className="text-sm font-bold font-mono tabular-nums text-white mt-1.5">
                {eq.latitude.toFixed(3)}°, {eq.longitude.toFixed(3)}°
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800 space-y-1">
              <label htmlFor="eq-ref-location" className="block text-[11px] text-slate-400">
                Dist. from Location
              </label>
              <p className="text-lg font-bold font-mono tabular-nums text-amber-300">
                {computedDistanceKm} km
              </p>
              <select
                id="eq-ref-location"
                aria-label="Select reference location for epicenter distance"
                value={refHubId}
                onChange={(e) => setRefHubId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[10px] text-slate-200 focus:outline-none focus:border-amber-400"
              >
                {REFERENCE_HUBS.map((hub) => (
                  <option key={hub.id} value={hub.id}>
                    {hub.id === 'mission_default' ? activeRefLabel : hub.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800">
              <p className="text-[11px] text-slate-400">Est. Impact Area</p>
              <p className="text-lg font-bold font-mono tabular-nums text-white mt-1">
                {eq.estimatedImpactAreaSqKm.toFixed(0)} km²
              </p>
            </div>

            <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800">
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" /> Origin Timestamp
              </p>
              <p className="text-xs font-mono text-slate-200 mt-1.5">
                {new Date(eq.eventTimestamp).toLocaleString()}
              </p>
            </div>
          </div>

          {/* Nearby Population Centres + Aftershocks + Seismic Stations */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
            <div className="lg:col-span-4 p-4 rounded-lg bg-[#0B1222] border border-slate-800 space-y-2.5">
              <p className="font-semibold text-white flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-amber-400" />
                Nearby Population Centres
              </p>
              {eq.nearbyPopulationCentres.length === 0 ? (
                <p className="text-slate-400">No population table attached; use GIS map for proximity.</p>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {eq.nearbyPopulationCentres.map((pc) => (
                    <div key={pc.name} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="text-slate-200">{pc.name}</span>
                      <span className="font-mono tabular-nums text-slate-400 shrink-0">
                        {pc.distanceKm} km · {pc.estimatedPopulation}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-4 p-4 rounded-lg bg-[#0B1222] border border-slate-800 space-y-2.5">
              <p className="font-semibold text-white flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-red-400" />
                Recorded Aftershocks ({eq.aftershocks.length})
              </p>
              {eq.aftershocks.length === 0 ? (
                <p className="text-slate-400">No aftershocks logged yet for this mission.</p>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {eq.aftershocks.map((as) => (
                    <div key={as.id} className="py-1.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-orange-300">
                          M {as.magnitude.toFixed(1)}
                        </span>{' '}
                        <span className="text-slate-300 truncate">{as.locationLabel}</span>
                      </div>
                      <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                        {as.depthKm} km · {new Date(as.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-4 p-4 rounded-lg bg-[#0B1222] border border-slate-800 space-y-2.5">
              <p className="font-semibold text-white flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-sky-400" />
                Seismic Monitoring Stations ({eq.stations.length})
              </p>
              {eq.stations.length === 0 ? (
                <p className="text-slate-400">Monitoring via global USGS network.</p>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {eq.stations.map((st) => (
                    <div key={st.id} className="py-1.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-slate-200 truncate">{st.name}</p>
                        <p className="text-[10px] text-slate-500">{st.network}</p>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <span className="text-sky-300">
                          {st.peakGroundAccelG ? `${st.peakGroundAccelG}g` : '—'}
                        </span>
                        <span className="block text-[10px] text-slate-400">{st.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5 text-xs text-slate-300">
          No seismic telemetry attached to this custom earthquake mission yet. Select an event from the live USGS seismic feed below to attach real epicenter telemetry.
        </div>
      )}

      {/* Live USGS Earthquake Feed Browser with Magnitude/Date/Region Filters */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-white">
                USGS Live Seismic Feed (M 4.5+ Global Earthquakes)
              </h3>
              {feedStatus && (
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                    feedStatus === 'LIVE'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-red-500/15 text-red-300 border border-red-500/30'
                  }`}
                >
                  {feedStatus === 'LIVE' ? 'LIVE MEASURED USGS' : 'FEED UNAVAILABLE'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Filter by magnitude, time window, or region and launch a seismic assessment mission directly from verified USGS telemetry.
            </p>
          </div>

          <button
            type="button"
            onClick={() => fetchUsgs(true)}
            disabled={loadingFeed}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingFeed ? 'animate-spin' : ''}`} />
            Refresh USGS
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Filter earthquakes by region"
              placeholder="Filter region (e.g. Japan, Chile)..."
              value={regionQuery}
              onChange={(e) => setRegionQuery(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <select
            aria-label="Minimum earthquake magnitude"
            value={minMag}
            onChange={(e) => setMinMag(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
          >
            <option value={4.5}>Magnitude &ge; 4.5</option>
            <option value={5.0}>Magnitude &ge; 5.0</option>
            <option value={5.5}>Magnitude &ge; 5.5</option>
            <option value={6.0}>Magnitude &ge; 6.0</option>
          </select>

          <select
            aria-label="Earthquake date range"
            value={daysBack}
            onChange={(e) => setDaysBack(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
          >
            <option value={1}>Last 24 Hours</option>
            <option value={3}>Last 3 Days</option>
            <option value={7}>Last 7 Days</option>
          </select>

          <span className="text-[11px] font-mono text-slate-400 ml-auto">
            {liveEvents.length} event(s) matching
          </span>
        </div>

        {feedWarning && (
          <div className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{feedWarning}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {liveEvents.slice(0, 6).map((ev) => (
            <div
              key={ev.id}
              className="p-3.5 rounded-lg bg-[#0B1222] border border-slate-800 space-y-2 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">{ev.place}</p>
                  <p className="text-[11px] text-slate-400 font-mono">
                    {new Date(ev.timestamp).toLocaleString()}
                  </p>
                </div>
                <span
                  className={`text-xs font-bold font-mono tabular-nums px-2 py-0.5 rounded shrink-0 ${
                    ev.magnitude >= 6.0
                      ? 'bg-red-500/20 text-red-300'
                      : ev.magnitude >= 5.0
                        ? 'bg-orange-500/20 text-orange-300'
                        : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  M {ev.magnitude.toFixed(1)}
                </span>
              </div>

              <div className="text-[11px] font-mono tabular-nums text-slate-400 flex flex-wrap gap-2">
                <span>Depth: {ev.depthKm} km</span>
                <span>·</span>
                <span>
                  {ev.lat.toFixed(2)}°, {ev.lon.toFixed(2)}°
                </span>
                {ev.tsunamiWarning && (
                  <>
                    <span>·</span>
                    <span className="text-red-300 font-semibold">Tsunami Flag</span>
                  </>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                <a
                  href={ev.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200"
                >
                  USGS Event <ExternalLink className="w-3 h-3" />
                </a>

                {onCreateEarthquakeMission && (
                  <button
                    type="button"
                    disabled={creatingId === ev.id || isViewer}
                    onClick={() => handleAssessLiveEq(ev)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:text-amber-200 disabled:opacity-50 cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    {creatingId === ev.id ? 'Creating...' : 'Create Mission'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
EarthquakeMonitorPanel.displayName = 'EarthquakeMonitorPanel';
