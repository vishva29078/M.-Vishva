import fs from 'fs';
import { AI_AGENT_DEFINITIONS, DEMO_MISSION_ID, UPLOADS_DIR, db } from './db';
import {
  CYCLONE_DEMO_MISSION_ID,
  EARTHQUAKE_DEMO_MISSION_ID,
} from './cyclonesEarthquakesSeed';
import {
  analyzeImageWithGemini,
  isGeminiConfigured,
  resolveSafeAssetOrUploadPath,
  synthesizeEmergencyPlanWithGemini,
} from './geminiService';
import {
  evaluateGeoreferencingAccuracy,
  projectSatelliteBboxToGround,
  projectUavBboxToGround,
} from '../src/lib/georeferencing';
import { countBuildingsRequiringAssessment } from '../src/lib/analytics';
import type {
  AgentExecutionRecord,
  AgentHandoffEvent,
  DamageAssessmentRecord,
  DetectionRecord,
  EmergencyRecommendation,
  GeospatialRecord,
  MissionReport,
  UploadedFileRecord,
} from '../src/types/disastera';

const activePipelines = new Set<string>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isMissionAnalyzing(missionId: string): boolean {
  return activePipelines.has(missionId);
}

/**
 * Initializes fresh Idle execution records for all 7 agents for a mission.
 */
function initializeAgentExecutions(missionId: string, mode: AgentExecutionRecord['mode']): AgentExecutionRecord[] {
  const snap = db.getSnapshot();
  snap.agentExecutions = snap.agentExecutions.filter((e) => e.missionId !== missionId);
  const records: AgentExecutionRecord[] = AI_AGENT_DEFINITIONS.map((def, idx) => ({
    id: `exec-${missionId}-${def.id}`,
    missionId,
    agentId: def.id,
    agentName: def.name,
    order: def.order,
    currentTask: 'Awaiting orchestrator dispatch',
    status: 'Idle',
    startedAt: null,
    completedAt: null,
    durationMs: null,
    outputSummary: '',
    errorMessage: null,
    handoffTo: idx < AI_AGENT_DEFINITIONS.length - 1 ? AI_AGENT_DEFINITIONS[idx + 1].name : null,
    mode,
  }));
  snap.agentExecutions.push(...records);
  snap.handoffEvents[missionId] = [];
  db.save();
  return records;
}

function updateAgentExecution(
  missionId: string,
  agentId: string,
  patch: Partial<AgentExecutionRecord>
): void {
  const snap = db.getSnapshot();
  const target = snap.agentExecutions.find(
    (e) => e.missionId === missionId && e.agentId === agentId
  );
  if (target) {
    Object.assign(target, patch);
    db.save();
  }
}

function recordHandoff(
  missionId: string,
  fromAgent: string,
  toAgent: string,
  message: string,
  payloadSummary: string
): void {
  const snap = db.getSnapshot();
  if (!snap.handoffEvents[missionId]) {
    snap.handoffEvents[missionId] = [];
  }
  const event: AgentHandoffEvent = {
    id: `hf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fromAgent,
    toAgent,
    message,
    timestamp: new Date().toISOString(),
    payloadSummary,
  };
  snap.handoffEvents[missionId].push(event);
  db.save();
}

function parseGeoJsonUpload(
  file: UploadedFileRecord,
  missionId: string
): GeospatialRecord[] {
  const resolved = resolveSafeAssetOrUploadPath(file.fileUrl, UPLOADS_DIR);
  if (!resolved) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(resolved, 'utf-8')) as {
      type?: string;
      features?: Array<{
        properties?: Record<string, unknown>;
        geometry?: { type?: string; coordinates?: unknown };
      }>;
    };
    if (raw.type !== 'FeatureCollection' || !Array.isArray(raw.features)) return [];
    const results: GeospatialRecord[] = [];
    for (let i = 0; i < Math.min(raw.features.length, 50); i++) {
      const f = raw.features[i];
      const geomType = f.geometry?.type;
      const coords = f.geometry?.coordinates;
      if (!coords) continue;
      let lat = 0;
      let lon = 0;
      if (geomType === 'Point' && Array.isArray(coords) && coords.length >= 2) {
        lon = Number(coords[0]);
        lat = Number(coords[1]);
      } else if (
        geomType === 'Polygon' &&
        Array.isArray(coords) &&
        Array.isArray(coords[0]) &&
        Array.isArray((coords[0] as unknown[])[0])
      ) {
        const pt = (coords[0] as number[][])[0];
        lon = Number(pt[0]);
        lat = Number(pt[1]);
      } else if (geomType === 'LineString' && Array.isArray(coords) && Array.isArray(coords[0])) {
        const pt = coords[0] as number[];
        lon = Number(pt[0]);
        lat = Number(pt[1]);
      } else {
        continue;
      }
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const props = f.properties ?? {};
      const recTypeRaw = String(props.type || props.recordType || '').toLowerCase();
      const recordType: GeospatialRecord['recordType'] =
        recTypeRaw.includes('hospital')
          ? 'hospital'
          : recTypeRaw.includes('shelter')
            ? 'shelter'
            : recTypeRaw.includes('evac')
              ? 'evacuation_route'
              : recTypeRaw.includes('road')
                ? 'road_segment'
                : recTypeRaw.includes('cyclone_track')
                  ? 'cyclone_track'
                  : recTypeRaw.includes('cone')
                    ? 'cyclone_forecast_cone'
                    : recTypeRaw.includes('surge')
                      ? 'storm_surge_zone'
                      : recTypeRaw.includes('wind')
                        ? 'wind_zone'
                        : recTypeRaw.includes('rainfall')
                          ? 'rainfall_zone'
                          : recTypeRaw.includes('coastal')
                            ? 'coastal_risk_zone'
                            : recTypeRaw.includes('population')
                              ? 'population_cluster'
                              : recTypeRaw.includes('epicenter')
                                ? 'seismic_epicenter'
                                : recTypeRaw.includes('station')
                                  ? 'seismic_station'
                                  : recTypeRaw.includes('impact')
                                    ? 'impact_zone'
                                    : recTypeRaw.includes('flood')
                                      ? 'flood_zone'
                                      : 'uploaded_feature';

      results.push({
        id: `geo-up-${file.id}-${i}`,
        missionId,
        recordType,
        name: String(props.name || props.label || `${file.originalName} #${i + 1}`),
        latitude: lat,
        longitude: lon,
        geometryType: geomType as 'Point' | 'Polygon' | 'LineString',
        coordinates: coords as GeospatialRecord['coordinates'],
        accessibilityStatus:
          props.accessibilityStatus === 'flood_submerged' ||
          props.accessibilityStatus === 'partially_blocked' ||
          props.accessibilityStatus === 'accessible'
            ? props.accessibilityStatus
            : 'unknown',
        capacityInfo: props.capacityInfo ? String(props.capacityInfo) : null,
        sourceDataset: file.originalName,
        isSimulated: false,
      });
    }
    return results;
  } catch {
    return [];
  }
}

