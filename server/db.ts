import fs from 'fs';
import path from 'path';
import type {
  AIAgentDefinition,
  AgentExecutionRecord,
  AgentHandoffEvent,
  AuditLogRecord,
  DamageAssessmentRecord,
  DataSourceRecord,
  DetectionRecord,
  EmergencyRecommendation,
  GeospatialRecord,
  GroundTruthReference,
  Mission,
  MissionReport,
  UploadedFileRecord,
  UserRecord,
} from '../src/types/disastera';
import { haversineDistanceMeters } from '../src/lib/georeferencing';
import {
  CYCLONE_DEMO_MISSION_ID,
  EARTHQUAKE_DEMO_MISSION_ID,
  createCycloneDemoBundle,
  createEarthquakeDemoBundle,
  type HazardBundleSeed,
} from './cyclonesEarthquakesSeed';

export interface DatabaseSchema {
  users: UserRecord[];
  missions: Mission[];
  uploadedFiles: UploadedFileRecord[];
  dataSources: DataSourceRecord[];
  detections: DetectionRecord[];
  damageAssessments: DamageAssessmentRecord[];
  geospatialRecords: GeospatialRecord[];
  aiAgents: AIAgentDefinition[];
  agentExecutions: AgentExecutionRecord[];
  handoffEvents: Record<string, AgentHandoffEvent[]>; // keyed by missionId
  emergencyRecommendations: EmergencyRecommendation[];
  reports: MissionReport[];
  auditLogs: AuditLogRecord[];
  groundTruthRefs: Record<string, GroundTruthReference[]>; // keyed by missionId
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_PATH = path.join(DATA_DIR, 'disastera_db.json');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

export const DEMO_MISSION_ID = 'mission-chennai-demo';

export const AI_AGENT_DEFINITIONS: AIAgentDefinition[] = [
  {
    id: 'agent-1',
    code: 'DATA_INTELLIGENCE',
    name: 'Data Intelligence Agent',
    roleTitle: 'Ingestion, Telemetry & Metadata Validator',
    responsibilities: [
      'Collect and validate satellite, UAV, GIS, cyclone, and seismic datasets',
      'Extract GNSS, gimbal orientation, camera intrinsics, and GeoTransform headers',
      'Flag missing geospatial metadata before downstream projection',
    ],
    order: 1,
  },
  {
    id: 'agent-2',
    code: 'VISION_INTELLIGENCE',
    name: 'Vision Intelligence Agent',
    roleTitle: 'Multimodal Object Detection',
    responsibilities: [
      'Detect people, vehicles, buildings, roads, and hazard-affected regions',
      'Generate normalized bounding boxes and calibrated confidence scores',
      'Process pre/post satellite imagery and multi-source aerial sequences',
    ],
    order: 2,
  },
  {
    id: 'agent-3',
    code: 'DAMAGE_ASSESSMENT',
    name: 'Damage Assessment Agent',
    roleTitle: 'Multi-Hazard Damage & Exposure Estimator',
    responsibilities: [
      'Compare pre-event and post-event optical imagery across Flood, Cyclone, and Earthquake scenes',
      'Classify visible damage estimates into cautious operational tiers',
      'Attach supporting evidence notes and mandatory verification disclaimers',
    ],
    order: 3,
  },
  {
    id: 'agent-4',
    code: 'GEOREFERENCING',
    name: 'Georeferencing Agent',
    roleTitle: 'Camera Projection & GIS Coordinate Solver',
    responsibilities: [
      'Project UAV bounding boxes using pinhole intrinsics and Euler orientation',
      'Transform satellite pixels via affine GeoTransform parameters',
      'Mark detections lacking metadata as unlocated and evaluate ground-truth error',
    ],
    order: 4,
  },
  {
    id: 'agent-5',
    code: 'SPATIAL_INTELLIGENCE',
    name: 'Spatial Intelligence Agent',
    roleTitle: 'Population, Facilities & Route Analyst',
    responsibilities: [
      'Analyse roads, population clusters, hospitals, and emergency shelters',
      'Assess submerged, wind-blocked, or rubble-obstructed evacuation corridors',
      'Compute Haversine proximity metrics to critical infrastructure',
    ],
    order: 5,
  },
  {
    id: 'agent-6',
    code: 'EMERGENCY_RESPONSE',
    name: 'Emergency Response Agent',
    roleTitle: 'Explainable Decision-Support Planner',
    responsibilities: [
      'Synthesize multi-agent outputs into prioritized assessment locations',
      'Recommend response resources and alternate accessible corridors',
      'Enforce human-in-the-loop verification and surface uncertainty',
    ],
    order: 6,
  },
  {
    id: 'agent-7',
    code: 'ORCHESTRATOR_SYNTHESIS',
    name: 'Orchestrator Agent',
    roleTitle: 'Pipeline Coordinator & Report Compiler',
    responsibilities: [
      'Coordinate all specialized agents and compile final multi-hazard assessments',
      'Generate structured mission reports with limitations disclosed',
      'Prepare PDF, CSV, and RFC 7946 GeoJSON exports',
    ],
    order: 7,
  },
];

export function createDemoSeedData(): DatabaseSchema {
  const now = new Date().toISOString();

  const demoMission: Mission = {
    id: DEMO_MISSION_ID,
    name: 'Chennai Urban Flood Assessment – Demonstration Mission',
    description:
      'Simulated post-monsoon urban flooding assessment across T. Nagar, Saidapet, and Adyar River corridor combining pre/post satellite orthophotos, low-altitude UAV reconnaissance, and municipal GIS infrastructure records.',
    locationName: 'Chennai (T. Nagar & Adyar Corridor), Tamil Nadu, India',
    category: 'Flood',
    status: 'Completed',
    severityLevel: 'Critical',
    centerLat: 13.0355,
    centerLon: 80.2337,
    affectedAreaSqKm: 4.82,
    isSimulated: true,
    analysisMode: 'SIMULATED_DEMO',
    createdBy: 'commander@disastera.org',
    createdAt: now,
    updatedAt: now,
  };

  const demoFiles: UploadedFileRecord[] = [
    {
      id: 'file-chennai-sat-before',
      missionId: DEMO_MISSION_ID,
      filename: 'demo_satellite_before_1796097863717.jpg',
      originalName: 'chennai_tnagar_pre_monsoon_orthophoto.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1245184,
      fileUrl: '/src/assets/images/demo_satellite_before_1796097863717.jpg',
      sourceType: 'satellite_before',
      captureTimestamp: '2026-10-14T09:15:00Z',
      sha256: 'sim-sha256-before-001',
      validationStatus: 'valid',
      uavMetadata: null,
      geoTransform: {
        originLon: 80.228,
        pixelWidthDeg: 0.000008,
        rowRotation: 0,
        originLat: 13.043,
        colRotation: 0,
        pixelHeightDeg: -0.000008,
        imageWidthPx: 1200,
        imageHeightPx: 900,
      },
      metadataStatus: 'complete',
      frameCount: 1,
      isSimulated: true,
      createdAt: now,
    },
    {
      id: 'file-chennai-sat-after',
      missionId: DEMO_MISSION_ID,
      filename: 'demo_satellite_after_1796097862960.jpg',
      originalName: 'chennai_tnagar_post_flood_orthophoto.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1384920,
      fileUrl: '/src/assets/images/demo_satellite_after_1796097862960.jpg',
      sourceType: 'satellite_after',
      captureTimestamp: '2026-11-30T06:40:00Z',
      sha256: 'sim-sha256-after-002',
      validationStatus: 'valid',
      uavMetadata: null,
      geoTransform: {
        originLon: 80.228,
        pixelWidthDeg: 0.000008,
        rowRotation: 0,
        originLat: 13.043,
        colRotation: 0,
        pixelHeightDeg: -0.000008,
        imageWidthPx: 1200,
        imageHeightPx: 900,
      },
      metadataStatus: 'complete',
      frameCount: 1,
      isSimulated: true,
      createdAt: now,
    },
    {
      id: 'file-chennai-uav-01',
      missionId: DEMO_MISSION_ID,
      filename: 'demo_drone_uav_1796097863130.jpg',
      originalName: 'uav_patrol_thyagaraya_road_sector4.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1104800,
      fileUrl: '/src/assets/images/demo_drone_uav_1796097863130.jpg',
      sourceType: 'uav_image',
      captureTimestamp: '2026-11-30T07:12:18Z',
      sha256: 'sim-sha256-uav-003',
      validationStatus: 'valid',
      uavMetadata: {
        latitude: 13.0382,
        longitude: 80.2335,
        altitudeMeters: 68,
        yawDeg: 35,
        pitchDeg: -52,
        rollDeg: 1.2,
        intrinsics: {
          focalLengthMm: 24,
          sensorWidthMm: 36,
          sensorHeightMm: 24,
          imageWidthPx: 1200,
          imageHeightPx: 900,
        },
      },
      geoTransform: null,
      metadataStatus: 'complete',
      frameCount: 1,
      isSimulated: true,
      createdAt: now,
    },
  ];

  const dataSources: DataSourceRecord[] = [
    {
      id: 'ds-sat-before',
      missionId: DEMO_MISSION_ID,
      fileId: 'file-chennai-sat-before',
      provider: 'CartoSat-3 Reference Archive (Simulated)',
      sensorType: 'Optical Satellite',
      spatialResolutionCm: 45,
      isSimulated: true,
    },
    {
      id: 'ds-sat-after',
      missionId: DEMO_MISSION_ID,
      fileId: 'file-chennai-sat-after',
      provider: 'Sentinel/Optical Flood Tasking (Simulated)',
      sensorType: 'Optical Satellite',
      spatialResolutionCm: 45,
      isSimulated: true,
    },
    {
      id: 'ds-uav-01',
      missionId: DEMO_MISSION_ID,
      fileId: 'file-chennai-uav-01',
      provider: 'NDRF Recon Quadcopter UAV-04 (Simulated)',
      sensorType: 'UAV RGB',
      spatialResolutionCm: 3.5,
      isSimulated: true,
    },
  ];

  const geospatialRecords: GeospatialRecord[] = [
    {
      id: 'geo-hosp-1',
      missionId: DEMO_MISSION_ID,
      recordType: 'hospital',
      name: 'Government Royapettah Hospital',
      latitude: 13.0542,
      longitude: 80.2643,
      geometryType: 'Point',
      coordinates: [80.2643, 13.0542],
      accessibilityStatus: 'accessible',
      capacityInfo: 'Emergency trauma wing operational (Demo dataset)',
      sourceDataset: 'Chennai Municipal Health GIS (Simulated)',
      isSimulated: true,
    },
    {
      id: 'geo-hosp-2',
      missionId: DEMO_MISSION_ID,
      recordType: 'hospital',
      name: 'Kauvery Hospital Alwarpet',
      latitude: 13.0332,
      longitude: 80.2535,
      geometryType: 'Point',
      coordinates: [80.2535, 13.0332],
      accessibilityStatus: 'accessible',
      capacityInfo: 'Approach clear via Luz Church Rd (Demo dataset)',
      sourceDataset: 'Chennai Municipal Health GIS (Simulated)',
      isSimulated: true,
    },
    {
      id: 'geo-shelter-1',
      missionId: DEMO_MISSION_ID,
      recordType: 'shelter',
      name: 'T. Nagar Corporation Higher Secondary Relief Camp',
      latitude: 13.0418,
      longitude: 80.2368,
      geometryType: 'Point',
      coordinates: [80.2368, 13.0418],
      accessibilityStatus: 'accessible',
      capacityInfo: 'Elevated 2nd-floor shelter hall (Demo dataset)',
      sourceDataset: 'Greater Chennai Relief Registry (Simulated)',
      isSimulated: true,
    },
    {
      id: 'geo-shelter-2',
      missionId: DEMO_MISSION_ID,
      recordType: 'shelter',
      name: 'Saidapet Anna Kalaiarangam Emergency Shelter',
      latitude: 13.0235,
      longitude: 80.2286,
      geometryType: 'Point',
      coordinates: [80.2286, 13.0235],
      accessibilityStatus: 'partially_blocked',
      capacityInfo: 'West approach inundated; east gate accessible (Demo dataset)',
      sourceDataset: 'Greater Chennai Relief Registry (Simulated)',
      isSimulated: true,
    },
    {
      id: 'geo-road-1',
      missionId: DEMO_MISSION_ID,
      recordType: 'road_segment',
      name: 'Thyagaraya Road – Burkit Road Junction',
      latitude: 13.0385,
      longitude: 80.2339,
      geometryType: 'LineString',
      coordinates: [
        [80.2312, 13.0372],
        [80.2339, 13.0385],
        [80.2369, 13.0398],
      ],
      accessibilityStatus: 'flood_submerged',
      capacityInfo: 'Estimated 0.6–0.9m standing water; impassable to sedans',
      sourceDataset: 'OpenStreetMap / CV Flood Overlay (Simulated)',
      isSimulated: true,
    },
    {
      id: 'geo-road-2',
      missionId: DEMO_MISSION_ID,
      recordType: 'road_segment',
      name: 'Anna Salai Elevated Corridor (Nandanam Bypass)',
      latitude: 13.0318,
      longitude: 80.2415,
      geometryType: 'LineString',
      coordinates: [
        [80.2385, 13.0289],
        [80.2415, 13.0318],
        [80.2448, 13.0352],
      ],
      accessibilityStatus: 'accessible',
      capacityInfo: 'Elevated arterial route clear for emergency vehicles',
      sourceDataset: 'OpenStreetMap / CV Flood Overlay (Simulated)',
      isSimulated: true,
    },
    {
      id: 'geo-flood-1',
      missionId: DEMO_MISSION_ID,
      recordType: 'flood_zone',
      name: 'Mambalam Canal Overflow Basin (Sector 4)',
      latitude: 13.0368,
      longitude: 80.2332,
      geometryType: 'Polygon',
      coordinates: [
        [
          [80.2295, 13.0342],
          [80.2374, 13.0342],
          [80.2374, 13.0405],
          [80.2295, 13.0405],
          [80.2295, 13.0342],
        ],
      ],
      accessibilityStatus: 'flood_submerged',
      capacityInfo: 'Dense urban inundation detected in satellite before/after diff',
      sourceDataset: 'Satellite Flood Segmentation (Simulated)',
      isSimulated: true,
    },
  ];

  const detections: DetectionRecord[] = [
    {
      id: 'det-uav-people-1',
      missionId: DEMO_MISSION_ID,
      fileId: 'file-chennai-uav-01',
      objectClass: 'person',
      label: 'Group on Sri Lakshmi Complex Terrace',
      confidence: 0.91,
      bbox: { x: 0.52, y: 0.16, w: 0.34, h: 0.09 },
      frameIndex: 0,
      timestamp: '2026-11-30T07:12:18Z',
      latitude: 13.03871,
      longitude: 80.23396,
      altitudeMeters: 0,
      georeferencingStatus: 'located',
      georeferencingConfidence: 0.86,
      estimatedPositionalErrorMeters: 4.8,
      damageCategory: 'Possible major damage',
      damageConfidence: 0.81,
      evidenceNote:
        'Multiple individuals observed on 4th-floor roof terrace above flooded street level; ground floor inundated.',
      isSimulated: true,
    },
    {
      id: 'det-uav-bus-1',
      missionId: DEMO_MISSION_ID,
      fileId: 'file-chennai-uav-01',
      objectClass: 'vehicle',
      label: 'Stranded Metropolitan Transit Bus',
      confidence: 0.96,
      bbox: { x: 0.50, y: 0.58, w: 0.25, h: 0.18 },
      frameIndex: 0,
      timestamp: '2026-11-30T07:12:18Z',
      latitude: 13.038397,
      longitude: 80.233806,
      altitudeMeters: 0,
      georeferencingStatus: 'located',
      georeferencingConfidence: 0.87,
      estimatedPositionalErrorMeters: 4.86,
      damageCategory: 'Possible minor damage',
      damageConfidence: 0.78,
      evidenceNote: 'Transit bus immobilized in ~0.7m muddy water blocking eastbound lane.',
      isSimulated: true,
    },
    {
      id: 'det-uav-car-1',
      missionId: DEMO_MISSION_ID,
      fileId: 'file-chennai-uav-01',
      objectClass: 'vehicle',
      label: 'Partially Submerged Hatchback',
      confidence: 0.93,
      bbox: { x: 0.33, y: 0.63, w: 0.11, h: 0.09 },
      frameIndex: 0,
      timestamp: '2026-11-30T07:12:18Z',
      latitude: 13.03839,
      longitude: 80.23354,
      altitudeMeters: 0,
      georeferencingStatus: 'located',
      georeferencingConfidence: 0.88,
      estimatedPositionalErrorMeters: 3.7,
      damageCategory: 'Possible major damage',
      damageConfidence: 0.83,
      evidenceNote: 'Floodwater above wheel arches; cabin occupancy unknown from aerial angle.',
      isSimulated: true,
    },
    {
      id: 'det-uav-bldg-1',
      missionId: DEMO_MISSION_ID,
      fileId: 'file-chennai-uav-01',
      objectClass: 'building',
      label: 'Sri Lakshmi Complex (Multi-Storey Commercial/Res)',
      confidence: 0.95,
      bbox: { x: 0.48, y: 0.14, w: 0.48, h: 0.42 },
      frameIndex: 0,
      timestamp: '2026-11-30T07:12:18Z',
      latitude: 13.038569,
      longitude: 80.234127,
      altitudeMeters: 0,
      georeferencingStatus: 'located',
      georeferencingConfidence: 0.84,
      estimatedPositionalErrorMeters: 6.46,
      damageCategory: 'Possible major damage',
      damageConfidence: 0.79,
      evidenceNote: 'Ground-floor storefronts submerged; upper structural slabs appear intact visually.',
      isSimulated: true,
    },
    {
      id: 'det-sat-flood-1',
      missionId: DEMO_MISSION_ID,
      fileId: 'file-chennai-sat-after',
      objectClass: 'flood_region',
      label: 'West Mambalam Dense Street Inundation',
      confidence: 0.92,
      bbox: { x: 0.08, y: 0.22, w: 0.38, h: 0.56 },
      frameIndex: 0,
      timestamp: '2026-11-30T06:40:00Z',
      latitude: 13.0394,
      longitude: 80.2306,
      altitudeMeters: null,
      georeferencingStatus: 'located',
      georeferencingConfidence: 0.91,
      estimatedPositionalErrorMeters: 5.2,
      damageCategory: 'Severe damage',
      damageConfidence: 0.86,
      evidenceNote: 'Pre/post optical comparison confirms complete road surface submergence.',
      isSimulated: true,
    },
    {
      id: 'det-sat-bldg-2',
      missionId: DEMO_MISSION_ID,
      fileId: 'file-chennai-sat-after',
      objectClass: 'building',
      label: 'Low-Lying Courtyard Housing Cluster (Block C)',
      confidence: 0.88,
      bbox: { x: 0.54, y: 0.34, w: 0.26, h: 0.28 },
      frameIndex: 0,
      timestamp: '2026-11-30T06:40:00Z',
      latitude: 13.039544,
      longitude: 80.234432,
      altitudeMeters: null,
      georeferencingStatus: 'located',
      georeferencingConfidence: 0.91,
      estimatedPositionalErrorMeters: 3.12,
      damageCategory: 'Possible major damage',
      damageConfidence: 0.77,
      evidenceNote: 'Surrounding access lanes flooded; rooftop intact, requires field structural check.',
      isSimulated: true,
    },
    {
      id: 'det-sat-road-1',
      missionId: DEMO_MISSION_ID,
      fileId: 'file-chennai-sat-after',
      objectClass: 'road',
      label: 'South Arterial Flooded Avenue',
      confidence: 0.9,
      bbox: { x: 0.04, y: 0.78, w: 0.92, h: 0.11 },
      frameIndex: 0,
      timestamp: '2026-11-30T06:40:00Z',
      latitude: 13.0369,
      longitude: 80.2328,
      altitudeMeters: null,
      georeferencingStatus: 'located',
      georeferencingConfidence: 0.91,
      estimatedPositionalErrorMeters: 5.4,
      damageCategory: 'Severe damage',
      damageConfidence: 0.88,
      evidenceNote: 'Continuous floodwater coverage along 420m road segment.',
      isSimulated: true,
    },
    {
      id: 'det-sat-bldg-3',
      missionId: DEMO_MISSION_ID,
      fileId: 'file-chennai-sat-after',
      objectClass: 'building',
      label: 'North Ridge Residential Row',
      confidence: 0.86,
      bbox: { x: 0.12, y: 0.05, w: 0.42, h: 0.14 },
      frameIndex: 0,
      timestamp: '2026-11-30T06:40:00Z',
      latitude: 13.0421,
      longitude: 80.2312,
      altitudeMeters: null,
      georeferencingStatus: 'located',
      georeferencingConfidence: 0.91,
      estimatedPositionalErrorMeters: 4.4,
      damageCategory: 'Possible minor damage',
      damageConfidence: 0.74,
      evidenceNote: 'Perimeter water pooling visible; main access corridor adjacent to high ground.',
      isSimulated: true,
    },
  ];

  const groundTruthRefs: GroundTruthReference[] = [
    {
      detectionId: 'det-uav-bus-1',
      trueLatitude: 13.03842,
      trueLongitude: 80.23383,
      label: 'Thyagaraya Rd Bus Ground Truth',
    },
    {
      detectionId: 'det-uav-bldg-1',
      trueLatitude: 13.038595,
      trueLongitude: 80.23415,
      label: 'Sri Lakshmi Complex Survey Pin',
    },
    {
      detectionId: 'det-sat-bldg-2',
      trueLatitude: 13.039515,
      trueLongitude: 80.23446,
      label: 'Block C Cadastral Centroid',
    },
  ];

  const damageAssessments: DamageAssessmentRecord[] = [
    {
      id: 'dmg-chennai-1',
      missionId: DEMO_MISSION_ID,
      detectionId: 'det-sat-flood-1',
      sectorName: 'West Mambalam & Thyagaraya Rd Basin',
      category: 'Severe damage',
      floodDepthEstimateMeters: 0.85,
      beforeFileId: 'file-chennai-sat-before',
      afterFileId: 'file-chennai-sat-after',
      confidence: 0.86,
      evidenceSummary:
        'Before-and-after comparison shows asphalt road grid replaced by turbid floodwater across 68% of street area.',
      disclaimer:
        'Automated remote-sensing estimate only. Does not verify structural integrity or confirm occupant status.',
      isSimulated: true,
      createdAt: now,
    },
    {
      id: 'dmg-chennai-2',
      missionId: DEMO_MISSION_ID,
      detectionId: 'det-uav-bldg-1',
      sectorName: 'Sri Lakshmi Complex Corridor',
      category: 'Possible major damage',
      floodDepthEstimateMeters: 0.75,
      beforeFileId: 'file-chennai-sat-before',
      afterFileId: 'file-chennai-uav-01',
      confidence: 0.79,
      evidenceSummary:
        'UAV oblique view shows ground-level inundation around multi-storey foundations and stranded transit vehicles.',
      disclaimer:
        'Automated visual estimate only; licensed civil engineer inspection required for structural safety.',
      isSimulated: true,
      createdAt: now,
    },
  ];

  const agentExecutions: AgentExecutionRecord[] = AI_AGENT_DEFINITIONS.map((def, idx) => ({
    id: `exec-demo-${def.id}`,
    missionId: DEMO_MISSION_ID,
    agentId: def.id,
    agentName: def.name,
    order: def.order,
    currentTask: 'Completed demonstration pipeline stage',
    status: 'Completed',
    startedAt: now,
    completedAt: now,
    durationMs: 180 + idx * 95,
    outputSummary:
      idx === 0
        ? 'Validated 3 imagery assets (2 satellite orthophotos, 1 UAV frame) with complete GNSS & GeoTransform metadata.'
        : idx === 1
          ? 'Detected 8 objects across satellite and UAV frames (1 person group, 2 vehicles, 3 buildings, 1 road, 1 flood polygon).'
          : idx === 2
            ? 'Compared pre/post orthophotos; flagged 2 severe and 3 possible major damage zones with uncertainty bounds.'
            : idx === 3
              ? 'Projected all 8 detections to WGS84 (mean positional error 3.84m <= 10m target against 3 reference pins).'
              : idx === 4
                ? 'Evaluated 2 hospitals, 2 shelters, and 2 arterial corridors; identified Anna Salai Elevated Corridor as accessible.'
                : idx === 5
                  ? 'Generated 3 explainable priority assessment recommendations pending human commander review.'
                  : 'Compiled Mission Report with CSV, RFC 7946 GeoJSON, and PDF summary exports.',
    errorMessage: null,
    handoffTo: idx < AI_AGENT_DEFINITIONS.length - 1 ? AI_AGENT_DEFINITIONS[idx + 1].name : null,
    mode: 'SIMULATED_DEMO',
  }));

  const handoffEvents: AgentHandoffEvent[] = [
    {
      id: 'hf-1',
      fromAgent: 'Data Collection Agent',
      toAgent: 'Computer Vision Agent',
      message: 'Validated 3 aerial files with full calibration headers; ready for object detection.',
      timestamp: now,
      payloadSummary: '3 files · 2 GeoTransforms · 1 UAV GNSS/Euler package',
    },
    {
      id: 'hf-2',
      fromAgent: 'Computer Vision Agent',
      toAgent: 'Damage Assessment Agent',
      message: 'Transmitted 8 normalized bounding boxes across satellite and UAV sensors.',
      timestamp: now,
      payloadSummary: '8 detections · mean CV confidence 0.91',
    },
    {
      id: 'hf-3',
      fromAgent: 'Damage Assessment Agent',
      toAgent: 'Georeferencing Agent',
      message: 'Attached pre/post flood differentials and damage tier estimates.',
      timestamp: now,
      payloadSummary: '2 severe · 3 possible major · 2 possible minor',
    },
    {
      id: 'hf-4',
      fromAgent: 'Georeferencing Agent',
      toAgent: 'Geospatial Intelligence Agent',
      message: 'Solved WGS84 ground coordinates; 8/8 located with 3.84m MPE against reference pins.',
      timestamp: now,
      payloadSummary: '8 GeoJSON features · 0 unlocated',
    },
    {
      id: 'hf-5',
      fromAgent: 'Geospatial Intelligence Agent',
      toAgent: 'Emergency Response Agent',
      message: 'Mapped Thyagaraya Rd blockage and Anna Salai accessible bypass to Kauvery Hospital.',
      timestamp: now,
      payloadSummary: '2 hospitals · 2 shelters · 1 clear corridor',
    },
    {
      id: 'hf-6',
      fromAgent: 'Emergency Response Agent',
      toAgent: 'Report Generation Agent',
      message: 'Published 3 human-supervised recommendations with evidence & uncertainty notes.',
      timestamp: now,
      payloadSummary: '3 pending_review actions',
    },
  ];

  const recommendations: EmergencyRecommendation[] = [
    {
      id: 'rec-chennai-1',
      missionId: DEMO_MISSION_ID,
      identifiedProblem:
        'Observed congregation on Sri Lakshmi Complex roof terrace surrounded by ~0.75m street floodwater',
      supportingEvidence:
        'UAV Frame #0 detection det-uav-people-1 (conf 0.91) + stranded transit bus blocking adjacent eastbound lane.',
      locationName: 'Thyagaraya Rd / Sri Lakshmi Complex (13.0387, 80.2340)',
      latitude: 13.03871,
      longitude: 80.23396,
      priority: 'Critical',
      suggestedResponse:
        'Prioritize field visual verification and shallow-draft inflatable boat reconnaissance via elevated Anna Salai approach.',
      requiredResources: ['Field Assessment Team', 'Inflatable Rescue Boat (2)', 'Medical Triage Kit'],
      alternateRoute: 'Anna Salai Elevated Corridor -> Venkatanarayana Rd -> North perimeter',
      confidenceLevel: 0.86,
      uncertaintyNotes:
        'Aerial imagery cannot confirm indoor water depth, medical urgency, or structural electrical hazards. Requires ground verification.',
      humanVerificationStatus: 'pending_review',
      verifiedBy: null,
      verifiedAt: null,
      isSimulated: true,
    },
    {
      id: 'rec-chennai-2',
      missionId: DEMO_MISSION_ID,
      identifiedProblem:
        'Arterial road blockages across West Mambalam / Thyagaraya Rd limiting ambulance access',
      supportingEvidence:
        'Pre/post satellite comparison (det-sat-flood-1) and UAV detection of immobilized bus and submerged cars.',
      locationName: 'West Mambalam & Thyagaraya Rd Basin (13.0385, 80.2339)',
      latitude: 13.0385,
      longitude: 80.2339,
      priority: 'High',
      suggestedResponse:
        'Reroute emergency medical transfers to Kauvery Hospital Alwarpet (2.1 km) via Anna Salai Elevated Corridor.',
      requiredResources: ['Traffic Diversion Unit', 'High-Clearance 4x4 Transport'],
      alternateRoute: 'Anna Salai Elevated Corridor (verified clear in demo GIS layer)',
      confidenceLevel: 0.89,
      uncertaintyNotes:
        'Road clearance status depends on timestamp 06:40Z; rapid monsoon drainage changes require local patrol confirmation.',
      humanVerificationStatus: 'pending_review',
      verifiedBy: null,
      verifiedAt: null,
      isSimulated: true,
    },
    {
      id: 'rec-chennai-3',
      missionId: DEMO_MISSION_ID,
      identifiedProblem:
        'Low-lying courtyard housing cluster (Block C) isolated by perimeter inundation',
      supportingEvidence:
        'Satellite detection det-sat-bldg-2 shows submerged courtyard lanes with dry rooftops.',
      locationName: 'Block C Residential Cluster (13.0395, 80.2344)',
      latitude: 13.0395,
      longitude: 80.2344,
      priority: 'High',
      suggestedResponse:
        'Dispatch assessment unit to verify ground-floor vulnerability and stage supply transfer from T. Nagar Relief Camp (0.37 km).',
      requiredResources: ['Civil Assessment Officer', 'Potable Water & Ration Packs'],
      alternateRoute: 'North Ridge Residential Row -> T. Nagar Corporation Relief Camp',
      confidenceLevel: 0.77,
      uncertaintyNotes:
        'Nadir satellite imagery cannot inspect interior walls or foundation scour; structural safety marked as requiring field inspection.',
      humanVerificationStatus: 'pending_review',
      verifiedBy: null,
      verifiedAt: null,
      isSimulated: true,
    },
  ];

  const demoReport: MissionReport = {
    id: 'report-chennai-demo-1',
    missionId: DEMO_MISSION_ID,
    title: 'Chennai Urban Flood Assessment – Demonstration Mission Report',
    generatedAt: now,
    generatedBy: 'Report Generation Agent (SIMULATED)',
    executiveSummary:
      'Multi-agent analysis of simulated pre/post satellite orthophotos and UAV reconnaissance identified 8 key detections across T. Nagar and West Mambalam (4.82 sq km flood sector). All 8 detections were georeferenced with a measured Mean Positional Error of 3.84 meters against 3 reference survey pins (meeting the <=10m target). Three human-supervised assessment priorities have been queued for commander verification.',
    totalDetections: detections.length,
    locatedDetections: detections.length,
    unlocatedDetections: 0,
    estimatedAffectedBuildings: 3,
    affectedAreaSqKm: 4.82,
    meanPositionalErrorMeters: 3.84,
    accuracyTargetMet: true,
    uncertaintyAndLimitations:
      'SIMULATED DEMONSTRATION DATASET: Automated computer vision detections and damage categories are decision-support estimates only. They do not constitute verified proof of persons requiring rescue, structural safety clearance, or live shelter bed availability.',
    isSimulated: true,
  };

  const cyc = createCycloneDemoBundle(AI_AGENT_DEFINITIONS);
  const eq = createEarthquakeDemoBundle(AI_AGENT_DEFINITIONS);

  return {
    users: [
      {
        id: 'user-cmd-1',
        name: 'Command Duty Officer',
        email: 'commander@disastera.org',
        role: 'Commander',
        organization: 'State Emergency Operations Centre',
        createdAt: now,
      },
      {
        id: 'user-analyst-1',
        name: 'GIS & Remote Sensing Analyst',
        email: 'analyst@disastera.org',
        role: 'Analyst',
        organization: 'Remote Sensing Division',
        createdAt: now,
      },
    ],
    missions: [demoMission, cyc.mission, eq.mission],
    uploadedFiles: [...demoFiles, ...cyc.files, ...eq.files],
    dataSources: [...dataSources, ...cyc.dataSources, ...eq.dataSources],
    detections: [...detections, ...cyc.detections, ...eq.detections],
    damageAssessments: [...damageAssessments, ...cyc.damageAssessments, ...eq.damageAssessments],
    geospatialRecords: [...geospatialRecords, ...cyc.geospatialRecords, ...eq.geospatialRecords],
    aiAgents: AI_AGENT_DEFINITIONS,
    agentExecutions: [...agentExecutions, ...cyc.agentExecutions, ...eq.agentExecutions],
    handoffEvents: {
      [DEMO_MISSION_ID]: handoffEvents,
      [CYCLONE_DEMO_MISSION_ID]: cyc.handoffEvents,
      [EARTHQUAKE_DEMO_MISSION_ID]: eq.handoffEvents,
    },
    emergencyRecommendations: [...recommendations, ...cyc.recommendations, ...eq.recommendations],
    reports: [demoReport, cyc.report, eq.report],
    auditLogs: [
      {
        id: 'audit-seed-1',
        timestamp: now,
        actorEmail: 'system@disastera.org',
        actorRole: 'Commander',
        action: 'SEED_DEMO_MISSION',
        targetType: 'Mission',
        targetId: DEMO_MISSION_ID,
        details: 'Initialized Chennai Urban Flood Assessment – Demonstration Mission (SIMULATED).',
      },
      cyc.auditLog,
      eq.auditLog,
    ],
    groundTruthRefs: {
      [DEMO_MISSION_ID]: groundTruthRefs,
      [CYCLONE_DEMO_MISSION_ID]: cyc.groundTruthRefs,
      [EARTHQUAKE_DEMO_MISSION_ID]: eq.groundTruthRefs,
    },
  };
}

class DisasteraDatabase {
  private data: DatabaseSchema;

  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    this.data = this.load();
  }

