import { haversineDistanceMeters } from './georeferencing';
import type {
  DisasterCategory,
  LiveCycloneEvent,
  LiveEarthquakeEvent,
  Mission,
  UnifiedHazardType,
} from '../types/disastera';

export interface UsgsFeatureRaw {
  id?: string;
  properties?: {
    mag?: number | null;
    place?: string | null;
    time?: number | null;
    title?: string | null;
    url?: string | null;
    tsunami?: number | null;
    alert?: string | null;
    status?: string | null;
  };
  geometry?: {
    type?: string;
    coordinates?: number[];
  };
}

export interface UsgsFeedRaw {
  type?: string;
  features?: UsgsFeatureRaw[];
}

export interface GdacsFeatureRaw {
  properties?: {
    eventid?: number | string;
    eventname?: string;
    name?: string;
    alertlevel?: string;
    fromdate?: string;
    todate?: string;
    country?: string;
    url?: { report?: string } | string;
    severitydata?: {
      severity?: number;
      severitytext?: string;
      severityunit?: string;
    };
  };
  geometry?: {
    type?: string;
    coordinates?: number[] | number[][][];
  };
}

export interface GdacsFeedRaw {
  type?: string;
  features?: GdacsFeatureRaw[];
}

export function computeEpicenterDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const meters = haversineDistanceMeters(lat1, lon1, lat2, lon2);
  return Number((meters / 1000).toFixed(1));
}

export function parseUsgsEarthquakeFeed(raw: UsgsFeedRaw): LiveEarthquakeEvent[] {
  if (!raw || !Array.isArray(raw.features)) return [];
  const events: LiveEarthquakeEvent[] = [];

  for (const f of raw.features) {
    const coords = f.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    const depthKm = Number.isFinite(Number(coords[2])) ? Number(Number(coords[2]).toFixed(1)) : 10;
    const mag = Number(f.properties?.mag);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(mag)) continue;

    const timeMs = Number(f.properties?.time);
    const isoTime = Number.isFinite(timeMs) ? new Date(timeMs).toISOString() : new Date().toISOString();

    events.push({
      id: String(f.id || `usgs-${lat}-${lon}-${isoTime}`),
      title: String(f.properties?.title || `M ${mag.toFixed(1)} Earthquake`),
      place: String(f.properties?.place || 'Unknown region'),
      magnitude: Number(mag.toFixed(1)),
      depthKm,
      lat: Number(lat.toFixed(4)),
      lon: Number(lon.toFixed(4)),
      timestamp: isoTime,
      tsunamiWarning: Number(f.properties?.tsunami) === 1,
      alertLevel: f.properties?.alert ? String(f.properties.alert) : null,
      status: String(f.properties?.status || 'reviewed'),
      sourceLabel: 'USGS Live Seismic Feed',
      sourceUrl: String(f.properties?.url || 'https://earthquake.usgs.gov/'),
      isSimulated: false,
    });
  }

  return events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

export function parseGdacsCycloneFeed(raw: GdacsFeedRaw): LiveCycloneEvent[] {
  if (!raw || !Array.isArray(raw.features)) return [];
  const events: LiveCycloneEvent[] = [];

  for (const f of raw.features) {
    const props = f.properties;
    const coords = f.geometry?.coordinates;
    if (!props || !Array.isArray(coords)) continue;

    let lon = 0;
    let lat = 0;
    if (f.geometry?.type === 'Point' && typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      lon = Number(coords[0]);
      lat = Number(coords[1]);
    } else {
      continue;
    }

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const sev = props.severitydata;
    const maxWindKmh =
      sev?.severity && String(sev.severityunit || '').toLowerCase().includes('km')
        ? Number(sev.severity)
        : null;

    const urlObj = props.url;
    const sourceUrl =
      typeof urlObj === 'string'
        ? urlObj
        : typeof urlObj?.report === 'string'
          ? urlObj.report
          : 'https://www.gdacs.org/';

    events.push({
      id: String(props.eventid || `gdacs-${props.eventname || 'tc'}-${lat}`),
      name: String(props.eventname || props.name || 'Tropical Cyclone'),
      basin: lon >= 45 && lon <= 100 && lat >= 0 && lat <= 30 ? 'North Indian Ocean (Bay of Bengal / Arabian Sea)' : 'Global Tropical Basin',
      alertLevel: String(props.alertlevel || 'Green'),
      severityText: String(sev?.severitytext || 'Tropical Cyclone advisory monitored via GDACS'),
      lat: Number(lat.toFixed(3)),
      lon: Number(lon.toFixed(3)),
      maxWindKmh,
      fromDate: String(props.fromdate || ''),
      toDate: String(props.todate || ''),
      affectedCountries: String(props.country || 'Oceanic / Coastal region'),
      sourceLabel: 'GDACS Tropical Cyclone Feed',
      sourceUrl,
      isSimulated: false,
    });
  }

  return events;
}

