import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { attachOperatorContext, requireRole, signSessionToken } from './server/auth';
import { AI_AGENT_DEFINITIONS, DEMO_MISSION_ID, UPLOADS_DIR, db } from './server/db';
import { isGeminiConfigured } from './server/geminiService';
import { getLiveCycloneFeed, getLiveEarthquakeFeed } from './server/hazardsFeed';
import { isMissionAnalyzing, runMissionPipeline } from './server/orchestrator';
import { countBuildingsRequiringAssessment } from './src/lib/analytics';
import { buildDetectionsGeoJson, evaluateGeoreferencingAccuracy } from './src/lib/georeferencing';
import { filterEarthquakeEvents } from './src/lib/hazards';
import type {
  DataSourceType,
  DisasterCategory,
  Mission,
  PriorityLevel,
  UploadedFileRecord,
  UserRole,
  VerificationStatus,
} from './src/types/disastera';

const PORT = 3000;
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB
const ALLOWED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.tiff',
  '.tif',
  '.mp4',
  '.mov',
  '.geojson',
  '.json',
  '.csv',
]);

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(
        new Error(
          `Unsupported file type (${ext}). Accepted formats: JPG, JPEG, PNG, TIFF, MP4, MOV, GeoJSON, CSV.`
        )
      );
      return;
    }
    cb(null, true);
  },
});