function parseCsvDatasetUpload(
  file: UploadedFileRecord,
  missionId: string
): { geoRecords: GeospatialRecord[]; gtRefs: Array<{ detectionId: string; trueLatitude: number; trueLongitude: number; label: string }> } {
  const resolved = resolveSafeAssetOrUploadPath(file.fileUrl, UPLOADS_DIR);
  if (!resolved) return { geoRecords: [], gtRefs: [] };
  try {
    const raw = fs.readFileSync(resolved, 'utf-8');
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return { geoRecords: [], gtRefs: [] };

    const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, '').toLowerCase());
    const idxLat = headers.findIndex((h) => h === 'lat' || h === 'latitude' || h === 'truelatitude');
    const idxLon = headers.findIndex((h) => h === 'lon' || h === 'lng' || h === 'longitude' || h === 'truelongitude');
    const idxName = headers.findIndex((h) => h === 'name' || h === 'label' || h === 'facility');
    const idxType = headers.findIndex((h) => h === 'type' || h === 'category' || h === 'recordtype');
    const idxDetId = headers.findIndex((h) => h === 'detectionid' || h === 'detection_id');
    const idxStatus = headers.findIndex((h) => h === 'status' || h === 'accessibilitystatus');

    const geoRecords: GeospatialRecord[] = [];
    const gtRefs: Array<{ detectionId: string; trueLatitude: number; trueLongitude: number; label: string }> = [];

    for (let i = 1; i < Math.min(lines.length, 101); i++) {
      const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const lat = idxLat >= 0 ? Number(cols[idxLat]) : NaN;
      const lon = idxLon >= 0 ? Number(cols[idxLon]) : NaN;
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        continue;
      }
      const label = idxName >= 0 && cols[idxName] ? cols[idxName] : `${file.originalName} Row ${i}`;
      const detId = idxDetId >= 0 ? cols[idxDetId] : '';
      if (detId) {
        gtRefs.push({
          detectionId: detId,
          trueLatitude: lat,
          trueLongitude: lon,
          label,
        });
      }
      const rawType = idxType >= 0 ? cols[idxType].toLowerCase() : '';
      const recordType: GeospatialRecord['recordType'] = rawType.includes('hospital')
        ? 'hospital'
        : rawType.includes('shelter')
          ? 'shelter'
          : rawType.includes('evac')
            ? 'evacuation_route'
            : rawType.includes('road')
              ? 'road_segment'
              : rawType.includes('station')
                ? 'seismic_station'
                : rawType.includes('epicenter')
                  ? 'seismic_epicenter'
                  : rawType.includes('surge')
                    ? 'storm_surge_zone'
                    : rawType.includes('flood')
                      ? 'flood_zone'
                      : 'uploaded_feature';

      const rawStatus = idxStatus >= 0 ? cols[idxStatus].toLowerCase() : '';
      const accessibilityStatus: GeospatialRecord['accessibilityStatus'] = rawStatus.includes('submerged')
        ? 'flood_submerged'
        : rawStatus.includes('block')
          ? 'partially_blocked'
          : rawStatus.includes('access') || rawStatus.includes('clear')
            ? 'accessible'
            : 'unknown';

      geoRecords.push({
        id: `geo-up-${file.id}-csv-${i}`,
        missionId,
        recordType,
        name: label,
        latitude: lat,
        longitude: lon,
        geometryType: 'Point',
        coordinates: [lon, lat],
        accessibilityStatus,
        capacityInfo: null,
        sourceDataset: file.originalName,
        isSimulated: false,
      });
    }
    return { geoRecords, gtRefs };
  } catch {
    return { geoRecords: [], gtRefs: [] };
  }
}

