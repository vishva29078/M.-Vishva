import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TILE_PROVIDERS,
  buildRetryTileUrl,
  getTileProvider,
  resolveTileFailure,
} from './mapTiles';

test('satellite and osm tile providers have valid URL templates and attributions', () => {
  const sat = getTileProvider('satellite', 0);
  assert.ok(sat.url.includes('{z}') && sat.url.includes('{y}') && sat.url.includes('{x}'));
  assert.ok(sat.url.startsWith('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/'));
  assert.ok(sat.attribution.includes('Esri'));
  assert.ok(sat.maxNativeZoom <= sat.maxZoom);

  const osm = getTileProvider('osm', 0);
  assert.ok(osm.url.includes('{z}') && osm.url.includes('{x}') && osm.url.includes('{y}'));
  assert.ok(osm.attribution.includes('OpenStreetMap'));
});

test('buildRetryTileUrl appends or updates _retry query param cleanly', () => {
  const base = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/14/7593/11843';
  const r1 = buildRetryTileUrl(base, 1);
  assert.equal(r1, `${base}?_retry=1`);
  const r2 = buildRetryTileUrl(r1, 2);
  assert.equal(r2, `${base}?_retry=2`);
});

test('resolveTileFailure switches to secondary satellite provider before falling back to street map', () => {
  const belowThreshold = resolveTileFailure({
    mode: 'satellite',
    providerIndex: 0,
    loadedCount: 0,
    errorCount: 2,
  });
  assert.equal(belowThreshold.action, 'none');

  const step1 = resolveTileFailure({
    mode: 'satellite',
    providerIndex: 0,
    loadedCount: 0,
    errorCount: 4,
  });
  assert.equal(step1.action, 'switch_secondary_provider');
  assert.equal(step1.nextMode, 'satellite');
  assert.equal(step1.nextProviderIndex, 1);

  const step2 = resolveTileFailure({
    mode: 'satellite',
    providerIndex: TILE_PROVIDERS.satellite.length - 1,
    loadedCount: 0,
    errorCount: 4,
  });
  assert.equal(step2.action, 'fallback_to_osm');
  assert.equal(step2.nextMode, 'osm');
  assert.equal(step2.nextProviderIndex, 0);
  assert.ok(step2.message && step2.message.includes('Street Map fallback'));
});

test('resolveTileFailure does not fallback when some tiles already loaded successfully', () => {
  const res = resolveTileFailure({
    mode: 'satellite',
    providerIndex: 0,
    loadedCount: 3,
    errorCount: 5,
  });
  assert.equal(res.action, 'none');
});