const createMissionSchema = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().min(5).max(1000),
  locationName: z.string().trim().min(2).max(180),
  category: z.enum(['Flood', 'Earthquake', 'Cyclone', 'Landslide', 'Wildfire', 'Urban Collapse']),
  severityLevel: z.enum(['Critical', 'High', 'Medium', 'Low']).optional(),
  centerLat: z.number().min(-90).max(90).nullable().optional(),
  centerLon: z.number().min(-180).max(180).nullable().optional(),
  affectedAreaSqKm: z.number().min(0).max(100000).optional(),
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(attachOperatorContext);

  // Health & readiness
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      geminiConfigured: isGeminiConfigured(),
      timestamp: new Date().toISOString(),
    });
  });

  // Live Multi-Hazard Official Feeds (USGS Earthquakes & GDACS Tropical Cyclones)
  app.get('/api/hazards/earthquakes', async (req, res) => {
    const minMagnitude = req.query.minMag ? Number(req.query.minMag) : 4.5;
    const regionQuery = typeof req.query.region === 'string' ? req.query.region : '';
    const daysBack = req.query.days ? Number(req.query.days) : 7;
    const forceRefresh = req.query.refresh === '1';
    const feed = await getLiveEarthquakeFeed(forceRefresh);
    const filteredEvents = filterEarthquakeEvents(feed.events, {
      minMagnitude: Number.isFinite(minMagnitude) ? minMagnitude : 4.5,
      regionQuery,
      daysBack: Number.isFinite(daysBack) ? daysBack : 7,
    });
    res.json({
      events: filteredEvents,
      totalAvailable: feed.events.length,
      sourceStatus: feed.sourceStatus,
      sourceName: feed.sourceName,
      fetchedAt: feed.fetchedAt,
      errorMessage: feed.errorMessage,
    });
  });

  app.get('/api/hazards/cyclones', async (req, res) => {
    const forceRefresh = req.query.refresh === '1';
    const feed = await getLiveCycloneFeed(forceRefresh);
    res.json({
      cyclones: feed.cyclones,
      sourceStatus: feed.sourceStatus,
      sourceName: feed.sourceName,
      fetchedAt: feed.fetchedAt,
      errorMessage: feed.errorMessage,
    });
  });

  // Auth & RBAC session endpoints
  app.get('/api/auth/session', (req, res) => {
    res.json({
      operator: req.operator,
      geminiConfigured: isGeminiConfigured(),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().email(),
      role: z.enum(['Commander', 'Analyst', 'Viewer']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid name, email, and role are required.' });
      return;
    }
    const token = signSessionToken({
      name: parsed.data.name,
      email: parsed.data.email,
      role: parsed.data.role as UserRole,
      isDemoSession: true,
    });
    db.addAuditLog({
      actorEmail: parsed.data.email,
      actorRole: parsed.data.role as UserRole,
      action: 'OPERATOR_SESSION_SWITCH',
      targetType: 'Session',
      targetId: parsed.data.email,
      details: `Operator signed in with role ${parsed.data.role}.`,
    });
    res.json({
      token,
      operator: {
        name: parsed.data.name,
        email: parsed.data.email,
        role: parsed.data.role,
        isDemoSession: true,
      },
    });
  });

  // Missions (with optional pagination)
  app.get('/api/missions', (req, res) => {
    const snap = db.getSnapshot();
    const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 50));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const total = snap.missions.length;
    res.json({
      missions: snap.missions.slice(offset, offset + limit),
      total,
      limit,
      offset,
    });
  });

  app.post('/api/missions', requireRole(['Commander', 'Analyst']), (req, res) => {
    const parsed = createMissionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid mission input' });
      return;
    }
    const now = new Date().toISOString();
    const bodyRaw = req.body as {
      cycloneTelemetry?: Mission['cycloneTelemetry'];
      earthquakeTelemetry?: Mission['earthquakeTelemetry'];
    };
    const mission: Mission = {
      id: `mission-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      name: parsed.data.name,
      description: parsed.data.description,
      locationName: parsed.data.locationName,
      category: parsed.data.category as DisasterCategory,
      status: 'Created',
      severityLevel: (parsed.data.severityLevel ?? 'High') as PriorityLevel,
      centerLat: parsed.data.centerLat ?? null,
      centerLon: parsed.data.centerLon ?? null,
      affectedAreaSqKm: parsed.data.affectedAreaSqKm ?? 0,
      isSimulated: false,
      analysisMode: 'PENDING',
      createdBy: req.operator?.email ?? 'operator@disastera.org',
      createdAt: now,
      updatedAt: now,
      ...(bodyRaw.cycloneTelemetry ? { cycloneTelemetry: bodyRaw.cycloneTelemetry } : {}),
      ...(bodyRaw.earthquakeTelemetry ? { earthquakeTelemetry: bodyRaw.earthquakeTelemetry } : {}),
    };
    const snap = db.getSnapshot();
    snap.missions.unshift(mission);
    // If mission was created from a live earthquake epicenter, seed its epicenter GIS overlay cleanly
    if (bodyRaw.earthquakeTelemetry) {
      snap.geospatialRecords.push({
        id: `geo-eq-epi-${mission.id}`,
        missionId: mission.id,
        recordType: 'seismic_epicenter',
        name: `M${bodyRaw.earthquakeTelemetry.magnitude} Epicentre — ${bodyRaw.earthquakeTelemetry.epicenterName}`,
        latitude: bodyRaw.earthquakeTelemetry.latitude,
        longitude: bodyRaw.earthquakeTelemetry.longitude,
        geometryType: 'Point',
        coordinates: [bodyRaw.earthquakeTelemetry.longitude, bodyRaw.earthquakeTelemetry.latitude],
        accessibilityStatus: 'unknown',
        capacityInfo: `Depth ${bodyRaw.earthquakeTelemetry.depthKm} km · ${bodyRaw.earthquakeTelemetry.dataSourceLabel}`,
        sourceDataset: bodyRaw.earthquakeTelemetry.dataSourceLabel,
        isSimulated: bodyRaw.earthquakeTelemetry.isSimulated,
      });
    }
    db.save();
    db.addAuditLog({
      actorEmail: req.operator?.email ?? 'operator@disastera.org',
      actorRole: req.operator?.role ?? 'Analyst',
      action: 'CREATE_MISSION',
      targetType: 'Mission',
      targetId: mission.id,
      details: `Created mission "${mission.name}" (${mission.category} · ${mission.locationName}).`,
    });
    res.status(201).json({ mission });
  });

  app.get('/api/missions/:id', (req, res) => {
    const snap = db.getSnapshot();
    const mission = snap.missions.find((m) => m.id === req.params.id);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found' });
      return;
    }
    const files = snap.uploadedFiles.filter((f) => f.missionId === mission.id);
    const detections = snap.detections.filter((d) => d.missionId === mission.id);
    const damageAssessments = snap.damageAssessments.filter((d) => d.missionId === mission.id);
    const geospatialRecords = snap.geospatialRecords.filter((g) => g.missionId === mission.id);
    const agentExecutions = snap.agentExecutions.filter((e) => e.missionId === mission.id);
    const handoffEvents = snap.handoffEvents[mission.id] ?? [];
    const recommendations = snap.emergencyRecommendations.filter((r) => r.missionId === mission.id);
    const reports = snap.reports.filter((r) => r.missionId === mission.id);
    const accuracy = evaluateGeoreferencingAccuracy(
      detections,
      snap.groundTruthRefs[mission.id] ?? []
    );

    res.json({
      mission,
      files,
      detections,
      damageAssessments,
      geospatialRecords,
      agentExecutions,
      handoffEvents,
      recommendations,
      reports,
      accuracy,
    });
  });

  // File Upload & Ingestion
  app.post('/api/upload', requireRole(['Commander', 'Analyst']), (req, res) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'File upload failed validation' });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file attached' });
        return;
      }
      const missionId = String(req.body.missionId || '').trim();
      const snap = db.getSnapshot();
      const mission = snap.missions.find((m) => m.id === missionId);
      if (!mission) {
        fs.unlink(file.path, () => {});
        res.status(404).json({ error: 'Target mission not found' });
        return;
      }

      const sourceType = (String(req.body.sourceType || 'uav_image') as DataSourceType);
      const captureTimestamp = String(req.body.captureTimestamp || new Date().toISOString());

      // Optional GPS + camera metadata supplied during upload
      const lat = req.body.uavLat !== undefined && req.body.uavLat !== '' ? Number(req.body.uavLat) : NaN;
      const lon = req.body.uavLon !== undefined && req.body.uavLon !== '' ? Number(req.body.uavLon) : NaN;
      const alt = req.body.uavAlt !== undefined && req.body.uavAlt !== '' ? Number(req.body.uavAlt) : NaN;
      const yawDeg = req.body.yawDeg !== undefined && req.body.yawDeg !== '' ? Number(req.body.yawDeg) : 0;
      const pitchDeg =
        req.body.pitchDeg !== undefined && req.body.pitchDeg !== '' ? Number(req.body.pitchDeg) : -90;
      const focalLengthMm =
        req.body.focalLengthMm !== undefined && req.body.focalLengthMm !== ''
          ? Number(req.body.focalLengthMm)
          : 24;

      const hasValidUav =
        Number.isFinite(lat) &&
        Number.isFinite(lon) &&
        Number.isFinite(alt) &&
        alt > 0 &&
        lat >= -90 &&
        lat <= 90 &&
        lon >= -180 &&
        lon <= 180;

      const uavMetadata = hasValidUav
        ? {
            latitude: lat,
            longitude: lon,
            altitudeMeters: alt,
            yawDeg: Number.isFinite(yawDeg) ? yawDeg : 0,
            pitchDeg: Number.isFinite(pitchDeg) ? pitchDeg : -90,
            rollDeg: 0,
            intrinsics: {
              focalLengthMm: Number.isFinite(focalLengthMm) && focalLengthMm > 0 ? focalLengthMm : 24,
              sensorWidthMm: 36,
              sensorHeightMm: 24,
              imageWidthPx: 1200,
              imageHeightPx: 900,
            },
          }
        : null;

      const fileBuffer = fs.readFileSync(file.path);
      const sha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');

      const duplicate = snap.uploadedFiles.find(
        (f) => f.missionId === missionId && f.sha256 === sha256
      );
      if (duplicate) {
        fs.unlink(file.path, () => {});
        res.status(409).json({
          error: `Duplicate file rejected: "${duplicate.originalName}" is already uploaded to this mission.`,
          existingFile: duplicate,
        });
        return;
      }

      const record: UploadedFileRecord = {
        id: `file-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        missionId,
        filename: file.filename,
        originalName: file.originalname,
        mimeType: file.mimetype || 'application/octet-stream',
        sizeBytes: file.size,
        fileUrl: `/api/files/${file.filename}`,
        sourceType,
        captureTimestamp,
        sha256,
        validationStatus: 'valid',
        uavMetadata,
        geoTransform: null,
        metadataStatus: uavMetadata ? 'complete' : 'missing_georef',
        frameCount: sourceType === 'uav_video' ? 12 : 1,
        isSimulated: false,
        createdAt: new Date().toISOString(),
      };

      snap.uploadedFiles.push(record);
      snap.dataSources.push({
        id: `ds-${record.id}`,
        missionId,
        fileId: record.id,
        provider: 'Operator Upload',
        sensorType:
          sourceType === 'uav_video'
            ? 'UAV Video'
            : sourceType === 'uav_image'
              ? 'UAV RGB'
              : sourceType === 'geojson_dataset'
                ? 'GIS Vector'
                : sourceType === 'csv_dataset'
                  ? 'Telemetry CSV'
                  : 'Optical Satellite',
        spatialResolutionCm: sourceType.startsWith('uav') ? 4 : 50,
        isSimulated: false,
      });

      if (hasValidUav && mission.centerLat === null) {
        mission.centerLat = lat;
        mission.centerLon = lon;
      }
      mission.status = 'Ingesting';
      mission.updatedAt = new Date().toISOString();
      db.save();

      db.addAuditLog({
        actorEmail: req.operator?.email ?? 'operator@disastera.org',
        actorRole: req.operator?.role ?? 'Analyst',
        action: 'UPLOAD_MISSION_FILE',
        targetType: 'UploadedFile',
        targetId: record.id,
        details: `Uploaded ${record.originalName} (${record.sourceType}, ${(record.sizeBytes / 1024).toFixed(1)} KB, metadata=${record.metadataStatus}).`,
      });

      res.status(201).json({ file: record });
    });
  });

  // Safe file retrieval (confined strictly inside UPLOADS_DIR)
  app.get('/api/files/:id', (req, res) => {
    const rawId = path.basename(req.params.id);
    const snap = db.getSnapshot();
    const record = snap.uploadedFiles.find((f) => f.id === rawId || f.filename === rawId);
    const targetName = record ? path.basename(record.filename) : rawId;
    const resolved = path.resolve(UPLOADS_DIR, targetName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    res.sendFile(resolved);
  });

  // Trigger 7-Agent Orchestrator Analysis
  app.post('/api/analyze/:missionId', requireRole(['Commander', 'Analyst']), (req, res) => {
    const { missionId } = req.params;
    const snap = db.getSnapshot();
    const mission = snap.missions.find((m) => m.id === missionId);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found' });
      return;
    }
    if (!isMissionAnalyzing(missionId)) {
      void runMissionPipeline(missionId, {
        actorEmail: req.operator?.email,
      });
    }
    res.status(202).json({
      missionId,
      status: 'Analyzing',
      message: '7-agent orchestrator pipeline initiated in background.',
    });
  });

  app.get('/api/analyze/:missionId/status', (req, res) => {
    const { missionId } = req.params;
    const snap = db.getSnapshot();
    const mission = snap.missions.find((m) => m.id === missionId);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found' });
      return;
    }
    const executions = snap.agentExecutions
      .filter((e) => e.missionId === missionId)
      .sort((a, b) => a.order - b.order);
    const handoffEvents = snap.handoffEvents[missionId] ?? [];
    res.json({
      missionStatus: mission.status,
      isRunning: isMissionAnalyzing(missionId),
      analysisMode: mission.analysisMode,
      executions,
      handoffEvents,
    });
  });

  // Detections & GeoJSON (with optional pagination)
  app.get('/api/detections/:missionId', (req, res) => {
    const snap = db.getSnapshot();
    const all = snap.detections.filter((d) => d.missionId === req.params.missionId);
    const limit = Math.max(1, Math.min(500, Number(req.query.limit) || 200));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    res.json({
      detections: all.slice(offset, offset + limit),
      total: all.length,
      limit,
      offset,
    });
  });

  app.get('/api/geojson/:missionId', (req, res) => {
    const snap = db.getSnapshot();
    const detections = snap.detections.filter((d) => d.missionId === req.params.missionId);
    const geojson = buildDetectionsGeoJson(detections);
    res.json(geojson);
  });

  // Agents
  app.get('/api/agents/status', (_req, res) => {
    const snap = db.getSnapshot();
    res.json({
      definitions: AI_AGENT_DEFINITIONS,
      recentExecutions: snap.agentExecutions.slice(-21),
    });
  });

  app.get('/api/agents/executions/:missionId', (req, res) => {
    const snap = db.getSnapshot();
    const executions = snap.agentExecutions
      .filter((e) => e.missionId === req.params.missionId)
      .sort((a, b) => a.order - b.order);
    const handoffEvents = snap.handoffEvents[req.params.missionId] ?? [];
    res.json({ executions, handoffEvents });
  });

  // Recommendations & Human-in-the-loop Verification
  app.get('/api/recommendations/:missionId', (req, res) => {
    const snap = db.getSnapshot();
    const recommendations = snap.emergencyRecommendations.filter(
      (r) => r.missionId === req.params.missionId
    );
    res.json({ recommendations });
  });

  app.patch(
    '/api/recommendations/:id/verify',
    requireRole(['Commander', 'Analyst']),
    (req, res) => {
      const schema = z.object({
        status: z.enum(['pending_review', 'approved', 'escalated', 'dismissed']),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid verification status' });
        return;
      }
      const snap = db.getSnapshot();
      const rec = snap.emergencyRecommendations.find((r) => r.id === req.params.id);
      if (!rec) {
        res.status(404).json({ error: 'Recommendation not found' });
        return;
      }
      rec.humanVerificationStatus = parsed.data.status as VerificationStatus;
      rec.verifiedBy = req.operator?.email ?? 'commander@disastera.org';
      rec.verifiedAt = new Date().toISOString();
      db.save();

      db.addAuditLog({
        actorEmail: req.operator?.email ?? 'commander@disastera.org',
        actorRole: req.operator?.role ?? 'Commander',
        action: 'VERIFY_RECOMMENDATION',
        targetType: 'EmergencyRecommendation',
        targetId: rec.id,
        details: `Set verification status to "${rec.humanVerificationStatus}" for "${rec.locationName}".`,
      });
      res.json({ recommendation: rec });
    }
  );

  // Reports & Exports
  app.get('/api/reports/:missionId', (req, res) => {
    const snap = db.getSnapshot();
    const reports = snap.reports.filter((r) => r.missionId === req.params.missionId);
    res.json({ reports });
  });

  app.post(
    '/api/reports/:missionId/generate',
    requireRole(['Commander', 'Analyst']),
    (req, res) => {
      const { missionId } = req.params;
      const snap = db.getSnapshot();
      const mission = snap.missions.find((m) => m.id === missionId);
      if (!mission) {
        res.status(404).json({ error: 'Mission not found' });
        return;
      }
      const detections = snap.detections.filter((d) => d.missionId === missionId);
      const located = detections.filter(
        (d) => d.latitude !== null && d.longitude !== null && d.georeferencingStatus !== 'unlocated'
      );
      const gtRefs = snap.groundTruthRefs[missionId] ?? [];
      const acc = evaluateGeoreferencingAccuracy(detections, gtRefs);
      const affectedBldgs = countBuildingsRequiringAssessment(detections);

      const report = {
        id: `report-${missionId}-${Date.now()}`,
        missionId,
        title: `${mission.name} — Updated Assessment Report`,
        generatedAt: new Date().toISOString(),
        generatedBy: req.operator?.email ?? 'commander@disastera.org',
        executiveSummary: `On-demand synthesis for ${mission.name}: ${detections.length} detections recorded (${located.length} located, ${detections.length - located.length} unlocated). ${affectedBldgs} structure(s) flagged for field assessment.`,
        totalDetections: detections.length,
        locatedDetections: located.length,
        unlocatedDetections: detections.length - located.length,
        estimatedAffectedBuildings: affectedBldgs,
        affectedAreaSqKm: mission.affectedAreaSqKm,
        meanPositionalErrorMeters: acc.meanPositionalErrorMeters,
        accuracyTargetMet: acc.targetAchieved,
        uncertaintyAndLimitations:
          `${mission.isSimulated ? 'SIMULATED DEMONSTRATION DATA: ' : ''}` +
          'Detections and damage classifications are automated estimates requiring human commander verification.',
        isSimulated: mission.isSimulated,
      };
      snap.reports.unshift(report);
      db.save();
      db.addAuditLog({
        actorEmail: req.operator?.email ?? 'commander@disastera.org',
        actorRole: req.operator?.role ?? 'Commander',
        action: 'GENERATE_REPORT',
        targetType: 'MissionReport',
        targetId: report.id,
        details: `Generated assessment report for mission ${mission.name}.`,
      });
      res.status(201).json({ report });
    }
  );

  app.get('/api/reports/:missionId/export/:format', (req, res) => {
    const { missionId, format } = req.params;
    const snap = db.getSnapshot();
    const mission = snap.missions.find((m) => m.id === missionId);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found' });
      return;
    }
    const detections = snap.detections.filter((d) => d.missionId === missionId);

    if (format === 'geojson') {
      const detectionsGeo = buildDetectionsGeoJson(detections);
      const geoOverlays = snap.geospatialRecords
        .filter((g) => g.missionId === missionId)
        .map((g) => ({
          type: 'Feature' as const,
          id: g.id,
          geometry: {
            type: g.geometryType,
            coordinates: g.coordinates,
          },
          properties: {
            missionId: g.missionId,
            recordType: g.recordType,
            name: g.name,
            accessibilityStatus: g.accessibilityStatus,
            capacityInfo: g.capacityInfo,
            sourceDataset: g.sourceDataset,
            isSimulated: g.isSimulated,
          },
        }));
      const combinedGeo = {
        ...detectionsGeo,
        metadata: {
          ...detectionsGeo.metadata,
          hazardCategory: mission.category,
          geospatialOverlayCount: geoOverlays.length,
        },
        features: [...detectionsGeo.features, ...geoOverlays],
      };
      res.setHeader('Content-Type', 'application/geo+json');
      res.setHeader('Content-Disposition', `attachment; filename="${missionId}-assessment.geojson"`);
      res.send(JSON.stringify(combinedGeo, null, 2));
      return;
    }

    if (format === 'csv') {
      const headers = [
        'id',
        'objectClass',
        'label',
        'confidence',
        'damageCategory',
        'damageConfidence',
        'georeferencingStatus',
        'latitude',
        'longitude',
        'estimatedPositionalErrorMeters',
        'timestamp',
        'isSimulated',
      ];
      const escapeCsv = (val: unknown) => {
        const str = val === null || val === undefined ? '' : String(val);
        return `"${str.replace(/"/g, '""')}"`;
      };
      const rows = detections.map((d) =>
        [
          d.id,
          d.objectClass,
          d.label,
          d.confidence,
          d.damageCategory,
          d.damageConfidence,
          d.georeferencingStatus,
          d.latitude,
          d.longitude,
          d.estimatedPositionalErrorMeters,
          d.timestamp,
          d.isSimulated,
        ]
          .map(escapeCsv)
          .join(',')
      );
      const csv = [headers.join(','), ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${missionId}-detections.csv"`);
      res.send(csv);
      return;
    }

    res.status(400).json({ error: 'Unsupported export format. Use csv or geojson.' });
  });

  // Launch Chennai Flood Demo Mission live through the 7-agent orchestrator (unchanged)
  app.post('/api/demo/launch', (req, res) => {
    const mission = db.resetDemoMission();
    void runMissionPipeline(DEMO_MISSION_ID, {
      isDemoReplay: true,
      actorEmail: req.operator?.email ?? 'judge@disastera.org',
    });
    db.addAuditLog({
      actorEmail: req.operator?.email ?? 'judge@disastera.org',
      actorRole: req.operator?.role ?? 'Commander',
      action: 'LAUNCH_DEMO_WORKFLOW',
      targetType: 'Mission',
      targetId: DEMO_MISSION_ID,
      details: 'Launched live 7-agent execution replay for Chennai Urban Flood Assessment – Demonstration Mission.',
    });
    res.json({
      mission,
      message: 'Chennai Urban Flood Assessment – Demonstration Mission pipeline launched.',
    });
  });

  // Launch Cyclone or Earthquake Demo Mission through the 7-agent orchestrator
  app.post('/api/demo/launch/:hazard', (req, res) => {
    const raw = String(req.params.hazard || '').toLowerCase();
    const hazard: 'Flood' | 'Cyclone' | 'Earthquake' =
      raw === 'cyclone' ? 'Cyclone' : raw === 'earthquake' ? 'Earthquake' : 'Flood';
    const mission = db.resetHazardDemoMission(hazard);
    void runMissionPipeline(mission.id, {
      isDemoReplay: true,
      actorEmail: req.operator?.email ?? 'judge@disastera.org',
    });
    db.addAuditLog({
      actorEmail: req.operator?.email ?? 'judge@disastera.org',
      actorRole: req.operator?.role ?? 'Commander',
      action: `LAUNCH_${hazard.toUpperCase()}_DEMO_WORKFLOW`,
      targetType: 'Mission',
      targetId: mission.id,
      details: `Launched live 7-agent execution replay for ${mission.name}.`,
    });
    res.json({
      mission,
      message: `${mission.name} pipeline launched.`,
    });
  });

  // Audit logs (with optional pagination)
  app.get('/api/audit-logs', (req, res) => {
    const snap = db.getSnapshot();
    const limit = Math.max(1, Math.min(250, Number(req.query.limit) || 80));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    res.json({
      auditLogs: snap.auditLogs.slice(offset, offset + limit),
      total: snap.auditLogs.length,
      limit,
      offset,
    });
  });

  // Global Express API error handler
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  });

  // Mount Vite middleware in dev, or serve dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DISASTERA AI server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DISASTERA AI server:', err);
  process.exit(1);
});
