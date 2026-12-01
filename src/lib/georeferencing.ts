import type {
  AccuracyEvaluationResult,
  BoundingBoxNormalized,
  DetectionRecord,
  GroundTruthReference,
  SatelliteGeoTransform,
  UavMetadata,
} from '../types/disastera';

const EARTH_RADIUS_METERS = 6371000;
const METERS_PER_DEG_LAT = 111320;

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Haversine distance between two WGS84 coordinates in meters.
 */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const phi1 = degToRad(lat1);
  const phi2 = degToRad(lat2);
  const dPhi = degToRad(lat2 - lat1);
  const dLambda = degToRad(lon2 - lon1);

  const a =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export interface GeoreferenceProjectionOutput {
  latitude: number | null;
  longitude: number | null;
  altitudeMeters: number | null;
  status: 'located' | 'unlocated' | 'low_confidence';
  confidence: number;
  estimatedPositionalErrorMeters: number | null;
  reason?: string;
}

/**
 * Projects a normalized bounding box center from a UAV image onto ground WGS84
 * coordinates using pinhole camera intrinsics + gimbal Euler orientation (yaw, pitch, roll).
 *
 * Never invents coordinates when GNSS or camera intrinsics are missing,
 * and never assumes the drone's GNSS point equals the ground object's coordinate.
 */
export function projectUavBboxToGround(
  bbox: BoundingBoxNormalized,
  uav: UavMetadata | null | undefined
): GeoreferenceProjectionOutput {
  if (
    !uav ||
    !Number.isFinite(uav.latitude) ||
    !Number.isFinite(uav.longitude) ||
    !Number.isFinite(uav.altitudeMeters) ||
    uav.altitudeMeters <= 0 ||
    !uav.intrinsics ||
    uav.intrinsics.focalLengthMm <= 0 ||
    uav.intrinsics.sensorWidthMm <= 0 ||
    uav.intrinsics.sensorHeightMm <= 0
  ) {
    return {
      latitude: null,
      longitude: null,
      altitudeMeters: null,
      status: 'unlocated',
      confidence: 0,
      estimatedPositionalErrorMeters: null,
      reason: 'Missing valid UAV GNSS altitude or camera intrinsic parameters',
    };
  }

  // Normalized center in image coordinates (-0.5..+0.5 from optical principal point)
  const cxNorm = bbox.x + bbox.w / 2 - 0.5;
  const cyNorm = bbox.y + bbox.h / 2 - 0.5;

  // Sensor plane offsets in millimeters
  const sxMm = cxNorm * uav.intrinsics.sensorWidthMm;
  const syMm = -cyNorm * uav.intrinsics.sensorHeightMm; // +y up in camera frame

  // Camera ray in camera frame (z forward along optical axis, x right, y up)
  const fMm = uav.intrinsics.focalLengthMm;
  const rayCam = { x: sxMm / fMm, y: syMm / fMm, z: 1.0 };

  // Apply pitch (tilt from horizon: -90 = straight down nadir, -45 = oblique forward)
  // Convert pitch so nadir = 0 tilt from vertical downward axis
  const tiltFromNadirRad = degToRad(90 + uav.pitchDeg);
  const rollRad = degToRad(uav.rollDeg);
  const yawRad = degToRad(uav.yawDeg);

  // Rotate camera ray by roll around optical axis z
  const cosR = Math.cos(rollRad);
  const sinR = Math.sin(rollRad);
  const rx1 = rayCam.x * cosR - rayCam.y * sinR;
  const ry1 = rayCam.x * sinR + rayCam.y * cosR;
  const rz1 = rayCam.z;

  // Pitch from nadir into local North-East-Down (NED):
  // When tiltFromNadirRad = 0 (nadir):
  // optical axis (0,0,1) -> Down (0,0,1)
  // image top (+y) -> Forward (North before yaw)
  // image right (+x) -> Right (East before yaw)
  const cosT = Math.cos(tiltFromNadirRad);
  const sinT = Math.sin(tiltFromNadirRad);

  const forwardLocal = ry1 * cosT + rz1 * sinT;
  const downLocal = -ry1 * sinT + rz1 * cosT;
  const rightLocal = rx1;

  // Ray must point downward toward ground plane (downLocal > 0.08 to avoid horizon singularity)
  if (downLocal <= 0.08) {
    return {
      latitude: null,
      longitude: null,
      altitudeMeters: null,
      status: 'low_confidence',
      confidence: 0.15,
      estimatedPositionalErrorMeters: null,
      reason: 'Ray approaches horizon; ground intersection unstable',
    };
  }

  // Scale ray to intersect ground plane z_NED = altitudeMeters
  const scale = uav.altitudeMeters / downLocal;
  const dForward = forwardLocal * scale;
  const dRight = rightLocal * scale;

  // Rotate local (forward, right) by UAV heading/yaw (0 = North, 90 = East)
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);
  const dNorthMeters = dForward * cosY - dRight * sinY;
  const dEastMeters = dForward * sinY + dRight * cosY;

  const dLat = dNorthMeters / METERS_PER_DEG_LAT;
  const metersPerDegLon = METERS_PER_DEG_LAT * Math.cos(degToRad(uav.latitude));
  const dLon = metersPerDegLon !== 0 ? dEastMeters / metersPerDegLon : 0;

  // Uncertainty grows with altitude, obliquity, and distance from principal point
  const slantRange = Math.hypot(uav.altitudeMeters, dForward, dRight);
  const obliquityPenalty = 1 + Math.abs(tiltFromNadirRad) * 1.4;
  const estErrorMeters = Number((Math.max(1.8, slantRange * 0.032 * obliquityPenalty)).toFixed(2));
  const confidence = Number(Math.max(0.45, Math.min(0.96, 0.94 - estErrorMeters * 0.015)).toFixed(2));

  return {
    latitude: Number((uav.latitude + dLat).toFixed(6)),
    longitude: Number((uav.longitude + dLon).toFixed(6)),
    altitudeMeters: 0, // projected ground elevation relative to datum
    status: confidence >= 0.65 ? 'located' : 'low_confidence',
    confidence,
    estimatedPositionalErrorMeters: estErrorMeters,
  };
}

