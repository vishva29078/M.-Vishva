import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDetectionsGeoJson,
  evaluateGeoreferencingAccuracy,
  haversineDistanceMeters,
  projectSatelliteBboxToGround,
  projectUavBboxToGround,
} from './georeferencing';
import type { DetectionRecord, UavMetadata } from '../types/disastera';

const SAMPLE_UAV: UavMetadata = {
  latitude: 13.0418,
  longitude: 80.2341,
  altitudeMeters: 120,
  yawDeg: 0, // North
  pitchDeg: -90, // Straight Nadir
  rollDeg: 0,
  intrinsics: {
    focalLengthMm: 24,
    sensorWidthMm: 36,
    sensorHeightMm: 24,
    imageWidthPx: 4000,
    imageHeightPx: 3000,
  },
};

test('projectUavBboxToGround returns unlocated when UAV metadata is missing', () => {
  const res = projectUavBboxToGround({ x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, null);
  assert.equal(res.status, 'unlocated');
  assert.equal(res.latitude, null);
  assert.equal(res.longitude, null);
});

test('projectUavBboxToGround projects principal point center at nadir to UAV coordinate', () => {
  const res = projectUavBboxToGround({ x: 0.45, y: 0.45, w: 0.1, h: 0.1 }, SAMPLE_UAV);
  assert.equal(res.status, 'located');
  assert.ok(res.latitude !== null && res.longitude !== null);
  const dist = haversineDistanceMeters(
    SAMPLE_UAV.latitude,
    SAMPLE_UAV.longitude,
    res.latitude!,
    res.longitude!
  );
  assert.ok(dist < 0.5, `Expected nadir center within 0.5m, got ${dist}m`);
});

test('projectUavBboxToGround projects off-center object away from UAV GNSS coordinate', () => {
  // Object in upper-right quadrant (north and east when yaw=0, nadir)
  const res = projectUavBboxToGround({ x: 0.7, y: 0.1, w: 0.1, h: 0.1 }, SAMPLE_UAV);
  assert.equal(res.status, 'located');
  assert.ok(res.latitude! > SAMPLE_UAV.latitude, 'Expected latitude north of UAV');
  assert.ok(res.longitude! > SAMPLE_UAV.longitude, 'Expected longitude east of UAV');
  const dist = haversineDistanceMeters(
    SAMPLE_UAV.latitude,
    SAMPLE_UAV.longitude,
    res.latitude!,
    res.longitude!
  );
  assert.ok(dist > 25, `Expected off-center projection > 25m away, got ${dist}m`);
});

test('projectSatelliteBboxToGround maps pixel coordinate via affine geotransform', () => {
  const res = projectSatelliteBboxToGround(
    { x: 0.25, y: 0.25, w: 0.5, h: 0.5 },
    {
      originLon: 80.22,
      pixelWidthDeg: 0.00001,
      rowRotation: 0,
      originLat: 13.06,
      colRotation: 0,
      pixelHeightDeg: -0.00001,
      imageWidthPx: 1000,
      imageHeightPx: 1000,
    }
  );
  assert.equal(res.status, 'located');
  assert.equal(res.longitude, 80.225);
  assert.equal(res.latitude, 13.055);
});

test('evaluateGeoreferencingAccuracy returns null targetAchieved without ground truth', () => {
  const evalEmpty = evaluateGeoreferencingAccuracy([], []);
  assert.equal(evalEmpty.targetAchieved, null);
  assert.equal(evalEmpty.meanPositionalErrorMeters, null);
});

test('evaluateGeoreferencingAccuracy validates <= 10m target against ground truth', () => {
  const dets: DetectionRecord[] = [
    {
      id: 'd1',
      missionId: 'm1',
      fileId: 'f1',
      objectClass: 'building',
      label: 'Structure A',
      confidence: 0.9,
      bbox: { x: 0.1, y: 0.1, w: 0.2, h: 0.2 },
      frameIndex: 0,
      timestamp: '2026-11-30T10:00:00Z',
      latitude: 13.0418,
      longitude: 80.2341,
      altitudeMeters: 0,
      georeferencingStatus: 'located',
      georeferencingConfidence: 0.9,
      estimatedPositionalErrorMeters: 3.2,
      damageCategory: 'Possible major damage',
      damageConfidence: 0.85,
      evidenceNote: 'Waterline visible',
      isSimulated: true,
    },
    {
      id: 'd2',
      missionId: 'm1',
      fileId: 'f1',
      objectClass: 'vehicle',
      label: 'Unlocated Vehicle',
      confidence: 0.8,
      bbox: { x: 0.3, y: 0.3, w: 0.1, h: 0.1 },
      frameIndex: 0,
      timestamp: '2026-11-30T10:00:00Z',
      latitude: null,
      longitude: null,
      altitudeMeters: null,
      georeferencingStatus: 'unlocated',
      georeferencingConfidence: 0,
      estimatedPositionalErrorMeters: null,
      damageCategory: 'Unknown / requires inspection',
      damageConfidence: 0.5,
      evidenceNote: 'No GNSS',
      isSimulated: true,
    },
  ];

  const evalPass = evaluateGeoreferencingAccuracy(dets, [
    {
      detectionId: 'd1',
      trueLatitude: 13.04183,
      trueLongitude: 80.23412,
      label: 'Structure A GT',
    },
  ]);

  assert.equal(evalPass.evaluatedCount, 1);
  assert.ok(evalPass.meanPositionalErrorMeters !== null && evalPass.meanPositionalErrorMeters < 10);
  assert.equal(evalPass.targetAchieved, true);

  const geojson = buildDetectionsGeoJson(dets);
  assert.equal(geojson.features.length, 1);
  assert.equal(geojson.metadata.unlocatedExcluded, 1);
});