/**
 * Executes the Central Orchestrator and all 7 specialized AI agents for a mission.
 */
export async function runMissionPipeline(
  missionId: string,
  options: { isDemoReplay?: boolean; actorEmail?: string } = {}
): Promise<void> {
  if (activePipelines.has(missionId)) {
    return;
  }
  activePipelines.add(missionId);

  const snap = db.getSnapshot();
  const mission = snap.missions.find((m) => m.id === missionId);
  if (!mission) {
    activePipelines.delete(missionId);
    throw new Error(`Mission ${missionId} not found.`);
  }

  const useGemini = isGeminiConfigured() && !options.isDemoReplay && !mission.isSimulated;
  const pipelineMode: AgentExecutionRecord['mode'] = useGemini
    ? 'LIVE_GEMINI'
    : mission.isSimulated
      ? 'SIMULATED_DEMO'
      : 'DETERMINISTIC_ENGINE';

  mission.status = 'Analyzing';
  mission.updatedAt = new Date().toISOString();
  initializeAgentExecutions(missionId, pipelineMode);

  try {
    const missionFiles = snap.uploadedFiles.filter((f) => f.missionId === missionId);

    // =========================================================================
    // AGENT 1: DATA COLLECTION AGENT
    // =========================================================================
    const a1Start = Date.now();
    updateAgentExecution(missionId, 'agent-1', {
      status: 'Running',
      startedAt: new Date(a1Start).toISOString(),
      currentTask: 'Validating uploaded files and extracting GNSS/GeoTransform metadata',
    });
    await sleep(320);

    const imageFiles = missionFiles.filter((f) =>
      ['satellite_before', 'satellite_after', 'uav_image', 'uav_video'].includes(f.sourceType)
    );
    const gisFiles = missionFiles.filter((f) =>
      ['geojson_dataset', 'csv_dataset'].includes(f.sourceType)
    );

    const completeMetaCount = missionFiles.filter((f) => f.metadataStatus === 'complete').length;
    const missingMetaCount = missionFiles.filter((f) => f.metadataStatus === 'missing_georef').length;

    // Parse any uploaded GeoJSON or CSV datasets into geospatial records & ground-truth pins
    const parsedUploadedGeo: GeospatialRecord[] = [];
    const parsedGtRefs: Array<{ detectionId: string; trueLatitude: number; trueLongitude: number; label: string }> = [];
    for (const gf of gisFiles) {
      if (gf.sourceType === 'geojson_dataset') {
        parsedUploadedGeo.push(...parseGeoJsonUpload(gf, missionId));
      } else if (gf.sourceType === 'csv_dataset') {
        const csvRes = parseCsvDatasetUpload(gf, missionId);
        parsedUploadedGeo.push(...csvRes.geoRecords);
        parsedGtRefs.push(...csvRes.gtRefs);
      }
    }
    if (parsedUploadedGeo.length > 0) {
      snap.geospatialRecords = snap.geospatialRecords
        .filter((g) => !(g.missionId === missionId && g.id.startsWith('geo-up-')))
        .concat(parsedUploadedGeo);
      if (mission.centerLat === null) {
        mission.centerLat = parsedUploadedGeo[0].latitude;
        mission.centerLon = parsedUploadedGeo[0].longitude;
      }
      db.save();
    }
    if (parsedGtRefs.length > 0) {
      snap.groundTruthRefs[missionId] = parsedGtRefs;
      db.save();
    }

    updateAgentExecution(missionId, 'agent-1', {
      status: 'Completed',
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - a1Start,
      currentTask: 'Ingestion & metadata check finished',
      outputSummary: `Validated ${missionFiles.length} file(s) (${imageFiles.length} imagery, ${gisFiles.length} GIS). Complete georef metadata: ${completeMetaCount}; missing metadata: ${missingMetaCount}.`,
    });
    recordHandoff(
      missionId,
      AI_AGENT_DEFINITIONS[0].name,
      AI_AGENT_DEFINITIONS[1].name,
      `Dispatched ${imageFiles.length} validated imagery asset(s) for object detection.`,
      `${missionFiles.length} files · ${missingMetaCount} missing GNSS`
    );

    // =========================================================================
    // AGENT 2: COMPUTER VISION AGENT
    // =========================================================================
    const a2Start = Date.now();
    updateAgentExecution(missionId, 'agent-2', {
      status: 'Running',
      startedAt: new Date(a2Start).toISOString(),
      currentTask: useGemini
        ? 'Running Gemini Vision multimodal object detection on uploaded imagery'
        : 'Running demonstration/deterministic object detection pipeline',
    });
    await sleep(380);

    const isSeededDemoMission =
      mission.isSimulated &&
      (missionId === DEMO_MISSION_ID ||
        missionId === CYCLONE_DEMO_MISSION_ID ||
        missionId === EARTHQUAKE_DEMO_MISSION_ID);

    let newDetections: DetectionRecord[] = [];
    let cvNotes = '';

    if (isSeededDemoMission) {
      // Reload clean simulated detections from seed if replaying Flood/Cyclone/Earthquake demo
      const freshDemo = db.getSnapshot().detections.filter((d) => d.missionId === missionId);
      if (freshDemo.length > 0) {
        newDetections = freshDemo;
        cvNotes = `Detected ${newDetections.length} objects across ${mission.category.toLowerCase()} satellite & UAV demo frames (SIMULATED).`;
      }
    } else if (imageFiles.length > 0) {
      const targetImages = imageFiles.filter((f) => f.sourceType !== 'satellite_before');
      const inspectList = targetImages.length > 0 ? targetImages : imageFiles;

      let usedLive = false;
      let usedFallback = false;

      for (const imgFile of inspectList) {
        const absPath = resolveSafeAssetOrUploadPath(imgFile.fileUrl, UPLOADS_DIR);
        if (useGemini && absPath && imgFile.mimeType.startsWith('image/')) {
          const visionRes = await analyzeImageWithGemini(
            absPath,
            imgFile.mimeType,
            mission.category,
            imgFile.sourceType
          );
          usedLive = true;
          for (let i = 0; i < visionRes.detections.length; i++) {
            const det = visionRes.detections[i];
            newDetections.push({
              id: `det-${missionId}-${imgFile.id}-${i}-${Date.now()}`,
              missionId,
              fileId: imgFile.id,
              objectClass: det.objectClass,
              label: det.label,
              confidence: det.confidence,
              bbox: det.bbox,
              frameIndex: 0,
              timestamp: imgFile.captureTimestamp,
              latitude: null,
              longitude: null,
              altitudeMeters: null,
              georeferencingStatus: 'unlocated',
              georeferencingConfidence: 0,
              estimatedPositionalErrorMeters: null,
              damageCategory: det.damageCategory,
              damageConfidence: det.damageConfidence,
              evidenceNote: det.evidenceNote,
              isSimulated: false,
            });
          }
        } else {
          usedFallback = true;
          const isVideo = imgFile.sourceType === 'uav_video';
          const framesToGenerate = isVideo ? [0, 4, 8] : [0];
          const baseTime = new Date(imgFile.captureTimestamp).getTime() || Date.now();

          for (const frameIdx of framesToGenerate) {
            const offsetShift = frameIdx * 0.015;
            const frameTs = new Date(baseTime + frameIdx * 1000).toISOString();
            const defaultMinorDamage =
              mission.category === 'Earthquake'
                ? ('Minor damage' as const)
                : ('Possible minor damage' as const);
            const defaultPrimaryDamage =
              mission.category === 'Earthquake'
                ? ('Moderate damage' as const)
                : ('Unknown / requires inspection' as const);

            const fallbackItems = [
              {
                objectClass: 'building' as const,
                label: `${isVideo ? `Frame #${frameIdx} ` : ''}${
                  mission.category === 'Earthquake'
                    ? 'Structural Roof / Masonry Zone'
                    : mission.category === 'Cyclone'
                      ? 'Coastal Structure Roof Exposure'
                      : 'Primary Structure'
                } in ${imgFile.originalName}`,
                confidence: 0.84,
                bbox: { x: Math.min(0.6, 0.18 + offsetShift), y: 0.22, w: 0.32, h: 0.28 },
                damageCategory: defaultPrimaryDamage,
                damageConfidence: 0.62,
                evidenceNote: isVideo
                  ? `Sample video frame #${frameIdx} detection (demonstration mode; server video decoding requires native FFmpeg/YOLO worker).`
                  : `Preliminary ${mission.category.toLowerCase()} demonstration detection (configure GEMINI_API_KEY for live multimodal inference; ground verification required).`,
              },
              {
                objectClass: 'road' as const,
                label: `${isVideo ? `Frame #${frameIdx} ` : ''}Access Corridor in ${imgFile.originalName}`,
                confidence: 0.79,
                bbox: { x: 0.1, y: Math.min(0.75, 0.65 + offsetShift * 0.4), w: 0.76, h: 0.18 },
                damageCategory: defaultMinorDamage,
                damageConfidence: 0.58,
                evidenceNote: isVideo
                  ? `Sample video frame #${frameIdx} road corridor overlay (demonstration mode).`
                  : 'Preliminary road corridor detection (configure GEMINI_API_KEY for live multimodal inference).',
              },
            ];
            fallbackItems.forEach((det, idx) => {
              newDetections.push({
                id: `det-${missionId}-${imgFile.id}-f${frameIdx}-${idx}-${Date.now()}`,
                missionId,
                fileId: imgFile.id,
                objectClass: det.objectClass,
                label: det.label,
                confidence: det.confidence,
                bbox: det.bbox,
                frameIndex: frameIdx,
                timestamp: frameTs,
                latitude: null,
                longitude: null,
                altitudeMeters: null,
                georeferencingStatus: 'unlocated',
                georeferencingConfidence: 0,
                estimatedPositionalErrorMeters: null,
                damageCategory: det.damageCategory,
                damageConfidence: det.damageConfidence,
                evidenceNote: det.evidenceNote,
                isSimulated: true,
              });
            });
          }
        }
      }

      mission.analysisMode =
        usedLive && usedFallback
          ? 'HYBRID'
          : usedLive
            ? 'LIVE_GEMINI_VISION'
            : 'SIMULATED_DEMO';

      cvNotes = usedLive
        ? `Gemini Vision processed ${inspectList.length} asset(s) and extracted ${newDetections.length} detection(s).`
        : `Demonstration CV mode generated ${newDetections.length} sample bounding box(es) (${useGemini ? 'video fallback' : 'no GEMINI_API_KEY active'}).`;

      snap.detections = snap.detections.filter((d) => d.missionId !== missionId).concat(newDetections);
      db.save();
    } else {
      cvNotes = 'No imagery files uploaded; skipped visual bounding-box extraction.';
    }

    updateAgentExecution(missionId, 'agent-2', {
      status: 'Completed',
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - a2Start,
      currentTask: 'Object detection complete',
      outputSummary: cvNotes,
    });
    recordHandoff(
      missionId,
      AI_AGENT_DEFINITIONS[1].name,
      AI_AGENT_DEFINITIONS[2].name,
      `Passed ${newDetections.length} bounding-box detection(s) for ${mission.category.toLowerCase()} severity estimation.`,
      `${newDetections.length} objects detected`
    );

    // =========================================================================
    // AGENT 3: DAMAGE ASSESSMENT AGENT
    // =========================================================================
    const a3Start = Date.now();
    updateAgentExecution(missionId, 'agent-3', {
      status: 'Running',
      startedAt: new Date(a3Start).toISOString(),
      currentTask: 'Comparing pre/post imagery and estimating structural & flood damage tiers',
    });
    await sleep(340);

    const hasBefore = missionFiles.some((f) => f.sourceType === 'satellite_before');
    const hasAfter = missionFiles.some((f) => f.sourceType === 'satellite_after');

    if (!isSeededDemoMission) {
      const dmgRecords: DamageAssessmentRecord[] = newDetections.slice(0, 6).map((d, idx) => ({
        id: `dmg-${missionId}-${idx}-${Date.now()}`,
        missionId,
        detectionId: d.id,
        sectorName: d.label,
        category: d.damageCategory,
        floodDepthEstimateMeters: d.objectClass === 'flood_region' ? 0.65 : null,
        beforeFileId: missionFiles.find((f) => f.sourceType === 'satellite_before')?.id ?? null,
        afterFileId: d.fileId,
        confidence: d.damageConfidence,
        evidenceSummary: d.evidenceNote,
        disclaimer:
          'Automated remote-sensing estimate only. Does not verify structural safety or confirm occupant rescue need.',
        isSimulated: d.isSimulated,
        createdAt: new Date().toISOString(),
      }));
      snap.damageAssessments = snap.damageAssessments
        .filter((da) => da.missionId !== missionId)
        .concat(dmgRecords);
      db.save();
    }

    const severeCount = newDetections.filter((d) => d.damageCategory === 'Severe damage').length;
    const majorCount = newDetections.filter(
      (d) => d.damageCategory === 'Possible major damage' || d.damageCategory === 'Moderate damage'
    ).length;

    updateAgentExecution(missionId, 'agent-3', {
      status: 'Completed',
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - a3Start,
      currentTask: `${mission.category} damage estimation finished`,
      outputSummary: `${hasBefore && hasAfter ? 'Pre/post comparison complete. ' : ''}Flagged ${severeCount} severe and ${majorCount} moderate/major damage items requiring field verification.`,
    });
    recordHandoff(
      missionId,
      AI_AGENT_DEFINITIONS[2].name,
      AI_AGENT_DEFINITIONS[3].name,
      'Submitted preliminary damage tier estimates for WGS84 coordinate projection.',
      `${severeCount} severe · ${majorCount} moderate/major`
    );

    // =========================================================================
    // AGENT 4: GEOREFERENCING AGENT
    // =========================================================================
    const a4Start = Date.now();
    updateAgentExecution(missionId, 'agent-4', {
      status: 'Running',
      startedAt: new Date(a4Start).toISOString(),
      currentTask: 'Projecting image detections via camera intrinsics / GeoTransform',
    });
    await sleep(310);

    let locatedCount = 0;
    let unlocatedCount = 0;

    for (const det of newDetections) {
      const srcFile = missionFiles.find((f) => f.id === det.fileId);
      if (srcFile?.uavMetadata) {
        const proj = projectUavBboxToGround(det.bbox, srcFile.uavMetadata);
        det.latitude = proj.latitude;
        det.longitude = proj.longitude;
        det.altitudeMeters = proj.altitudeMeters;
        det.georeferencingStatus = proj.status;
        det.georeferencingConfidence = proj.confidence;
        det.estimatedPositionalErrorMeters = proj.estimatedPositionalErrorMeters;
      } else if (srcFile?.geoTransform) {
        const proj = projectSatelliteBboxToGround(det.bbox, srcFile.geoTransform);
        det.latitude = proj.latitude;
        det.longitude = proj.longitude;
        det.altitudeMeters = proj.altitudeMeters;
        det.georeferencingStatus = proj.status;
        det.georeferencingConfidence = proj.confidence;
        det.estimatedPositionalErrorMeters = proj.estimatedPositionalErrorMeters;
      } else if (!isSeededDemoMission) {
        // Strictly refuse to invent coordinates when metadata is missing
        det.latitude = null;
        det.longitude = null;
        det.altitudeMeters = null;
        det.georeferencingStatus = 'unlocated';
        det.georeferencingConfidence = 0;
        det.estimatedPositionalErrorMeters = null;
      }

      if (det.georeferencingStatus === 'unlocated' || det.latitude === null) {
        unlocatedCount += 1;
      } else {
        locatedCount += 1;
      }
    }

    const firstLocated = newDetections.find((d) => d.latitude !== null && d.longitude !== null);
    if (firstLocated && mission.centerLat === null) {
      mission.centerLat = firstLocated.latitude;
      mission.centerLon = firstLocated.longitude;
    }

    const gtRefs = snap.groundTruthRefs[missionId] ?? [];
    const accuracyEval = evaluateGeoreferencingAccuracy(newDetections, gtRefs);
    db.save();

    updateAgentExecution(missionId, 'agent-4', {
      status: 'Completed',
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - a4Start,
      currentTask: 'Coordinate transformation complete',
      outputSummary:
        `Georeferenced ${locatedCount} detection(s); ${unlocatedCount} marked unlocated due to absent GNSS/GeoTransform.` +
        (accuracyEval.meanPositionalErrorMeters !== null
          ? ` Ground-truth MPE: ${accuracyEval.meanPositionalErrorMeters}m (<=10m target ${accuracyEval.targetAchieved ? 'achieved' : 'not met'}).`
          : ' No ground-truth pins provided for this mission.'),
    });
    recordHandoff(
      missionId,
      AI_AGENT_DEFINITIONS[3].name,
      AI_AGENT_DEFINITIONS[4].name,
      `Produced GeoJSON records for ${locatedCount} located detection(s); withheld ${unlocatedCount} unlocated.`,
      `${locatedCount} located · ${unlocatedCount} unlocated`
    );

    // =========================================================================
    // AGENT 5: GEOSPATIAL INTELLIGENCE AGENT
    // =========================================================================
    const a5Start = Date.now();
    updateAgentExecution(missionId, 'agent-5', {
      status: 'Running',
      startedAt: new Date(a5Start).toISOString(),
      currentTask: 'Querying nearby hospitals, emergency shelters, and road accessibility',
    });
    await sleep(320);

    let nearbyFacilities: Array<GeospatialRecord & { distanceMeters: number }> = [];
    if (mission.centerLat !== null && mission.centerLon !== null) {
      nearbyFacilities = db.queryNearbyGeospatial(
        missionId,
        mission.centerLat,
        mission.centerLon,
        8000
      );
      if (nearbyFacilities.length === 0) {
        // Also check demo reference facilities if within 8km of Chennai
        nearbyFacilities = db.queryNearbyGeospatial(
          DEMO_MISSION_ID,
          mission.centerLat,
          mission.centerLon,
          8000
        );
      }
    }

    const hospitals = nearbyFacilities.filter((f) => f.recordType === 'hospital');
    const shelters = nearbyFacilities.filter((f) => f.recordType === 'shelter');
    const blockedRoads = nearbyFacilities.filter(
      (f) => f.recordType === 'road_segment' && f.accessibilityStatus !== 'accessible'
    );

    updateAgentExecution(missionId, 'agent-5', {
      status: 'Completed',
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - a5Start,
      currentTask: 'Facility & route accessibility scan complete',
      outputSummary: `Located ${hospitals.length} hospital(s), ${shelters.length} shelter(s), and ${blockedRoads.length} restricted/flooded road segment(s) within 8 km.`,
    });
    recordHandoff(
      missionId,
      AI_AGENT_DEFINITIONS[4].name,
      AI_AGENT_DEFINITIONS[5].name,
      'Delivered proximity matrix of hospitals, shelters, and passable arterial routes.',
      `${hospitals.length} hospitals · ${shelters.length} shelters · ${blockedRoads.length} blocked roads`
    );

    // =========================================================================
    // AGENT 6: EMERGENCY RESPONSE AGENT
    // =========================================================================
    const a6Start = Date.now();
    updateAgentExecution(missionId, 'agent-6', {
      status: 'Running',
      startedAt: new Date(a6Start).toISOString(),
      currentTask: useGemini
        ? 'Synthesizing explainable response priorities with Gemini reasoning'
        : 'Synthesizing explainable human-supervised priorities',
    });
    await sleep(360);

    let execSummaryText = '';

    if (isSeededDemoMission) {
      execSummaryText =
        missionId === CYCLONE_DEMO_MISSION_ID
          ? 'Multi-agent assessment of simulated Bay of Bengal cyclone telemetry and coastal imagery queued 3 evacuation and readiness tasks pending commander review.'
          : missionId === EARTHQUAKE_DEMO_MISSION_ID
            ? 'Multi-agent seismic assessment of simulated Kachchh M6.4 earthquake data queued 3 structural USAR and corridor clearance tasks pending commander review.'
            : 'Multi-agent assessment of simulated Chennai flood data queued 3 prioritized field verification tasks. Human commander approval is required before any dispatch.';
    } else if (useGemini && newDetections.length > 0) {
      const detSummary = newDetections
        .map(
          (d) =>
            `- ${d.objectClass} (${d.label}), conf=${d.confidence}, damage=${d.damageCategory}, geo=${d.latitude ?? 'unlocated'},${d.longitude ?? 'unlocated'}: ${d.evidenceNote}`
        )
        .join('\n');
      const infraSummary =
        nearbyFacilities.length > 0
          ? nearbyFacilities
              .map(
                (f) =>
                  `- ${f.recordType}: ${f.name} (${f.distanceMeters}m, status=${f.accessibilityStatus})`
              )
              .join('\n')
          : 'No trusted local hospital/shelter GIS dataset was uploaded for this mission region.';

      const plan = await synthesizeEmergencyPlanWithGemini({
        missionName: mission.name,
        category: mission.category,
        locationName: mission.locationName,
        detectionsSummary: detSummary,
        infrastructureSummary: infraSummary,
      });

      execSummaryText = plan.executiveSummary;
      const newRecs: EmergencyRecommendation[] = plan.recommendations.map((r, idx) => ({
        id: `rec-${missionId}-${idx}-${Date.now()}`,
        missionId,
        identifiedProblem: r.identifiedProblem,
        supportingEvidence: r.supportingEvidence,
        locationName: r.locationName,
        latitude: firstLocated?.latitude ?? null,
        longitude: firstLocated?.longitude ?? null,
        priority: r.priority,
        suggestedResponse: r.suggestedResponse,
        requiredResources: r.requiredResources,
        alternateRoute: r.alternateRoute,
        confidenceLevel: r.confidenceLevel,
        uncertaintyNotes: r.uncertaintyNotes,
        humanVerificationStatus: 'pending_review',
        verifiedBy: null,
        verifiedAt: null,
        isSimulated: false,
      }));
      snap.emergencyRecommendations = snap.emergencyRecommendations
        .filter((er) => er.missionId !== missionId)
        .concat(newRecs);
      db.save();
    } else {
      const hasUnlocated = unlocatedCount > 0;
      const rec: EmergencyRecommendation = {
        id: `rec-${missionId}-0-${Date.now()}`,
        missionId,
        identifiedProblem:
          newDetections.length > 0
            ? `${newDetections.length} detected feature(s) require ground verification${hasUnlocated ? ' (coordinates missing on unlocated items)' : ''}`
            : 'Uploaded dataset requires manual GIS and field assessment',
        supportingEvidence: `Processed ${missionFiles.length} file(s); ${locatedCount} georeferenced, ${unlocatedCount} unlocated.`,
        locationName: mission.locationName,
        latitude: mission.centerLat,
        longitude: mission.centerLon,
        priority: severeCount > 0 ? 'Critical' : 'High',
        suggestedResponse: hasUnlocated
          ? 'Supply UAV GNSS/camera calibration metadata to resolve unlocated detections, and dispatch local reconnaissance team.'
          : 'Deploy assessment unit to inspect flagged structures and confirm access routes.',
        requiredResources: ['Field Assessment Officer', 'Survey GNSS Tablet'],
        alternateRoute:
          nearbyFacilities.find((f) => f.recordType === 'road_segment' && f.accessibilityStatus === 'accessible')
            ?.name ?? 'No verified road accessibility dataset uploaded for region',
        confidenceLevel: 0.72,
        uncertaintyNotes:
          'Automated assessment operates under demonstration/partial-metadata constraints; human verification required.',
        humanVerificationStatus: 'pending_review',
        verifiedBy: null,
        verifiedAt: null,
        isSimulated: mission.isSimulated || mission.analysisMode === 'SIMULATED_DEMO',
      };
      snap.emergencyRecommendations = snap.emergencyRecommendations
        .filter((er) => er.missionId !== missionId)
        .concat([rec]);
      execSummaryText = `Generated 1 explainable assessment recommendation pending human commander verification.`;
      db.save();
    }

    const recCount = snap.emergencyRecommendations.filter((r) => r.missionId === missionId).length;
    updateAgentExecution(missionId, 'agent-6', {
      status: 'Completed',
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - a6Start,
      currentTask: 'Response recommendations prepared',
      outputSummary: `Compiled ${recCount} explainable priority recommendation(s) with uncertainty notes. Status: pending human review.`,
    });
    recordHandoff(
      missionId,
      AI_AGENT_DEFINITIONS[5].name,
      AI_AGENT_DEFINITIONS[6].name,
      `Transferred ${recCount} human-supervised recommendation(s) for mission report synthesis.`,
      `${recCount} recommendations`
    );

    // =========================================================================
    // AGENT 7: REPORT GENERATION AGENT
    // =========================================================================
    const a7Start = Date.now();
    updateAgentExecution(missionId, 'agent-7', {
      status: 'Running',
      startedAt: new Date(a7Start).toISOString(),
      currentTask: 'Compiling mission report, geospatial exports, and limitations notice',
    });
    await sleep(280);

    const affectedBldgs = countBuildingsRequiringAssessment(newDetections);
    const report: MissionReport = {
      id: `report-${missionId}-${Date.now()}`,
      missionId,
      title: `${mission.name} — Assessment Report`,
      generatedAt: new Date().toISOString(),
      generatedBy: useGemini
        ? 'Report Generation Agent (Live Gemini)'
        : 'Report Generation Agent (SIMULATED)',
      executiveSummary:
        execSummaryText ||
        `Completed 7-agent assessment of ${mission.name}: ${newDetections.length} detections (${locatedCount} located, ${unlocatedCount} unlocated), ${affectedBldgs} buildings requiring assessment.`,
      totalDetections: newDetections.length,
      locatedDetections: locatedCount,
      unlocatedDetections: unlocatedCount,
      estimatedAffectedBuildings: affectedBldgs,
      affectedAreaSqKm: mission.affectedAreaSqKm,
      meanPositionalErrorMeters: accuracyEval.meanPositionalErrorMeters,
      accuracyTargetMet: accuracyEval.targetAchieved,
      uncertaintyAndLimitations:
        `${mission.isSimulated || mission.analysisMode === 'SIMULATED_DEMO' ? 'SIMULATED / DEMONSTRATION OUTPUT: ' : ''}` +
        'Automated object detections and damage classifications are decision-support estimates only. They do not verify occupant rescue need, structural load safety, or live shelter capacity without field confirmation.',
      isSimulated: mission.isSimulated || mission.analysisMode === 'SIMULATED_DEMO',
    };

    snap.reports = snap.reports.filter((r) => r.missionId !== missionId).concat([report]);
    mission.status = 'Completed';
    mission.updatedAt = new Date().toISOString();
    db.save();

    updateAgentExecution(missionId, 'agent-7', {
      status: 'Completed',
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - a7Start,
      currentTask: 'Mission report & exports ready',
      outputSummary: `Generated Mission Report (${report.id}) with PDF, CSV, and GeoJSON export support.`,
    });

    db.addAuditLog({
      actorEmail: options.actorEmail ?? 'orchestrator@disastera.org',
      actorRole: 'Commander',
      action: 'COMPLETE_MULTI_AGENT_PIPELINE',
      targetType: 'Mission',
      targetId: missionId,
      details: `7-agent pipeline completed in mode ${pipelineMode} (${newDetections.length} detections, ${locatedCount} located).`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected orchestrator failure';
    mission.status = 'Failed';
    mission.updatedAt = new Date().toISOString();
    const runningAgent = snap.agentExecutions.find(
      (e) => e.missionId === missionId && e.status === 'Running'
    );
    if (runningAgent) {
      runningAgent.status = 'Failed';
      runningAgent.errorMessage = message;
      runningAgent.completedAt = new Date().toISOString();
    }
    db.save();
    db.addAuditLog({
      actorEmail: options.actorEmail ?? 'orchestrator@disastera.org',
      actorRole: 'Commander',
      action: 'FAILED_MULTI_AGENT_PIPELINE',
      targetType: 'Mission',
      targetId: missionId,
      details: message,
    });
  } finally {
    activePipelines.delete(missionId);
  }
}
