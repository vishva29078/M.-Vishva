import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clusterPointsByGrid,
  computeEpicenterDistanceKm,
  filterEarthquakeEvents,
  mapMissionCategoryToUnifiedHazard,
  parseGdacsCycloneFeed,
  parseUsgsEarthquakeFeed,
  summarizeMultiHazardMissions,
} from './hazards';
import type { LiveEarthquakeEvent, Mission } from '../types/disastera';

test('parseUsgsEarthquakeFeed normalizes valid USGS GeoJSON features and excludes malformed rows', () => {
  const events = parseUsgsEarthquakeFeed({
    type: 'FeatureCollection',
    features: [
      {
        id: 'us7000test1',
        properties: {
          mag: 6.2,
          place: '18 km NE of Bhuj, India',
          time: 1796000000000,
          title: 'M 6.2 - 18 km NE of Bhuj, India',
          url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us7000test1',
          tsunami: 0,
          alert: 'orange',
          status: 'reviewed',
        },
        geometry: { type: 'Point', coordinates: [69.78, 23.36, 14.5] },
      },
      {
        id: 'bad-row',
        properties: { mag: null },
        geometry: { type: 'Point', coordinates: [10] },
      },
    ],
  });

  assert.equal(events.length, 1);
  assert.equal(events[0].id, 'us7000test1');
  assert.equal(events[0].magnitude, 6.2);
  assert.equal(events[0].depthKm, 14.5);
  assert.equal(events[0].isSimulated, false);
});

test('parseGdacsCycloneFeed parses Bay of Bengal coordinates and labels basin accurately', () => {
  const cyclones = parseGdacsCycloneFeed({
    type: 'FeatureCollection',
    features: [
      {
        properties: {
          eventid: 1001,
          eventname: 'DANA-26',
          alertlevel: 'Orange',
          fromdate: '2026-11-28',
          todate: '2026-11-30',
          country: 'India',
          severitydata: { severity: 115, severityunit: 'km/h', severitytext: 'Wind 115 km/h' },
        },
        geometry: { type: 'Point', coordinates: [80.85, 13.42] },
      },
    ],
  });

  assert.equal(cyclones.length, 1);
  assert.equal(cyclones[0].name, 'DANA-26');
  assert.equal(cyclones[0].maxWindKmh, 115);
  assert.match(cyclones[0].basin, /North Indian Ocean/);
  assert.equal(cyclones[0].isSimulated, false);
});

test('computeEpicenterDistanceKm computes realistic distance', () => {
  const km = computeEpicenterDistanceKm(13.0827, 80.2707, 13.0355, 80.2337);
  assert.ok(km > 5 && km < 8);
});

test('filterEarthquakeEvents filters by magnitude, date window, and region query', () => {
  const nowMs = Date.UTC(2026, 10, 30, 12, 0, 0);
  const sample: LiveEarthquakeEvent[] = [
    {
      id: 'eq-1',
      title: 'M 6.1 - Andaman Islands',
      place: 'Andaman Islands, India region',
      magnitude: 6.1,
      depthKm: 12,
      lat: 11.7,
      lon: 92.7,
      timestamp: new Date(nowMs - 2 * 86400 * 1000).toISOString(),
      tsunamiWarning: false,
      alertLevel: 'yellow',
      status: 'reviewed',
      sourceLabel: 'USGS',
      sourceUrl: 'https://earthquake.usgs.gov',
      isSimulated: false,
    },
    {
      id: 'eq-2',
      title: 'M 4.6 - Chile Coast',
      place: 'Off the coast of Chile',
      magnitude: 4.6,
      depthKm: 35,
      lat: -33.1,
      lon: -72.1,
      timestamp: new Date(nowMs - 10 * 86400 * 1000).toISOString(),
      tsunamiWarning: false,
      alertLevel: null,
      status: 'reviewed',
      sourceLabel: 'USGS',
      sourceUrl: 'https://earthquake.usgs.gov',
      isSimulated: false,
    },
  ];

  const filtered = filterEarthquakeEvents(sample, {
    minMagnitude: 5.0,
    regionQuery: 'india',
    daysBack: 7,
    nowMs,
  });

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'eq-1');
});

test('summarizeMultiHazardMissions separates Flood, Cyclone, and Earthquake missions', () => {
  const base: Omit<Mission, 'id' | 'name' | 'category'> = {
    description: 'test',
    locationName: 'Test Region',
    status: 'Completed',
    severityLevel: 'High',
    centerLat: 13.0,
    centerLon: 80.2,
    affectedAreaSqKm: 12,
    isSimulated: true,
    analysisMode: 'SIMULATED_DEMO',
    createdBy: 'tester',
    createdAt: '2026-11-30T00:00:00Z',
    updatedAt: '2026-11-30T00:00:00Z',
  };
  const missions: Mission[] = [
    { ...base, id: 'm1', name: 'Flood Demo', category: 'Flood' },
    { ...base, id: 'm2', name: 'Cyclone Demo', category: 'Cyclone' },
    { ...base, id: 'm3', name: 'Earthquake Demo', category: 'Earthquake' },
  ];

  assert.equal(mapMissionCategoryToUnifiedHazard('Cyclone'), 'Cyclone');
  const summary = summarizeMultiHazardMissions(missions);
  assert.equal(summary.length, 3);
  assert.equal(summary[0].activeMission?.id, 'm1');
  assert.equal(summary[1].activeMission?.id, 'm2');
  assert.equal(summary[2].activeMission?.id, 'm3');
});

test('clusterPointsByGrid groups dense datasets cleanly while preserving sparse points', () => {
  const dense = Array.from({ length: 60 }, (_, idx) => ({
    lat: 13.0 + (idx % 2) * 0.001,
    lon: 80.2 + (idx % 2) * 0.001,
    item: idx,
  }));
  const clusters = clusterPointsByGrid(dense, 0.02);
  assert.ok(clusters.length < dense.length);
  const totalItems = clusters.reduce((s, c) => s + c.items.length, 0);
  assert.equal(totalItems, 60);
});
