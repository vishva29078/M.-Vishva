export type UserRole = 'Commander' | 'Analyst' | 'Viewer';

export type DisasterCategory =
  | 'Flood'
  | 'Earthquake'
  | 'Cyclone'
  | 'Landslide'
  | 'Wildfire'
  | 'Urban Collapse';

export type MissionStatus = 'Created' | 'Ingesting' | 'Analyzing' | 'Completed' | 'Attention Required' | 'Failed';

export type DataSourceType =
  | 'satellite_before'
  | 'satellite_after'
  | 'uav_image'
  | 'uav_video'
  | 'geojson_dataset'
  | 'csv_dataset';

export type ObjectClass = 'person' | 'vehicle' | 'building' | 'road' | 'flood_region';

export type DamageCategory =
  | 'No visible damage'
  | 'Minor damage'
  | 'Moderate damage'
  | 'Possible minor damage'
  | 'Possible major damage'
  | 'Severe damage'
  | 'Unknown / requires inspection';

export type GeoreferencingStatus = 'located' | 'unlocated' | 'low_confidence';

export type AgentStatus = 'Idle' | 'Running' | 'Completed' | 'Failed';

export type PriorityLevel = 'Critical' | 'High' | 'Medium' | 'Low';

export type VerificationStatus = 'pending_review' | 'approved' | 'escalated' | 'dismissed';

export type UnifiedHazardType = 'Flood' | 'Cyclone' | 'Earthquake';

export interface CameraIntrinsics {
  focalLengthMm: number;
  sensorWidthMm: number;
  sensorHeightMm: number;
  imageWidthPx: number;
  imageHeightPx: number;
}

export interface UavMetadata {
  latitude: number;
  longitude: number;
  altitudeMeters: number;
  yawDeg: number; // 0 = North, 90 = East
  pitchDeg: number; // -90 = Nadir, 0 = Horizon
  rollDeg: number;
  intrinsics: CameraIntrinsics;
}

export interface SatelliteGeoTransform {
  originLon: number;
  pixelWidthDeg: number;
  rowRotation: number;
  originLat: number;
  colRotation: number;
  pixelHeightDeg: number; // typically negative
  imageWidthPx: number;
  imageHeightPx: number;
}

export interface BoundingBoxNormalized {
  x: number; // 0..1 left
  y: number; // 0..1 top
  w: number; // 0..1 width
  h: number; // 0..1 height
}

export interface GroundTruthReference {
  detectionId: string;
  trueLatitude: number;
  trueLongitude: number;
  label: string;
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organization: string;
  createdAt: string;
}

export interface CycloneTrackPoint {
  timestamp: string;
  latitude: number;
  longitude: number;
  windSpeedKmh: number;
  pressureHpa: number | null;
  categoryLabel: string;
  kind: 'historical' | 'current' | 'forecast';
}

export interface CycloneTelemetry {
  cycloneName: string;
  basin: string;
  warningStatus: string;
  currentLat: number;
  currentLon: number;
  windSpeedKmh: number;
  windDirection: string;
  pressureHpa: number | null;
  movementDirection: string;
  movementSpeedKmh: number;
  estimatedLandfallInfo: string;
  affectedCoastalRegions: string[];
  rainfallEstimateMm: string;
  stormSurgeRisk: string;
  dataSourceLabel: string;
  officialSourceUrl: string;
  isSimulated: boolean;
  trackPoints: CycloneTrackPoint[];
  forecastConePolygon: number[][][]; // GeoJSON polygon ring(s) [lon, lat]
}

export interface EarthquakeAftershock {
  id: string;
  magnitude: number;
  depthKm: number;
  timestamp: string;
  locationLabel: string;
  latitude: number;
  longitude: number;
}

export interface EarthquakePopulationCenter {
  name: string;
  distanceKm: number;
  estimatedPopulation: string;
}

export interface EarthquakeStation {
  id: string;
  name: string;
  network: string;
  latitude: number;
  longitude: number;
  status: 'online' | 'degraded';
  peakGroundAccelG: number;
}

export interface EarthquakeTelemetry {
  eventId: string;
  epicenterName: string;
  latitude: number;
  longitude: number;
  magnitude: number;
  depthKm: number;
  eventTimestamp: string;
  selectedReferencePointName: string;
  selectedReferenceLat: number;
  selectedReferenceLon: number;
  distanceFromSelectedKm: number;
  nearbyPopulationCentres: EarthquakePopulationCenter[];
  aftershocks: EarthquakeAftershock[];
  estimatedImpactAreaSqKm: number;
  seismicStatus: string;
  dataSourceLabel: string;
  officialSourceUrl: string;
  isSimulated: boolean;
  stations: EarthquakeStation[];
}

export interface LiveCycloneEvent {
  id: string;
  name: string;
  basin: string;
  alertLevel: string;
  severityText: string;
  lat: number;
  lon: number;
  maxWindKmh: number | null;
  fromDate: string;
  toDate: string;
  affectedCountries: string;
  sourceLabel: string;
  sourceUrl: string;
  isSimulated: boolean;
}

export interface LiveEarthquakeEvent {
  id: string;
  title: string;
  place: string;
  magnitude: number;
  depthKm: number;
  lat: number;
  lon: number;
  timestamp: string;
  tsunamiWarning: boolean;
  alertLevel: string | null;
  status: string;
  sourceLabel: string;
  sourceUrl: string;
  isSimulated: boolean;
}

