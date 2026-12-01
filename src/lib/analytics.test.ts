import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAgentPerformance,
  computeConfidenceHistogram,
  computeDamageDistribution,
  computeObjectDistribution,
  countBuildingsRequiringAssessment,
} from './analytics';
import type { AgentExecutionRecord, DetectionRecord } from '../types/disastera';

const MOCK_DETECTIONS: DetectionRecord[] = [
  {
    id: 'd1',
    missionId: 'm1',
    fileId: 'f1',
    objectClass: 'building',
    label: 'Block A',
    confidence: 0.94,
    bbox: { x: 0.1, y: 0.1, w: 0.2, h: 0.2 },
    frameIndex: 0,
    timestamp: '2026-11-30T10:00:00Z',
    latitude: 13.04,
    longitude: 80.23,
    altitudeMeters: 0,
    georeferencingStatus: 'located',
    georeferencingConfidence: 0.9,
    estimatedPositionalErrorMeters: 3.1,
    damageCategory: 'Severe damage',
    damageConfidence: 0.88,
    evidenceNote: 'Submerged ground floor',
    isSimulated: true,
  },
  {
    id: 'd2',
    missionId: 'm1',
    fileId: 'f1',
    objectClass: 'person',
    label: 'Rooftop group',
    confidence: 0.82,
    bbox: { x: 0.4, y: 0.2, w: 0.1, h: 0.1 },
    frameIndex: 0,
    timestamp: '2026-11-30T10:00:00Z',
    latitude: 13.041,
    longitude: 80.231,
    altitudeMeters: 0,
    georeferencingStatus: 'located',
    georeferencingConfidence: 0.85,
    estimatedPositionalErrorMeters: 4.5,
    damageCategory: 'Unknown / requires inspection',
    damageConfidence: 0.6,
    evidenceNote: 'People observed on roof terrace',
    isSimulated: true,
  },
  {
    id: 'd3',
    missionId: 'm1',
    fileId: 'f1',
    objectClass: 'building',
    label: 'Depot B',
    confidence: 0.76,
    bbox: { x: 0.5, y: 0.5, w: 0.2, h: 0.2 },
    frameIndex: 0,
    timestamp: '2026-11-30T10:00:00Z',
    latitude: 13.042,
    longitude: 80.232,
    altitudeMeters: 0,
    georeferencingStatus: 'located',
    georeferencingConfidence: 0.88,
    estimatedPositionalErrorMeters: 3.9,
    damageCategory: 'No visible damage',
    damageConfidence: 0.91,
    evidenceNote: 'Above flood line',
    isSimulated: true,
  },
];

test('analytics computes object, damage, and confidence distributions accurately', () => {
  const objDist = computeObjectDistribution(MOCK_DETECTIONS);
  assert.equal(objDist.find((i) => i.objectClass === 'building')?.count, 2);
  assert.equal(objDist.find((i) => i.objectClass === 'person')?.count, 1);

  const dmgDist = computeDamageDistribution(MOCK_DETECTIONS);
  assert.equal(dmgDist.find((i) => i.category === 'Severe damage')?.count, 1);
  assert.equal(dmgDist.find((i) => i.category === 'No visible damage')?.count, 1);

  const hist = computeConfidenceHistogram(MOCK_DETECTIONS);
  assert.equal(hist.find((b) => b.bucket === '90-100%')?.count, 1);
  assert.equal(hist.find((b) => b.bucket === '80-90%')?.count, 1);
  assert.equal(hist.find((b) => b.bucket === '70-80%')?.count, 1);

  assert.equal(countBuildingsRequiringAssessment(MOCK_DETECTIONS), 1);
});

test('computeAgentPerformance sorts executions by order', () => {
  const execs: AgentExecutionRecord[] = [
    {
      id: 'e2',
      missionId: 'm1',
      agentId: 'a2',
      agentName: 'Computer Vision Agent',
      order: 2,
      currentTask: 'Detect',
      status: 'Completed',
      startedAt: null,
      completedAt: null,
      durationMs: 420,
      outputSummary: 'Done',
      errorMessage: null,
      handoffTo: 'Damage Assessment Agent',
      mode: 'SIMULATED_DEMO',
    },
    {
      id: 'e1',
      missionId: 'm1',
      agentId: 'a1',
      agentName: 'Data Collection Agent',
      order: 1,
      currentTask: 'Ingest',
      status: 'Completed',
      startedAt: null,
      completedAt: null,
      durationMs: 120,
      outputSummary: 'Done',
      errorMessage: null,
      handoffTo: 'Computer Vision Agent',
      mode: 'SIMULATED_DEMO',
    },
  ];
  const perf = computeAgentPerformance(execs);
  assert.equal(perf[0].agentName, 'Data Collection');
  assert.equal(perf[1].agentName, 'Computer Vision');
});
