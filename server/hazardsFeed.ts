import {
  parseGdacsCycloneFeed,
  parseUsgsEarthquakeFeed,
  type GdacsFeedRaw,
  type UsgsFeedRaw,
} from '../src/lib/hazards';
import type { LiveCycloneEvent, LiveEarthquakeEvent } from '../src/types/disastera';

const USGS_M45_WEEK_URL =
  'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson';
const GDACS_TC_URL =
  'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC&limit=10';

const CACHE_TTL_MS = 5 * 60 * 1000;

interface FeedCache<T> {
  fetchedAt: number;
  sourceStatus: 'LIVE' | 'UNAVAILABLE';
  sourceName: string;
  errorMessage: string | null;
  items: T[];
}

let eqCache: FeedCache<LiveEarthquakeEvent> | null = null;
let cyCache: FeedCache<LiveCycloneEvent> | null = null;

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5500): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AIDRIX-Disaster-Intelligence/1.0',
      },
    });
    if (!res.ok) {
      throw new Error(`Feed HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function getLiveEarthquakeFeed(forceRefresh = false): Promise<{
  sourceStatus: 'LIVE' | 'UNAVAILABLE';
  sourceName: string;
  fetchedAt: string;
  errorMessage: string | null;
  events: LiveEarthquakeEvent[];
}> {
  const now = Date.now();
  if (!forceRefresh && eqCache && now - eqCache.fetchedAt < CACHE_TTL_MS) {
    return {
      sourceStatus: eqCache.sourceStatus,
      sourceName: eqCache.sourceName,
      fetchedAt: new Date(eqCache.fetchedAt).toISOString(),
      errorMessage: eqCache.errorMessage,
      events: eqCache.items,
    };
  }

  try {
    const raw = await fetchJsonWithTimeout<UsgsFeedRaw>(USGS_M45_WEEK_URL, 6000);
    const events = parseUsgsEarthquakeFeed(raw);
    eqCache = {
      fetchedAt: now,
      sourceStatus: 'LIVE',
      sourceName: 'USGS Earthquake Hazards Program (M4.5+ Past 7 Days)',
      errorMessage: null,
      items: events,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach USGS feed';
    eqCache = {
      fetchedAt: now,
      sourceStatus: 'UNAVAILABLE',
      sourceName: 'USGS Earthquake Hazards Program (Unavailable)',
      errorMessage: msg,
      items: eqCache?.items ?? [],
    };
  }

  return {
    sourceStatus: eqCache.sourceStatus,
    sourceName: eqCache.sourceName,
    fetchedAt: new Date(eqCache.fetchedAt).toISOString(),
    errorMessage: eqCache.errorMessage,
    events: eqCache.items,
  };
}

export async function getLiveCycloneFeed(forceRefresh = false): Promise<{
  sourceStatus: 'LIVE' | 'UNAVAILABLE';
  sourceName: string;
  fetchedAt: string;
  errorMessage: string | null;
  cyclones: LiveCycloneEvent[];
}> {
  const now = Date.now();
  if (!forceRefresh && cyCache && now - cyCache.fetchedAt < CACHE_TTL_MS) {
    return {
      sourceStatus: cyCache.sourceStatus,
      sourceName: cyCache.sourceName,
      fetchedAt: new Date(cyCache.fetchedAt).toISOString(),
      errorMessage: cyCache.errorMessage,
      cyclones: cyCache.items,
    };
  }

  try {
    const raw = await fetchJsonWithTimeout<GdacsFeedRaw>(GDACS_TC_URL, 6000);
    const cyclones = parseGdacsCycloneFeed(raw);
    cyCache = {
      fetchedAt: now,
      sourceStatus: 'LIVE',
      sourceName: 'GDACS Global Disaster Alert & Coordination System (Tropical Cyclones)',
      errorMessage: null,
      items: cyclones,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach GDACS cyclone feed';
    cyCache = {
      fetchedAt: now,
      sourceStatus: 'UNAVAILABLE',
      sourceName: 'GDACS Tropical Cyclones (Unavailable)',
      errorMessage: msg,
      items: cyCache?.items ?? [],
    };
  }

  return {
    sourceStatus: cyCache.sourceStatus,
    sourceName: cyCache.sourceName,
    fetchedAt: new Date(cyCache.fetchedAt).toISOString(),
    errorMessage: cyCache.errorMessage,
    cyclones: cyCache.items,
  };
}