export interface Mission {
  id: string;
  name: string;
  description: string;
  locationName: string;
  category: DisasterCategory;
  status: MissionStatus;
  severityLevel: PriorityLevel;
  centerLat: number | null;
  centerLon: number | null;
  affectedAreaSqKm: number;
  isSimulated: boolean;
  analysisMode: 'LIVE_GEMINI_VISION' | 'SIMULATED_DEMO' | 'HYBRID' | 'PENDING';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  cycloneTelemetry?: CycloneTelemetry | null;
  earthquakeTelemetry?: EarthquakeTelemetry | null;
}

export interface UploadedFileRecord {
  id: string;
  missionId: string;
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  fileUrl: string;
  sourceType: DataSourceType;
  captureTimestamp: string;
  sha256: string;
  validationStatus: 'valid' | 'rejected';
  uavMetadata: UavMetadata | null;
  geoTransform: SatelliteGeoTransform | null;
  metadataStatus: 'complete' | 'partial' | 'missing_georef';
  frameCount?: number;
  isSimulated: boolean;
  createdAt: string;
}

export interface DataSourceRecord {
  id: string;
  missionId: string;
  fileId: string;
  provider: string;
  sensorType: 'Optical Satellite' | 'UAV RGB' | 'UAV Video' | 'GIS Vector' | 'Telemetry CSV';
  spatialResolutionCm: number | null;
  isSimulated: boolean;
}

export interface DetectionRecord {
  id: string;
  missionId: string;
  fileId: string;
  objectClass: ObjectClass;
  label: string;
  confidence: number;
  bbox: BoundingBoxNormalized;
  frameIndex: number;
  timestamp: string;
  latitude: number | null;
  longitude: number | null;
  altitudeMeters: number | null;
  georeferencingStatus: GeoreferencingStatus;
  georeferencingConfidence: number;
  estimatedPositionalErrorMeters: number | null;
  damageCategory: DamageCategory;
  damageConfidence: number;
  evidenceNote: string;
  isSimulated: boolean;
}

export interface DamageAssessmentRecord {
  id: string;
  missionId: string;
  detectionId: string | null;
  sectorName: string;
  category: DamageCategory;
  floodDepthEstimateMeters: number | null;
  beforeFileId: string | null;
  afterFileId: string | null;
  confidence: number;
  evidenceSummary: string;
  disclaimer: string;
  isSimulated: boolean;
  createdAt: string;
}

export interface GeospatialRecord {
  id: string;
  missionId: string;
  recordType:
    | 'hospital'
    | 'shelter'
    | 'road_segment'
    | 'flood_zone'
    | 'critical_infra'
    | 'uploaded_feature'
    | 'cyclone_track'
    | 'cyclone_forecast_cone'
    | 'wind_zone'
    | 'storm_surge_zone'
    | 'rainfall_zone'
    | 'coastal_risk_zone'
    | 'population_cluster'
    | 'evacuation_route'
    | 'seismic_epicenter'
    | 'seismic_station'
    | 'impact_zone';
  name: string;
  latitude: number;
  longitude: number;
  geometryType: 'Point' | 'Polygon' | 'LineString';
  coordinates: number[] | number[][] | number[][][];
  accessibilityStatus: 'accessible' | 'partially_blocked' | 'flood_submerged' | 'unknown';
  capacityInfo: string | null;
  sourceDataset: string;
  isSimulated: boolean;
}

export interface AIAgentDefinition {
  id: string;
  code: string;
  name: string;
  roleTitle: string;
  responsibilities: string[];
  order: number;
}

export interface AgentHandoffEvent {
  id: string;
  fromAgent: string;
  toAgent: string;
  message: string;
  timestamp: string;
  payloadSummary: string;
}

export interface AgentExecutionRecord {
  id: string;
  missionId: string;
  agentId: string;
  agentName: string;
  order: number;
  currentTask: string;
  status: AgentStatus;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  outputSummary: string;
  errorMessage: string | null;
  handoffTo: string | null;
  mode: 'LIVE_GEMINI' | 'DETERMINISTIC_ENGINE' | 'SIMULATED_DEMO';
}

export interface EmergencyRecommendation {
  id: string;
  missionId: string;
  identifiedProblem: string;
  supportingEvidence: string;
  locationName: string;
  latitude: number | null;
  longitude: number | null;
  priority: PriorityLevel;
  suggestedResponse: string;
  requiredResources: string[];
  alternateRoute: string | null;
  confidenceLevel: number;
  uncertaintyNotes: string;
  humanVerificationStatus: VerificationStatus;
  verifiedBy: string | null;
  verifiedAt: string | null;
  isSimulated: boolean;
}

export interface MissionReport {
  id: string;
  missionId: string;
  title: string;
  generatedAt: string;
  generatedBy: string;
  executiveSummary: string;
  totalDetections: number;
  locatedDetections: number;
  unlocatedDetections: number;
  estimatedAffectedBuildings: number;
  affectedAreaSqKm: number;
  meanPositionalErrorMeters: number | null;
  accuracyTargetMet: boolean | null;
  uncertaintyAndLimitations: string;
  isSimulated: boolean;
}

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
}

export interface AccuracyEvaluationResult {
  evaluatedCount: number;
  meanPositionalErrorMeters: number | null;
  rmseMeters: number | null;
  maxErrorMeters: number | null;
  targetThresholdMeters: number;
  targetAchieved: boolean | null;
  details: Array<{
    detectionId: string;
    label: string;
    errorMeters: number;
  }>;
}
