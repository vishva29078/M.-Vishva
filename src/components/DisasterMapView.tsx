import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  Crosshair,
  Layers,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { clusterPointsByGrid } from '../lib/hazards';
import {
  buildRetryTileUrl,
  getTileProvider,
  resolveTileFailure,
  type BaseMapMode,
} from '../lib/mapTiles';
import type {
  DamageCategory,
  DetectionRecord,
  GeospatialRecord,
  Mission,
  ObjectClass,
} from '../types/disastera';

interface DisasterMapViewProps {
  mission: Mission;
  detections: DetectionRecord[];
  geospatialRecords: GeospatialRecord[];
  compact?: boolean;
  onOpenFullMap?: () => void;
}

const OBJECT_COLORS: Record<ObjectClass, string> = {
  person: '#F59E0B',
  vehicle: '#38BDF8',
  building: '#F97316',
  road: '#EF4444',
  flood_region: '#0EA5E9',
};

const INFRA_COLORS: Record<GeospatialRecord['recordType'], string> = {
  hospital: '#10B981',
  shelter: '#A855F7',
  road_segment: '#F59E0B',
  flood_zone: '#0284C7',
  critical_infra: '#EC4899',
  uploaded_feature: '#22D3EE',
  cyclone_track: '#F59E0B',
  cyclone_forecast_cone: '#FBBF24',
  wind_zone: '#FB923C',
  storm_surge_zone: '#EC4899',
  rainfall_zone: '#38BDF8',
  coastal_risk_zone: '#F43F5E',
  population_cluster: '#A855F7',
  evacuation_route: '#10B981',
  seismic_epicenter: '#EF4444',
  seismic_station: '#22D3EE',
  impact_zone: '#F97316',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const DisasterMapView: React.FC<DisasterMapViewProps> = React.memo(({
  mission,
  detections,
  geospatialRecords,
  compact = false,
  onOpenFullMap,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const lastFittedMissionIdRef = useRef<string | null>(null);
  const latestBoundsRef = useRef<L.LatLngBounds | null>(null);

  const [baseLayer, setBaseLayer] = useState<BaseMapMode>('osm');
  const [providerIndex, setProviderIndex] = useState(0);
  const [isTilesLoading, setIsTilesLoading] = useState(true);
  const [tileNotice, setTileNotice] = useState<{
    type: 'warning' | 'error';
    message: string;
    canRetrySatellite?: boolean;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [classFilter, setClassFilter] = useState<ObjectClass | 'all'>('all');
  const [severityFilter, setSeverityFilter] = useState<DamageCategory | 'all'>('all');
  const [showDetections, setShowDetections] = useState(true);
  const [showFloodPolygons, setShowFloodPolygons] = useState(true);
  const [showHospitals, setShowHospitals] = useState(true);
  const [showShelters, setShowShelters] = useState(true);
  const [showRoads, setShowRoads] = useState(true);
  const [showCycloneLayers, setShowCycloneLayers] = useState(true);
  const [showSeismicLayers, setShowSeismicLayers] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Allow Escape key to exit fullscreen mode
  useEffect(() => {
    if (!isFullscreen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  // Invalidate Leaflet map size whenever fullscreen toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const id = requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });
    return () => cancelAnimationFrame(id);
  }, [isFullscreen]);

  const locatedDetections = useMemo(
    () =>
      detections.filter(
        (d) =>
          d.latitude !== null &&
          d.longitude !== null &&
          d.georeferencingStatus !== 'unlocated' &&
          (classFilter === 'all' || d.objectClass === classFilter) &&
          (severityFilter === 'all' || d.damageCategory === severityFilter) &&
          (debouncedQuery.trim() === '' ||
            d.label.toLowerCase().includes(debouncedQuery.toLowerCase()) ||
            d.objectClass.toLowerCase().includes(debouncedQuery.toLowerCase()))
      ),
    [detections, classFilter, severityFilter, debouncedQuery]
  );

  const unlocatedCount = useMemo(
    () =>
      detections.filter((d) => d.latitude === null || d.georeferencingStatus === 'unlocated')
        .length,
    [detections]
  );

  const isCycloneMission =
    mission.category === 'Cyclone' || Boolean(mission.cycloneTelemetry);
  const isEarthquakeMission =
    mission.category === 'Earthquake' || Boolean(mission.earthquakeTelemetry);

  const filteredGeo = useMemo(
    () =>
      geospatialRecords.filter((g) => {
        if (g.recordType === 'hospital' && !showHospitals) return false;
        if (g.recordType === 'shelter' && !showShelters) return false;
        if (
          (g.recordType === 'road_segment' || g.recordType === 'evacuation_route') &&
          !showRoads
        ) {
          return false;
        }
        if (g.recordType === 'flood_zone' && !showFloodPolygons) return false;
        if (
          [
            'cyclone_track',
            'cyclone_forecast_cone',
            'wind_zone',
            'storm_surge_zone',
            'rainfall_zone',
            'coastal_risk_zone',
          ].includes(g.recordType) &&
          !showCycloneLayers
        ) {
          return false;
        }
        if (
          ['seismic_epicenter', 'seismic_station', 'impact_zone'].includes(g.recordType) &&
          !showSeismicLayers
        ) {
          return false;
        }
        if (
          debouncedQuery.trim() !== '' &&
          !g.name.toLowerCase().includes(debouncedQuery.toLowerCase()) &&
          !g.recordType.toLowerCase().includes(debouncedQuery.toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [
      geospatialRecords,
      showHospitals,
      showShelters,
      showRoads,
      showFloodPolygons,
      showCycloneLayers,
      showSeismicLayers,
      debouncedQuery,
    ]
  );

  // Initialize Leaflet map ONCE on mount (never destroyed on baseLayer or filter switch)
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const initialLat = mission.centerLat ?? 13.0355;
    const initialLon = mission.centerLon ?? 80.2337;

    const map = L.map(container, {
      center: [initialLat, initialLon],
      zoom: compact ? 14 : 15,
      zoomControl: true,
      zoomAnimation: false,
      preferCanvas: true,
    });

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      observer.observe(container);
    }

    return () => {
      observer?.disconnect();
      if (tileLayerRef.current) {
        map.removeLayer(tileLayerRef.current);
        tileLayerRef.current = null;
      }
      map.stop();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      lastFittedMissionIdRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact]);

  // Swap Street Map <-> Satellite tile layer cleanly while preserving map center, zoom, and overlays
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    let cancelled = false;
    const retryTimers = new Set<ReturnType<typeof setTimeout>>();
    const tileRetries = new WeakMap<HTMLImageElement, number>();

    if (tileLayerRef.current && map.hasLayer(tileLayerRef.current)) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    const provider = getTileProvider(baseLayer, providerIndex);
    setIsTilesLoading(true);

    const tile = L.tileLayer(provider.url, {
      attribution: provider.attribution,
      maxZoom: provider.maxZoom,
      maxNativeZoom: provider.maxNativeZoom,
      ...(provider.subdomains ? { subdomains: provider.subdomains } : {}),
      crossOrigin: provider.crossOrigin ?? 'anonymous',
    });

    let loadedCount = 0;
    let errorCount = 0;

    tile.on('loading', () => {
      if (!cancelled) setIsTilesLoading(true);
    });

    tile.on('load', () => {
      if (!cancelled) setIsTilesLoading(false);
    });

    tile.on('tileload', () => {
      if (cancelled) return;
      loadedCount += 1;
      if (loadedCount === 1) {
        setTileNotice((prev) =>
          prev?.type === 'warning' && prev.message.includes('Switching to') ? null : prev
        );
      }
    });

    tile.on('tileerror', (ev: L.TileErrorEvent) => {
      if (cancelled) return;
      const img = ev.tile;
      const attempt = (tileRetries.get(img) ?? 0) + 1;

      if (attempt <= 2 && img?.src) {
        tileRetries.set(img, attempt);
        const delayMs = attempt === 1 ? 600 : 1400;
        const timer = setTimeout(() => {
          retryTimers.delete(timer);
          if (!cancelled && img.isConnected) {
            img.src = buildRetryTileUrl(img.src, attempt);
          }
        }, delayMs);
        retryTimers.add(timer);
        return;
      }

      errorCount += 1;
      const resolution = resolveTileFailure({
        mode: baseLayer,
        providerIndex,
        loadedCount,
        errorCount,
        threshold: 4,
      });

      if (resolution.action === 'switch_secondary_provider') {
        setTileNotice({
          type: 'warning',
          message: resolution.message ?? 'Switching to backup tile provider...',
        });
        setProviderIndex(resolution.nextProviderIndex);
      } else if (resolution.action === 'fallback_to_osm') {
        setTileNotice({
          type: 'error',
          message:
            resolution.message ??
            'Satellite imagery failed to load. Switched to Street Map fallback.',
          canRetrySatellite: true,
        });
        setBaseLayer('osm');
        setProviderIndex(0);
      } else if (resolution.action === 'show_error') {
        setIsTilesLoading(false);
        setTileNotice({
          type: 'error',
          message: resolution.message ?? 'Base map tiles could not be loaded.',
        });
      }
    });

    tile.addTo(map);
    tile.bringToBack();
    tileLayerRef.current = tile;

    return () => {
      cancelled = true;
      for (const t of retryTimers) {
        clearTimeout(t);
      }
      retryTimers.clear();
      if (mapRef.current && mapRef.current.hasLayer(tile)) {
        mapRef.current.removeLayer(tile);
      }
    };
  }, [baseLayer, providerIndex]);

  // Render GIS overlays without disturbing zoom/pan unless mission changed
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const boundsPoints: L.LatLngExpression[] = [];

    // Render Geospatial Infrastructure & Multi-Hazard Polygons/Tracks
    for (const rec of filteredGeo) {
      if (rec.geometryType === 'Polygon' && Array.isArray(rec.coordinates[0])) {
        const ring = (rec.coordinates[0] as number[][]).map(
          ([lon, lat]) => [lat, lon] as [number, number]
        );
        boundsPoints.push(...ring);
        const polyStyle =
          rec.recordType === 'cyclone_forecast_cone'
            ? { color: '#FBBF24', weight: 1.5, dashArray: '6 4', fillColor: '#F59E0B', fillOpacity: 0.14 }
            : rec.recordType === 'wind_zone'
              ? { color: '#FB923C', weight: 1.5, dashArray: '4 4', fillColor: '#F97316', fillOpacity: 0.16 }
              : rec.recordType === 'storm_surge_zone'
                ? { color: '#EC4899', weight: 2, fillColor: '#DB2777', fillOpacity: 0.3 }
                : rec.recordType === 'impact_zone'
                  ? { color: '#EF4444', weight: 2, dashArray: '5 4', fillColor: '#DC2626', fillOpacity: 0.18 }
                  : { color: '#0EA5E9', weight: 2, fillColor: '#0284C7', fillOpacity: 0.28 };

        const poly = L.polygon(ring, polyStyle);
        const zoneLabel =
          rec.recordType === 'cyclone_forecast_cone'
            ? 'Cyclone Forecast Uncertainty Cone'
            : rec.recordType === 'wind_zone'
              ? 'Cyclone Wind Swath Zone'
              : rec.recordType === 'storm_surge_zone'
                ? 'Storm Surge Exposure Area'
                : rec.recordType === 'impact_zone'
                  ? 'Seismic Shaking Impact Zone'
                  : 'Flood Inundation Zone';

        poly.bindPopup(
          `<div class="text-xs space-y-1">
            <div class="font-semibold text-sky-300">${escapeHtml(rec.name)}</div>
            <div>Type: ${escapeHtml(zoneLabel)}</div>
            <div>Status: ${escapeHtml(rec.accessibilityStatus)}</div>
            <div>Source: ${escapeHtml(rec.sourceDataset)}</div>
            ${rec.capacityInfo ? `<div class="text-slate-300">${escapeHtml(rec.capacityInfo)}</div>` : ''}
          </div>`
        );
        poly.addTo(group);
      } else if (rec.geometryType === 'LineString' && Array.isArray(rec.coordinates)) {
        const line = (rec.coordinates as number[][]).map(
          ([lon, lat]) => [lat, lon] as [number, number]
        );
        boundsPoints.push(...line);
        const isCycloneTrack = rec.recordType === 'cyclone_track';
        const isForecastTrack = isCycloneTrack && rec.name.toLowerCase().includes('forecast');
        const isEvacRoute = rec.recordType === 'evacuation_route';
        const color = isCycloneTrack
          ? isForecastTrack
            ? '#FBBF24'
            : '#F59E0B'
          : isEvacRoute
            ? '#10B981'
            : rec.accessibilityStatus === 'flood_submerged'
              ? '#EF4444'
              : rec.accessibilityStatus === 'partially_blocked'
                ? '#F59E0B'
                : '#10B981';

        const polyline = L.polyline(line, {
          color,
          weight: isCycloneTrack ? 4 : 5,
          opacity: 0.9,
          dashArray: isForecastTrack
            ? '8 6'
            : rec.accessibilityStatus === 'flood_submerged'
              ? '6 6'
              : undefined,
        });
        polyline.bindPopup(
          `<div class="text-xs space-y-1">
            <div class="font-semibold text-white">${escapeHtml(rec.name)}</div>
            <div>Layer: <span class="font-semibold">${escapeHtml(rec.recordType.replace(/_/g, ' '))}</span></div>
            <div>Status: <span class="font-semibold">${escapeHtml(rec.accessibilityStatus)}</span></div>
            ${rec.capacityInfo ? `<div>${escapeHtml(rec.capacityInfo)}</div>` : ''}
          </div>`
        );
        polyline.addTo(group);
      } else {
        const lat = rec.latitude;
        const lon = rec.longitude;
        boundsPoints.push([lat, lon]);
        const color = INFRA_COLORS[rec.recordType] ?? '#94A3B8';

        if (rec.recordType === 'seismic_epicenter') {
          L.circleMarker([lat, lon], {
            radius: 18,
            color: '#EF4444',
            weight: 2,
            fillColor: '#EF4444',
            fillOpacity: 0.16,
          }).addTo(group);
        }

        const marker = L.circleMarker([lat, lon], {
          radius: rec.recordType === 'seismic_epicenter' ? 10 : 8,
          color: rec.recordType === 'seismic_epicenter' ? '#FEF08A' : '#080D1A',
          weight: 2,
          fillColor: color,
          fillOpacity: 0.95,
        });
        marker.bindPopup(
          `<div class="text-xs space-y-1">
            <div class="font-semibold text-white">${escapeHtml(rec.name)}</div>
            <div>Layer: ${escapeHtml(rec.recordType.replace(/_/g, ' '))}</div>
            <div>Status: ${escapeHtml(rec.accessibilityStatus)}</div>
            ${rec.capacityInfo ? `<div>${escapeHtml(rec.capacityInfo)}</div>` : ''}
            <div class="font-mono text-[11px] text-slate-400">${lat.toFixed(5)}, ${lon.toFixed(5)}</div>
          </div>`
        );
        marker.addTo(group);
      }
    }

    // Cyclone track waypoint markers if telemetry exists
    if (showCycloneLayers && mission.cycloneTelemetry?.trackPoints?.length) {
      for (const tp of mission.cycloneTelemetry.trackPoints) {
        boundsPoints.push([tp.latitude, tp.longitude]);
        const marker = L.circleMarker([tp.latitude, tp.longitude], {
          radius: tp.kind === 'current' ? 10 : 6,
          color: tp.kind === 'current' ? '#FFFFFF' : '#080D1A',
          weight: tp.kind === 'current' ? 2.5 : 1.5,
          fillColor:
            tp.kind === 'current' ? '#EF4444' : tp.kind === 'forecast' ? '#FBBF24' : '#38BDF8',
          fillOpacity: 0.95,
        });
        marker.bindPopup(
          `<div class="text-xs space-y-1">
            <div class="font-semibold text-amber-300">${escapeHtml(mission.cycloneTelemetry.cycloneName)} — ${escapeHtml(tp.timestamp)}</div>
            <div>Category: ${escapeHtml(tp.categoryLabel)} (${escapeHtml(tp.kind)})</div>
            <div>Wind: ${tp.windSpeedKmh} km/h · Pressure: ${tp.pressureHpa ?? 'N/A'} hPa</div>
          </div>`
        );
        marker.addTo(group);
      }
    }

    // Earthquake aftershock markers if telemetry exists
    if (showSeismicLayers && mission.earthquakeTelemetry?.aftershocks?.length) {
      for (const as of mission.earthquakeTelemetry.aftershocks) {
        boundsPoints.push([as.latitude, as.longitude]);
        const marker = L.circleMarker([as.latitude, as.longitude], {
          radius: Math.max(5, Math.min(11, as.magnitude * 1.6)),
          color: '#FFFFFF',
          weight: 1.5,
          fillColor: '#F97316',
          fillOpacity: 0.85,
        });
        marker.bindPopup(
          `<div class="text-xs space-y-1">
            <div class="font-semibold text-orange-300">Aftershock M ${as.magnitude.toFixed(1)}</div>
            <div>${escapeHtml(as.locationLabel)}</div>
            <div>Depth: ${as.depthKm} km · ${escapeHtml(new Date(as.timestamp).toLocaleString())}</div>
          </div>`
        );
        marker.addTo(group);
      }
    }

    // Render Georeferenced Detections (grid-clustered cleanly if > 35 points)
    if (showDetections) {
      const clusters = clusterPointsByGrid(
        locatedDetections
          .filter((d) => d.latitude !== null && d.longitude !== null)
          .map((d) => ({ lat: d.latitude as number, lon: d.longitude as number, item: d })),
        0.02
      );

      for (const cl of clusters) {
        if (cl.items.length > 1) {
          boundsPoints.push([cl.lat, cl.lon]);
          const clusterMarker = L.circleMarker([cl.lat, cl.lon], {
            radius: 12,
            color: '#F59E0B',
            weight: 2,
            fillColor: '#0F172A',
            fillOpacity: 0.92,
          });
          clusterMarker.bindPopup(
            `<div class="text-xs space-y-1">
              <div class="font-semibold text-amber-300">${cl.items.length} Clustered Detections</div>
              <div>Zoom in or inspect individual detections in AI Analysis.</div>
            </div>`
          );
          clusterMarker.addTo(group);
          continue;
        }

        const det = cl.items[0];
        if (det.latitude === null || det.longitude === null) continue;
        boundsPoints.push([det.latitude, det.longitude]);
        const color = OBJECT_COLORS[det.objectClass] ?? '#F59E0B';
        const marker = L.circleMarker([det.latitude, det.longitude], {
          radius: det.objectClass === 'person' ? 9 : 7,
          color: '#FFFFFF',
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.9,
        });
        marker.bindPopup(
          `<div class="text-xs space-y-1 min-w-[210px]">
            <div class="font-semibold text-amber-300">${escapeHtml(det.label)}</div>
            <div>Class: <span class="font-medium">${escapeHtml(det.objectClass)}</span> · Conf: <span class="font-mono">${(det.confidence * 100).toFixed(0)}%</span></div>
            <div>Damage Est.: <span class="font-medium">${escapeHtml(det.damageCategory)}</span></div>
            <div>Georef Conf.: <span class="font-mono">${(det.georeferencingConfidence * 100).toFixed(0)}%</span>${det.estimatedPositionalErrorMeters ? ` (±${det.estimatedPositionalErrorMeters}m)` : ''}</div>
            <div class="font-mono text-[11px] text-slate-300">Lat/Lon: ${det.latitude.toFixed(5)}, ${det.longitude.toFixed(5)}</div>
            <div class="font-mono text-[11px] text-slate-400">BBox: [${det.bbox.x.toFixed(2)}, ${det.bbox.y.toFixed(2)}, ${det.bbox.w.toFixed(2)}, ${det.bbox.h.toFixed(2)}]</div>
            <div class="text-slate-300">${escapeHtml(det.evidenceNote)}</div>
            ${det.isSimulated ? '<div class="text-[10px] text-amber-400 font-semibold">SIMULATED DEMONSTRATION DATA</div>' : ''}
          </div>`
        );
        marker.addTo(group);
      }
    }

    latestBoundsRef.current = boundsPoints.length > 0 ? L.latLngBounds(boundsPoints) : null;

    // Fit bounds only on initial mission load or when mission changes
    if (lastFittedMissionIdRef.current !== mission.id) {
      lastFittedMissionIdRef.current = mission.id;
      if (latestBoundsRef.current) {
        map.fitBounds(latestBoundsRef.current, { padding: [36, 36], maxZoom: isCycloneMission ? 10 : 15 });
      } else if (mission.centerLat !== null && mission.centerLon !== null) {
        map.setView([mission.centerLat, mission.centerLon], isCycloneMission ? 8 : 14);
      }
    }
  }, [
    locatedDetections,
    filteredGeo,
    showDetections,
    showCycloneLayers,
    showSeismicLayers,
    isCycloneMission,
    mission.id,
    mission.centerLat,
    mission.centerLon,
    mission.cycloneTelemetry,
    mission.earthquakeTelemetry,
  ]);

  const handleSelectBaseLayer = useCallback((mode: BaseMapMode) => {
    setTileNotice(null);
    setProviderIndex(0);
    setBaseLayer(mode);
  }, []);

  const handleFitMissionBounds = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    if (latestBoundsRef.current) {
      map.fitBounds(latestBoundsRef.current, { padding: [36, 36], maxZoom: isCycloneMission ? 10 : 15 });
    } else if (mission.centerLat !== null && mission.centerLon !== null) {
      map.setView([mission.centerLat, mission.centerLon], isCycloneMission ? 8 : 14);
    }
  }, [mission.centerLat, mission.centerLon, isCycloneMission]);

  const wrapperClass = isFullscreen
    ? 'fixed inset-0 z-50 bg-[#080D1A] p-3 sm:p-4 flex flex-col gap-3'
    : compact
      ? 'space-y-3'
      : 'max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-4';

  const mapHeightClass = isFullscreen
    ? 'w-full flex-1 min-h-0'
    : compact
      ? 'w-full h-[320px] sm:h-[360px]'
      : 'w-full h-[440px] sm:h-[600px]';

  return (
    <div className={wrapperClass}>
      {!compact && !isFullscreen && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white">Interactive Disaster Map</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {mission.name} · {locatedDetections.length} plotted detections · {unlocatedCount} unlocated excluded from map pins
            </p>
          </div>
          {mission.isSimulated && (
            <span className="text-xs font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded">
              SIMULATED DEMONSTRATION LAYER
            </span>
          )}
        </div>
      )}

      {/* Filter & Layer Bar */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="relative w-full sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search feature or facility..."
              aria-label="Search map features"
              className="bg-slate-900 border border-slate-700 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 w-full"
            />
          </div>

          <select
            aria-label="Filter by object class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value as ObjectClass | 'all')}
            className="bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400 flex-1 sm:flex-initial min-w-[140px]"
          >
            <option value="all">All Object Classes</option>
            <option value="person">People</option>
            <option value="vehicle">Vehicles</option>
            <option value="building">Buildings</option>
            <option value="road">Roads</option>
            <option value="flood_region">Flood Regions</option>
          </select>

          <select
            aria-label="Filter by damage category"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as DamageCategory | 'all')}
            className="bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400 flex-1 sm:flex-initial min-w-[150px]"
          >
            <option value="all">All Damage Levels</option>
            <option value="Severe damage">Severe damage</option>
            <option value="Possible major damage">Possible major damage</option>
            <option value="Moderate damage">Moderate damage</option>
            <option value="Possible minor damage">Possible minor damage</option>
            <option value="Minor damage">Minor damage</option>
            <option value="No visible damage">No visible damage</option>
            <option value="Unknown / requires inspection">Unknown / requires inspection</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1 text-slate-400">
            <Layers className="w-3.5 h-3.5" />
            Layers:
          </span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showDetections}
              onChange={(e) => setShowDetections(e.target.checked)}
              className="accent-amber-400"
            />
            Detections
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showFloodPolygons}
              onChange={(e) => setShowFloodPolygons(e.target.checked)}
              className="accent-amber-400"
            />
            Flood Zones
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showHospitals}
              onChange={(e) => setShowHospitals(e.target.checked)}
              className="accent-amber-400"
            />
            Hospitals
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showShelters}
              onChange={(e) => setShowShelters(e.target.checked)}
              className="accent-amber-400"
            />
            Shelters
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showRoads}
              onChange={(e) => setShowRoads(e.target.checked)}
              className="accent-amber-400"
            />
            Roads
          </label>
          {isCycloneMission && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showCycloneLayers}
                onChange={(e) => setShowCycloneLayers(e.target.checked)}
                className="accent-amber-400"
              />
              Track &amp; Surge
            </label>
          )}
          {isEarthquakeMission && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showSeismicLayers}
                onChange={(e) => setShowSeismicLayers(e.target.checked)}
                className="accent-amber-400"
              />
              Seismic &amp; Stations
            </label>
          )}

          <div className="inline-flex items-center rounded-md border border-slate-700 overflow-hidden">
            <button
              type="button"
              onClick={() => handleSelectBaseLayer('osm')}
              aria-pressed={baseLayer === 'osm'}
              className={`px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                baseLayer === 'osm'
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'bg-slate-900 text-slate-300 hover:text-white'
              }`}
            >
              Street Map
            </button>
            <button
              type="button"
              onClick={() => handleSelectBaseLayer('satellite')}
              aria-pressed={baseLayer === 'satellite'}
              className={`px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                baseLayer === 'satellite'
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'bg-slate-900 text-slate-300 hover:text-white'
              }`}
            >
              Satellite
            </button>
          </div>

          <button
            type="button"
            onClick={handleFitMissionBounds}
            title="Recenter map to mission detections"
            aria-label="Recenter map"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-700 bg-slate-900 text-slate-300 hover:text-white text-[11px] cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Fit</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            aria-label={isFullscreen ? 'Exit fullscreen map' : 'Expand map to fullscreen'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-700 bg-slate-900 text-slate-300 hover:text-white text-[11px] cursor-pointer"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit Fullscreen</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Fullscreen</span>
              </>
            )}
          </button>

          {compact && onOpenFullMap && !isFullscreen && (
            <button
              type="button"
              onClick={onOpenFullMap}
              className="text-amber-400 hover:text-amber-300 font-semibold ml-1 cursor-pointer"
            >
              Expand View
            </button>
          )}
        </div>
      </div>

      {/* Tile Provider Warning / Fallback Notification */}
      {tileNotice && (
        <div
          role="status"
          className={`rounded-lg border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 shrink-0 ${
            tileNotice.type === 'error'
              ? 'bg-red-500/10 border-red-500/30 text-red-200'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{tileNotice.message}</span>
          </div>
          <div className="flex items-center gap-2">
            {tileNotice.canRetrySatellite && (
              <button
                type="button"
                onClick={() => handleSelectBaseLayer('satellite')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-400 text-slate-950 font-semibold hover:bg-amber-300 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Retry Satellite
              </button>
            )}
            <button
              type="button"
              onClick={() => setTileNotice(null)}
              aria-label="Dismiss map notification"
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Map Viewport — osm-dark-tiles lives ONLY on this wrapper so React never overwrites Leaflet's container classes */}
      <div
        className={`relative rounded-xl overflow-hidden border border-slate-800 bg-[#080D1A] ${
          isFullscreen ? 'flex-1 min-h-0 flex flex-col' : ''
        }`}
      >
        <div
          className={`relative ${mapHeightClass} ${baseLayer === 'osm' ? 'osm-dark-tiles' : ''}`}
        >
          <div
            ref={mapContainerRef}
            data-testid="disaster-leaflet-map"
            data-baselayer={baseLayer}
            className="w-full h-full"
          />

          {isTilesLoading && (
            <div
              aria-live="polite"
              className="pointer-events-none absolute top-3 right-3 z-[500] inline-flex items-center gap-1.5 rounded-md bg-[#0F172A]/90 border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-200 shadow-lg"
            >
              <Loader2 className="w-3 h-3 text-amber-400 animate-spin" />
              <span>{baseLayer === 'satellite' ? 'Loading satellite imagery...' : 'Loading street tiles...'}</span>
            </div>
          )}
        </div>

        {/* Compact Legend */}
        <div className="bg-[#0B1222]/95 border-t border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-4 text-[11px] text-slate-300 shrink-0">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> People
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" /> Buildings
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" /> Vehicles
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Hospitals
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-500 inline-block" /> Shelters
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-red-500 inline-block" /> Blocked Road
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-emerald-500 inline-block" /> Clear Corridor
            </span>
            {isCycloneMission && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-amber-400 inline-block" /> Cyclone Track
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-pink-500 inline-block" /> Storm Surge
                </span>
              </>
            )}
            {isEarthquakeMission && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" /> Epicentre
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block" /> Seismic Station
                </span>
              </>
            )}
          </div>
          {unlocatedCount > 0 && (
            <span className="inline-flex items-center gap-1 text-amber-300">
              <MapPin className="w-3 h-3" />
              {unlocatedCount} unlocated detection(s) withheld (missing GNSS)
            </span>
          )}
        </div>
      </div>
    </div>
  );
});
DisasterMapView.displayName = 'DisasterMapView';