/**
 * Projects a normalized bounding box center from a georeferenced satellite orthophoto
 * using an affine GeoTransform matrix.
 */
export function projectSatelliteBboxToGround(
  bbox: BoundingBoxNormalized,
  gt: SatelliteGeoTransform | null | undefined
): GeoreferenceProjectionOutput {
  if (
    !gt ||
    !Number.isFinite(gt.originLat) ||
    !Number.isFinite(gt.originLon) ||
    gt.imageWidthPx <= 0 ||
    gt.imageHeightPx <= 0
  ) {
    return {
      latitude: null,
      longitude: null,
      altitudeMeters: null,
      status: 'unlocated',
      confidence: 0,
      estimatedPositionalErrorMeters: null,
      reason: 'Missing satellite affine GeoTransform',
    };
  }

  const px = (bbox.x + bbox.w / 2) * gt.imageWidthPx;
  const py = (bbox.y + bbox.h / 2) * gt.imageHeightPx;

  const lon = gt.originLon + px * gt.pixelWidthDeg + py * gt.rowRotation;
  const lat = gt.originLat + px * gt.colRotation + py * gt.pixelHeightDeg;

  // Ground Sample Distance error estimate (approx 1.5x pixel size in meters)
  const gsdMeters = Math.abs(gt.pixelHeightDeg) * METERS_PER_DEG_LAT;
  const estErrorMeters = Number(Math.max(1.2, gsdMeters * 3.5).toFixed(2));

  return {
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lon.toFixed(6)),
    altitudeMeters: null,
    status: 'located',
    confidence: 0.91,
    estimatedPositionalErrorMeters: estErrorMeters,
  };
}

/**
 * Evaluates positional accuracy against ground-truth reference coordinates.
 * Reports targetAchieved (<= 10m MPE) ONLY when valid ground-truth references exist.
 */
export function evaluateGeoreferencingAccuracy(
  detections: DetectionRecord[],
  groundTruth: GroundTruthReference[],
  targetThresholdMeters = 10.0
): AccuracyEvaluationResult {
  if (!groundTruth.length) {
    return {
      evaluatedCount: 0,
      meanPositionalErrorMeters: null,
      rmseMeters: null,
      maxErrorMeters: null,
      targetThresholdMeters,
      targetAchieved: null,
      details: [],
    };
  }

  const details: Array<{ detectionId: string; label: string; errorMeters: number }> = [];
  for (const gt of groundTruth) {
    const det = detections.find((d) => d.id === gt.detectionId);
    if (det && det.latitude !== null && det.longitude !== null) {
      const errorMeters = Number(
        haversineDistanceMeters(det.latitude, det.longitude, gt.trueLatitude, gt.trueLongitude).toFixed(2)
      );
      details.push({
        detectionId: det.id,
        label: gt.label,
        errorMeters,
      });
    }
  }

  if (details.length === 0) {
    return {
      evaluatedCount: 0,
      meanPositionalErrorMeters: null,
      rmseMeters: null,
      maxErrorMeters: null,
      targetThresholdMeters,
      targetAchieved: null,
      details: [],
    };
  }

  const sum = details.reduce((acc, d) => acc + d.errorMeters, 0);
  const sumSq = details.reduce((acc, d) => acc + d.errorMeters * d.errorMeters, 0);
  const maxErr = Math.max(...details.map((d) => d.errorMeters));
  const mean = Number((sum / details.length).toFixed(2));
  const rmse = Number(Math.sqrt(sumSq / details.length).toFixed(2));

  return {
    evaluatedCount: details.length,
    meanPositionalErrorMeters: mean,
    rmseMeters: rmse,
    maxErrorMeters: Number(maxErr.toFixed(2)),
    targetThresholdMeters,
    targetAchieved: mean <= targetThresholdMeters,
    details,
  };
}

/**
 * Converts located detections into a standard RFC 7946 GeoJSON FeatureCollection.
 * Strictly omits unlocated detections from coordinate geometry and reports their count in properties.
 */
export function buildDetectionsGeoJson(detections: DetectionRecord[]) {
  const located = detections.filter(
    (d) => d.latitude !== null && d.longitude !== null && d.georeferencingStatus !== 'unlocated'
  );
  const unlocatedCount = detections.length - located.length;

  return {
    type: 'FeatureCollection' as const,
    metadata: {
      totalDetections: detections.length,
      locatedFeatures: located.length,
      unlocatedExcluded: unlocatedCount,
      crs: 'EPSG:4326',
    },
    features: located.map((det) => ({
      type: 'Feature' as const,
      id: det.id,
      geometry: {
        type: 'Point' as const,
        coordinates: [det.longitude as number, det.latitude as number],
      },
      properties: {
        missionId: det.missionId,
        fileId: det.fileId,
        objectClass: det.objectClass,
        label: det.label,
        confidence: det.confidence,
        damageCategory: det.damageCategory,
        damageConfidence: det.damageConfidence,
        georeferencingStatus: det.georeferencingStatus,
        georeferencingConfidence: det.georeferencingConfidence,
        estimatedPositionalErrorMeters: det.estimatedPositionalErrorMeters,
        bbox: det.bbox,
        timestamp: det.timestamp,
        isSimulated: det.isSimulated,
      },
    })),
  };
}
