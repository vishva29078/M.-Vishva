import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { LandingPage } from './components/LandingPage';
import { type AppView, TopNav } from './components/TopNav';
import { UnifiedHazardBar } from './components/UnifiedHazardBar';
import { api, type MissionBundle } from './lib/api';
import { computeEpicenterDistanceKm, mapMissionCategoryToUnifiedHazard } from './lib/hazards';
import type {
  DisasterCategory,
  LiveCycloneEvent,
  LiveEarthquakeEvent,
  Mission,
  PriorityLevel,
  UnifiedHazardType,
  UserRole,
} from './types/disastera';

const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const MissionsView = lazy(() =>
  import('./components/MissionsView').then((m) => ({ default: m.MissionsView }))
);
const UploadView = lazy(() =>
  import('./components/UploadView').then((m) => ({ default: m.UploadView }))
);
const AnalysisView = lazy(() =>
  import('./components/AnalysisView').then((m) => ({ default: m.AnalysisView }))
);
const AgentsView = lazy(() =>
  import('./components/AgentsView').then((m) => ({ default: m.AgentsView }))
);
const DisasterMapView = lazy(() =>
  import('./components/DisasterMapView').then((m) => ({ default: m.DisasterMapView }))
);
const PlannerView = lazy(() =>
  import('./components/PlannerView').then((m) => ({ default: m.PlannerView }))
);
const AnalyticsReportsView = lazy(() =>
  import('./components/AnalyticsReportsView').then((m) => ({ default: m.AnalyticsReportsView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);

const ViewLoadingFallback = () => (
  <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8 space-y-4">
    <div className="h-10 w-64 rounded-lg bg-[#0F172A] border border-slate-800 animate-pulse" />
    <div className="h-72 rounded-xl bg-[#0F172A] border border-slate-800 animate-pulse" />
  </div>
);

export default function App() {
  const [activeView, setActiveView] = useState<AppView>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'dashboard' : 'landing';
  });

  const [missions, setMissions] = useState<Mission[]>([]);
  const [activeMissionId, setActiveMissionId] = useState<string>('mission-chennai-demo');
  const [bundle, setBundle] = useState<MissionBundle | null>(null);
  const [loadingBundle, setLoadingBundle] = useState<boolean>(true);
  const [isDemoLaunching, setIsDemoLaunching] = useState<boolean>(false);
  const [launchingHazard, setLaunchingHazard] = useState<UnifiedHazardType | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [operator, setOperator] = useState<{
    name: string;
    email: string;
    role: UserRole;
    isDemoSession: boolean;
  }>({
    name: 'Evaluation Operator',
    email: 'evaluator@disastera.org',
    role: 'Commander',
    isDemoSession: true,
  });
  const [geminiConfigured, setGeminiConfigured] = useState(false);

  const loadMissions = useCallback(async () => {
    const res = await api.listMissions();
    setMissions(res.missions);
    return res.missions;
  }, []);

  const loadMissionBundle = useCallback(async (missionId: string) => {
    setLoadingBundle(true);
    setGlobalError(null);
    try {
      const data = await api.getMissionBundle(missionId);
      setBundle(data);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to load mission data');
    } finally {
      setLoadingBundle(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [sessionRes, missionsList] = await Promise.all([api.getSession(), loadMissions()]);
        if (!mounted) return;
        setOperator(sessionRes.operator);
        setGeminiConfigured(sessionRes.geminiConfigured);
        const initialId =
          missionsList.find((m) => m.id === 'mission-chennai-demo')?.id ?? missionsList[0]?.id;
        if (initialId) {
          setActiveMissionId(initialId);
          await loadMissionBundle(initialId);
        } else {
          setLoadingBundle(false);
        }
      } catch (err) {
        if (mounted) {
          setGlobalError(err instanceof Error ? err.message : 'Failed to initialize AIDRIX');
          setLoadingBundle(false);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadMissions, loadMissionBundle]);

  const handleSelectMission = useCallback(
    async (missionId: string) => {
      setActiveMissionId(missionId);
      await loadMissionBundle(missionId);
    },
    [loadMissionBundle]
  );

  const handleRefreshMission = useCallback(async () => {
    await loadMissions();
    if (activeMissionId) {
      await loadMissionBundle(activeMissionId);
    }
  }, [activeMissionId, loadMissions, loadMissionBundle]);

  const handleCreateMission = useCallback(
    async (payload: {
      name: string;
      description: string;
      locationName: string;
      category: DisasterCategory;
      severityLevel: PriorityLevel;
    }) => {
      const res = await api.createMission(payload);
      await loadMissions();
      setActiveMissionId(res.mission.id);
      await loadMissionBundle(res.mission.id);
      setActiveView('upload');
    },
    [loadMissions, loadMissionBundle]
  );

  const handleLaunchDemo = useCallback(async () => {
    setIsDemoLaunching(true);
    setGlobalError(null);
    try {
      const res = await api.launchDemo();
      await loadMissions();
      setActiveMissionId(res.mission.id);
      await loadMissionBundle(res.mission.id);
      setActiveView('agents');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to launch demonstration mission');
    } finally {
      setIsDemoLaunching(false);
    }
  }, [loadMissions, loadMissionBundle]);

  const handleSelectHazard = useCallback(
    async (hazard: UnifiedHazardType) => {
      const matching = missions.filter(
        (m) => mapMissionCategoryToUnifiedHazard(m.category) === hazard
      );
      const preferred =
        matching.find((m) => m.id === activeMissionId) ??
        matching.find((m) => m.status === 'Completed') ??
        matching[0];
      if (preferred) {
        setActiveMissionId(preferred.id);
        await loadMissionBundle(preferred.id);
      } else {
        setActiveView('missions');
      }
    },
    [missions, activeMissionId, loadMissionBundle]
  );

  const handleLaunchHazardDemo = useCallback(
    async (hazard: UnifiedHazardType) => {
      setLaunchingHazard(hazard);
      setGlobalError(null);
      try {
        const res = await api.launchHazardDemo(hazard);
        await loadMissions();
        setActiveMissionId(res.mission.id);
        await loadMissionBundle(res.mission.id);
        setActiveView('agents');
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : `Failed to replay ${hazard} demo`);
      } finally {
        setLaunchingHazard(null);
      }
    },
    [loadMissions, loadMissionBundle]
  );

  const handleCreateCycloneMission = useCallback(
    async (cyc: LiveCycloneEvent) => {
      const res = await api.createMission({
        name: `Cyclone ${cyc.name} — ${cyc.affectedCountries}`,
        description: `Live GDACS cyclone tracking mission for ${cyc.name} (${cyc.severityText}). Upload satellite/UAV imagery for coastal damage estimation.`,
        locationName: cyc.affectedCountries,
        category: 'Cyclone',
        severityLevel: cyc.alertLevel === 'Red' ? 'Critical' : 'High',
        centerLat: cyc.lat,
        centerLon: cyc.lon,
        affectedAreaSqKm: 120,
        cycloneTelemetry: {
          cycloneName: cyc.name,
          basin: cyc.basin,
          warningStatus: `${cyc.alertLevel} Alert — ${cyc.severityText}`,
          currentLat: cyc.lat,
          currentLon: cyc.lon,
          windSpeedKmh: cyc.maxWindKmh ?? 0,
          windDirection: 'Bulletin Pending',
          pressureHpa: null,
          movementDirection: 'Consult Official Bulletin',
          movementSpeedKmh: 0,
          estimatedLandfallInfo: `Official GDACS alert window: ${cyc.fromDate || 'Active'} to ${cyc.toDate || 'Ongoing'}. Verify official IMD/WMO advisory.`,
          affectedCoastalRegions: [cyc.affectedCountries],
          rainfallEstimateMm: 'Pending official met service bulletin',
          stormSurgeRisk: 'Check local coastal warning advisory',
          dataSourceLabel: `${cyc.sourceLabel} (Live Official Feed)`,
          officialSourceUrl: cyc.sourceUrl,
          isSimulated: cyc.isSimulated,
          trackPoints: [
            {
              timestamp: cyc.fromDate || new Date().toISOString(),
              latitude: cyc.lat,
              longitude: cyc.lon,
              windSpeedKmh: cyc.maxWindKmh ?? 0,
              pressureHpa: null,
              categoryLabel: cyc.alertLevel,
              kind: 'current',
            },
          ],
          forecastConePolygon: [],
        },
      });
      await loadMissions();
      setActiveMissionId(res.mission.id);
      await loadMissionBundle(res.mission.id);
    },
    [loadMissions, loadMissionBundle]
  );

  const handleCreateEarthquakeMission = useCallback(
    async (ev: LiveEarthquakeEvent) => {
      const refLat = ev.lat;
      const refLon = ev.lon;
      const res = await api.createMission({
        name: `${ev.title} — Seismic Assessment`,
        description: `Live USGS seismic assessment mission for ${ev.place} (M${ev.magnitude.toFixed(1)}, depth ${ev.depthKm} km).`,
        locationName: ev.place,
        category: 'Earthquake',
        severityLevel: ev.magnitude >= 6.0 ? 'Critical' : 'High',
        centerLat: ev.lat,
        centerLon: ev.lon,
        affectedAreaSqKm: Math.round(Math.pow(10, ev.magnitude - 3.6)),
        earthquakeTelemetry: {
          eventId: ev.id,
          epicenterName: ev.place,
          latitude: ev.lat,
          longitude: ev.lon,
          magnitude: ev.magnitude,
          depthKm: ev.depthKm,
          eventTimestamp: ev.timestamp,
          selectedReferencePointName: ev.place,
          selectedReferenceLat: refLat,
          selectedReferenceLon: refLon,
          distanceFromSelectedKm: computeEpicenterDistanceKm(ev.lat, ev.lon, refLat, refLon),
          nearbyPopulationCentres: [],
          aftershocks: [],
          estimatedImpactAreaSqKm: Math.round(Math.pow(10, ev.magnitude - 3.6)),
          seismicStatus: ev.tsunamiWarning
            ? 'USGS Live Event — Tsunami Bulletin Flagged'
            : `USGS Measured Event (${ev.status})`,
          dataSourceLabel: `${ev.sourceLabel} (Live Measured Data)`,
          officialSourceUrl: ev.sourceUrl,
          isSimulated: ev.isSimulated,
          stations: [],
        },
      });
      await loadMissions();
      setActiveMissionId(res.mission.id);
      await loadMissionBundle(res.mission.id);
    },
    [loadMissions, loadMissionBundle]
  );

  return (
    <div className="min-h-screen bg-[#080D1A] text-slate-100 flex flex-col">
      <TopNav
        activeView={activeView}
        onNavigate={setActiveView}
        missions={missions}
        activeMissionId={activeMissionId}
        onSelectMission={handleSelectMission}
        onLaunchDemo={handleLaunchDemo}
        isDemoLaunching={isDemoLaunching}
        operatorRole={operator.role}
        geminiConfigured={geminiConfigured}
      />

      {activeView !== 'landing' && (
        <UnifiedHazardBar
          missions={missions}
          activeMission={bundle?.mission ?? missions.find((m) => m.id === activeMissionId) ?? null}
          onSelectHazard={handleSelectHazard}
          onLaunchHazardDemo={handleLaunchHazardDemo}
          launchingHazard={launchingHazard}
          operatorRole={operator.role}
        />
      )}

      {globalError && (
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="bg-red-500/10 border border-red-500/30 text-red-200 text-xs px-4 py-3 rounded-lg flex flex-wrap items-center justify-between gap-2">
            <span>{globalError}</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleRefreshMission}
                className="text-amber-300 hover:text-amber-200 font-semibold cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => setGlobalError(null)}
                className="text-red-300 hover:text-white font-semibold cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1">
        {activeView === 'landing' && (
          <LandingPage
            onNavigate={setActiveView}
            onLaunchDemo={handleLaunchDemo}
            isDemoLaunching={isDemoLaunching}
          />
        )}

        <Suspense fallback={<ViewLoadingFallback />}>
          {activeView === 'dashboard' && (
            <DashboardView
              missions={missions}
              bundle={bundle}
              isLoading={loadingBundle}
              onNavigate={setActiveView}
              onSelectMission={handleSelectMission}
              operatorRole={operator.role}
              onCreateCycloneMission={handleCreateCycloneMission}
              onCreateEarthquakeMission={handleCreateEarthquakeMission}
            />
          )}

          {activeView === 'missions' && (
            <MissionsView
              missions={missions}
              activeMissionId={activeMissionId}
              onSelectMission={handleSelectMission}
              onCreateMission={handleCreateMission}
              onLaunchDemo={handleLaunchDemo}
              isDemoLaunching={isDemoLaunching}
              onNavigate={setActiveView}
              operatorRole={operator.role}
            />
          )}

          {activeView === 'upload' && bundle && (
            <UploadView
              mission={bundle.mission}
              files={bundle.files}
              onUploadComplete={handleRefreshMission}
              onNavigate={setActiveView}
              operatorRole={operator.role}
            />
          )}

          {activeView === 'analysis' && bundle && (
            <AnalysisView
              mission={bundle.mission}
              files={bundle.files}
              detections={bundle.detections}
            />
          )}

          {activeView === 'agents' && bundle && (
            <AgentsView
              mission={bundle.mission}
              executions={bundle.agentExecutions}
              handoffEvents={bundle.handoffEvents}
              onRefreshMission={handleRefreshMission}
              operatorRole={operator.role}
            />
          )}

          {activeView === 'map' && bundle && (
            <DisasterMapView
              mission={bundle.mission}
              detections={bundle.detections}
              geospatialRecords={bundle.geospatialRecords}
            />
          )}

          {activeView === 'planner' && bundle && (
            <PlannerView
              mission={bundle.mission}
              recommendations={bundle.recommendations}
              geospatialRecords={bundle.geospatialRecords}
              onRefreshMission={handleRefreshMission}
              operatorRole={operator.role}
            />
          )}

          {activeView === 'analytics' && bundle && (
            <AnalyticsReportsView
              bundle={bundle}
              onRefreshMission={handleRefreshMission}
              operatorRole={operator.role}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              operator={operator}
              geminiConfigured={geminiConfigured}
              onSessionUpdated={setOperator}
            />
          )}
        </Suspense>
      </main>
    </div>
  );
}

