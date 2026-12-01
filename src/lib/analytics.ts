import type {
  AgentExecutionRecord,
  DamageCategory,
  DetectionRecord,
  ObjectClass,
} from '../types/disastera';

export interface ClassDistributionItem {
  objectClass: ObjectClass;
  label: string;
  count: number;
}

export interface DamageDistributionItem {
  category: DamageCategory;
  count: number;
}

export interface ConfidenceBucketItem {
  bucket: string;
  count: number;
}

export interface AgentPerformanceItem {
  agentName: string;
  durationMs: number;
  status: string;
}

const CLASS_LABELS: Record<ObjectClass, string> = {
  person: 'People',
  vehicle: 'Vehicles',
  building: 'Buildings',
  road: 'Road Segments',
  flood_region: 'Flood Regions',
};

const DAMAGE_ORDER: DamageCategory[] = [
  'Severe damage',
  'Possible major damage',
  'Moderate damage',
  'Possible minor damage',
  'Minor damage',
  'No visible damage',
  'Unknown / requires inspection',
];

export function computeObjectDistribution(detections: DetectionRecord[]): ClassDistributionItem[] {
  const counts: Record<ObjectClass, number> = {
    person: 0,
    vehicle: 0,
    building: 0,
    road: 0,
    flood_region: 0,
  };

  for (const det of detections) {
    if (det.objectClass in counts) {
      counts[det.objectClass] += 1;
    }
  }

  return (Object.keys(counts) as ObjectClass[]).map((objectClass) => ({
    objectClass,
    label: CLASS_LABELS[objectClass],
    count: counts[objectClass],
  }));
}

export function computeDamageDistribution(detections: DetectionRecord[]): DamageDistributionItem[] {
  const map = new Map<DamageCategory, number>();
  for (const cat of DAMAGE_ORDER) {
    map.set(cat, 0);
  }
  for (const det of detections) {
    map.set(det.damageCategory, (map.get(det.damageCategory) ?? 0) + 1);
  }
  const hasEarthquakeLabels =
    (map.get('Moderate damage') ?? 0) > 0 || (map.get('Minor damage') ?? 0) > 0;
  const order = hasEarthquakeLabels
    ? DAMAGE_ORDER.filter(
        (c) => c !== 'Possible major damage' && c !== 'Possible minor damage'
      )
    : DAMAGE_ORDER.filter((c) => c !== 'Moderate damage' && c !== 'Minor damage');

  return order.map((category) => ({
    category,
    count: map.get(category) ?? 0,
  }));
}

export function computeConfidenceHistogram(detections: DetectionRecord[]): ConfidenceBucketItem[] {
  const buckets = [
    { label: '50-60%', min: 0.5, max: 0.6 },
    { label: '60-70%', min: 0.6, max: 0.7 },
    { label: '70-80%', min: 0.7, max: 0.8 },
    { label: '80-90%', min: 0.8, max: 0.9 },
    { label: '90-100%', min: 0.9, max: 1.01 },
  ];

  return buckets.map((b) => ({
    bucket: b.label,
    count: detections.filter((d) => d.confidence >= b.min && d.confidence < b.max).length,
  }));
}

export function computeAgentPerformance(executions: AgentExecutionRecord[]): AgentPerformanceItem[] {
  return [...executions]
    .sort((a, b) => a.order - b.order)
    .map((ex) => ({
      agentName: ex.agentName.replace(' Agent', ''),
      durationMs: ex.durationMs ?? 0,
      status: ex.status,
    }));
}

export function countBuildingsRequiringAssessment(detections: DetectionRecord[]): number {
  return detections.filter(
    (d) =>
      d.objectClass === 'building' &&
      (d.damageCategory === 'Severe damage' ||
        d.damageCategory === 'Possible major damage' ||
        d.damageCategory === 'Moderate damage' ||
        d.damageCategory === 'Unknown / requires inspection')
  ).length;
}