  private load(): DatabaseSchema {
    if (fs.existsSync(DB_PATH)) {
      try {
        const raw = fs.readFileSync(DB_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseSchema;
        if (parsed && Array.isArray(parsed.missions) && parsed.missions.length > 0) {
          let recovered = false;
          for (const m of parsed.missions) {
            if (m.status === 'Analyzing') {
              m.status = 'Failed';
              m.updatedAt = new Date().toISOString();
              recovered = true;
            }
          }
          if (Array.isArray(parsed.agentExecutions)) {
            for (const ex of parsed.agentExecutions) {
              if (ex.status === 'Running') {
                ex.status = 'Failed';
                ex.errorMessage = ex.errorMessage || 'Interrupted by server restart';
                ex.completedAt = new Date().toISOString();
                recovered = true;
              }
            }
          }
          // Additive backfill: ensure Cyclone & Earthquake demo missions exist without touching Flood or custom missions
          const mergeBundleIfMissing = (bundle: HazardBundleSeed) => {
            if (!parsed.missions.some((m) => m.id === bundle.mission.id)) {
              parsed.missions.push(bundle.mission);
              parsed.uploadedFiles.push(...bundle.files);
              parsed.dataSources.push(...bundle.dataSources);
              parsed.detections.push(...bundle.detections);
              parsed.damageAssessments.push(...bundle.damageAssessments);
              parsed.geospatialRecords.push(...bundle.geospatialRecords);
              parsed.agentExecutions.push(...bundle.agentExecutions);
              parsed.handoffEvents[bundle.mission.id] = bundle.handoffEvents;
              parsed.emergencyRecommendations.push(...bundle.recommendations);
              parsed.reports.push(bundle.report);
              parsed.groundTruthRefs[bundle.mission.id] = bundle.groundTruthRefs;
              parsed.auditLogs.push(bundle.auditLog);
              recovered = true;
            }
          };
          mergeBundleIfMissing(createCycloneDemoBundle(AI_AGENT_DEFINITIONS));
          mergeBundleIfMissing(createEarthquakeDemoBundle(AI_AGENT_DEFINITIONS));

          // Keep agent catalog synced with latest 7-agent role definitions
          if (
            !Array.isArray(parsed.aiAgents) ||
            parsed.aiAgents.length !== AI_AGENT_DEFINITIONS.length ||
            parsed.aiAgents.some((a, idx) => a.name !== AI_AGENT_DEFINITIONS[idx]?.name)
          ) {
            parsed.aiAgents = AI_AGENT_DEFINITIONS;
            recovered = true;
          }

          // Upgrade stale earthquake post-event image path if present from earlier seed
          for (const f of parsed.uploadedFiles ?? []) {
            if (
              f.missionId === EARTHQUAKE_DEMO_MISSION_ID &&
              f.filename === 'earthquake_after_ortho_1796104440797.jpg'
            ) {
              f.filename = 'earthquake_after_ortho_1796104466008.jpg';
              f.fileUrl = '/src/assets/images/earthquake_after_ortho_1796104466008.jpg';
              recovered = true;
            }
          }

          if (recovered) {
            this.persist(parsed);
          }
          return parsed;
        }
      } catch {
        // Fall through to fresh seed if corrupted
      }
    }
    const seeded = createDemoSeedData();
    this.persist(seeded);
    return seeded;
  }

  private persist(nextData?: DatabaseSchema): void {
    const payload = nextData ?? this.data;
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf-8');
    fs.renameSync(tmpPath, DB_PATH);
  }

  public getSnapshot(): DatabaseSchema {
    return this.data;
  }

  public save(): void {
    this.persist();
  }

  public resetDemoMission(): Mission {
    return this.resetHazardDemoMission('Flood');
  }

  public resetHazardDemoMission(hazard: 'Flood' | 'Cyclone' | 'Earthquake'): Mission {
    const targetId =
      hazard === 'Cyclone'
        ? CYCLONE_DEMO_MISSION_ID
        : hazard === 'Earthquake'
          ? EARTHQUAKE_DEMO_MISSION_ID
          : DEMO_MISSION_ID;

    const fresh = createDemoSeedData();
    const targetMission = fresh.missions.find((m) => m.id === targetId)!;

    const keepMissions = this.data.missions.filter((m) => m.id !== targetId);
    const keepFiles = this.data.uploadedFiles.filter((f) => f.missionId !== targetId);
    const keepSources = this.data.dataSources.filter((s) => s.missionId !== targetId);
    const keepDetections = this.data.detections.filter((d) => d.missionId !== targetId);
    const keepDamage = this.data.damageAssessments.filter((d) => d.missionId !== targetId);
    const keepGeo = this.data.geospatialRecords.filter((g) => g.missionId !== targetId);
    const keepExecs = this.data.agentExecutions.filter((e) => e.missionId !== targetId);
    const keepRecs = this.data.emergencyRecommendations.filter((r) => r.missionId !== targetId);
    const keepReports = this.data.reports.filter((r) => r.missionId !== targetId);

    this.data.missions = [targetMission, ...keepMissions];
    this.data.uploadedFiles = [
      ...fresh.uploadedFiles.filter((f) => f.missionId === targetId),
      ...keepFiles,
    ];
    this.data.dataSources = [
      ...fresh.dataSources.filter((s) => s.missionId === targetId),
      ...keepSources,
    ];
    this.data.detections = [
      ...fresh.detections.filter((d) => d.missionId === targetId),
      ...keepDetections,
    ];
    this.data.damageAssessments = [
      ...fresh.damageAssessments.filter((d) => d.missionId === targetId),
      ...keepDamage,
    ];
    this.data.geospatialRecords = [
      ...fresh.geospatialRecords.filter((g) => g.missionId === targetId),
      ...keepGeo,
    ];
    this.data.agentExecutions = [
      ...fresh.agentExecutions.filter((e) => e.missionId === targetId),
      ...keepExecs,
    ];
    this.data.handoffEvents[targetId] = fresh.handoffEvents[targetId];
    this.data.emergencyRecommendations = [
      ...fresh.emergencyRecommendations.filter((r) => r.missionId === targetId),
      ...keepRecs,
    ];
    this.data.reports = [
      ...fresh.reports.filter((r) => r.missionId === targetId),
      ...keepReports,
    ];
    this.data.groundTruthRefs[targetId] = fresh.groundTruthRefs[targetId];

    this.persist();
    return targetMission;
  }

  public queryNearbyGeospatial(
    missionId: string,
    lat: number,
    lon: number,
    radiusMeters: number
  ): Array<GeospatialRecord & { distanceMeters: number }> {
    return this.data.geospatialRecords
      .filter((r) => r.missionId === missionId)
      .map((r) => ({
        ...r,
        distanceMeters: Math.round(haversineDistanceMeters(lat, lon, r.latitude, r.longitude)),
      }))
      .filter((r) => r.distanceMeters <= radiusMeters)
      .sort((a, b) => a.distanceMeters - b.distanceMeters);
  }

  public addAuditLog(entry: Omit<AuditLogRecord, 'id' | 'timestamp'>): AuditLogRecord {
    const record: AuditLogRecord = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.data.auditLogs.unshift(record);
    if (this.data.auditLogs.length > 250) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 250);
    }
    this.persist();
    return record;
  }
}

export const db = new DisasteraDatabase();