export interface EarthquakeFilterOptions {
  minMagnitude: number;
  regionQuery: string;
  daysBack: number;
  nowMs?: number;
}

export function filterEarthquakeEvents(
  events: LiveEarthquakeEvent[],
  opts: EarthquakeFilterOptions
): LiveEarthquakeEvent[] {
  const now = opts.nowMs ?? Date.now();
  const cutoffMs = opts.daysBack > 0 ? now - opts.daysBack * 86400 * 1000 : 0;
  const query = opts.regionQuery.trim().toLowerCase();

  return events.filter((ev) => {
    if (ev.magnitude < opts.minMagnitude) return false;
    if (cutoffMs > 0 && new Date(ev.timestamp).getTime() < cutoffMs) return false;
    if (
      query &&
      !ev.place.toLowerCase().includes(query) &&
      !ev.title.toLowerCase().includes(query) &&
      !ev.id.toLowerCase().includes(query)
    ) {
      return false;
    }
    return true;
  });
}

export function mapMissionCategoryToUnifiedHazard(category: DisasterCategory): UnifiedHazardType {
  if (category === 'Cyclone') return 'Cyclone';
  if (category === 'Earthquake') return 'Earthquake';
  return 'Flood';
}

export interface HazardOverviewSummary {
  hazard: UnifiedHazardType;
  missionCount: number;
  activeMission: Mission | null;
  verifiedStatusLabel: string;
}

export function summarizeMultiHazardMissions(missions: Mission[]): HazardOverviewSummary[] {
  const hazards: UnifiedHazardType[] = ['Flood', 'Cyclone', 'Earthquake'];
  return hazards.map((hazard) => {
    const matching = missions.filter((m) => mapMissionCategoryToUnifiedHazard(m.category) === hazard);
    const active =
      matching.find((m) => m.status === 'Completed' && m.isSimulated) ??
      matching[0] ??
      null;

    let verifiedStatusLabel = 'Standby';
    if (active) {
      verifiedStatusLabel = active.isSimulated
        ? `${active.status} · Simulated Demo`
        : `${active.status} · Operator Mission`;
    }

    return {
      hazard,
      missionCount: matching.length,
      activeMission: active,
      verifiedStatusLabel,
    };
  });
}

/**
 * Spatial grid clustering for large point datasets so Leaflet renders smoothly at 60 FPS.
 */
export interface ClusterPointItem<T> {
  lat: number;
  lon: number;
  item: T;
}

export interface SpatialCluster<T> {
  lat: number;
  lon: number;
  items: T[];
}

export function clusterPointsByGrid<T>(
  points: ClusterPointItem<T>[],
  cellSizeDeg = 0.05
): SpatialCluster<T>[] {
  if (points.length <= 35) {
    return points.map((p) => ({ lat: p.lat, lon: p.lon, items: [p.item] }));
  }
  const safeCell = Math.max(0.002, cellSizeDeg);
  const buckets = new Map<string, ClusterPointItem<T>[]>();
  for (const pt of points) {
    const gx = Math.floor(pt.lon / safeCell);
    const gy = Math.floor(pt.lat / safeCell);
    const key = `${gx}:${gy}`;
    const existing = buckets.get(key);
    if (existing) existing.push(pt);
    else buckets.set(key, [pt]);
  }
  const clusters: SpatialCluster<T>[] = [];
  for (const group of buckets.values()) {
    const avgLat = group.reduce((s, p) => s + p.lat, 0) / group.length;
    const avgLon = group.reduce((s, p) => s + p.lon, 0) / group.length;
    clusters.push({
      lat: Number(avgLat.toFixed(6)),
      lon: Number(avgLon.toFixed(6)),
      items: group.map((g) => g.item),
    });
  }
  return clusters;
}
