import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  BoundingBoxNormalized,
  DamageCategory,
  ObjectClass,
  PriorityLevel,
} from '../src/types/disastera';

export interface GeminiDetectedObject {
  objectClass: ObjectClass;
  label: string;
  confidence: number;
  bbox: BoundingBoxNormalized;
  damageCategory: DamageCategory;
  damageConfidence: number;
  evidenceNote: string;
}

export interface GeminiVisionAnalysisResult {
  summary: string;
  affectedAreaEstimateRatio: number;
  detections: GeminiDetectedObject[];
}

export interface GeminiRecommendationItem {
  identifiedProblem: string;
  supportingEvidence: string;
  locationName: string;
  priority: PriorityLevel;
  suggestedResponse: string;
  requiredResources: string[];
  alternateRoute: string | null;
  confidenceLevel: number;
  uncertaintyNotes: string;
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 10 && key !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 30000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function callWithRetry<T>(fn: () => Promise<T>, label: string, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await withTimeout(fn(), 30000, label);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('429') ||
        msg.includes('timed out') ||
        msg.includes('ECONNRESET');
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      const backoffMs = 1200 * attempt;
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }
  throw lastError;
}

/**
 * Runs real multimodal vision object detection & damage estimation using gemini-4-hydrogen.
 */
export async function analyzeImageWithGemini(
  absoluteImagePath: string,
  mimeType: string,
  disasterCategory: string,
  sourceType: string
): Promise<GeminiVisionAnalysisResult> {
  const ai = getGeminiClient();
  const imageBytes = fs.readFileSync(absoluteImagePath);
  const base64Data = imageBytes.toString('base64');

  const hazardGuidance =
    disasterCategory === 'Cyclone'
      ? 'Focus on cyclone impacts: roof/structural wind damage, uprooted debris, flooded coastal roads, isolated buildings, and coastal exposure. '
      : disasterCategory === 'Earthquake'
        ? 'Focus on seismic structural impacts: building collapse/partial roof failure, cracked/blocked roadways, rubble obstructions, utility/infra damage, and open staging areas. '
        : '';

  const response = await callWithRetry(
    () =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType.startsWith('image/') ? mimeType : 'image/jpeg',
                data: base64Data,
              },
            },
            {
              text:
                `Analyze this ${sourceType} image for a ${disasterCategory} disaster assessment. ` +
                hazardGuidance +
                `Identify visible objects strictly from classes: person, vehicle, building, road, flood_region. ` +
                `Return normalized bounding boxes (x, y, w, h between 0 and 1 where x,y is top-left). ` +
                `For each object estimate visible damage strictly from: ${
                  disasterCategory === 'Earthquake'
                    ? '"No visible damage", "Minor damage", "Moderate damage", "Severe damage", "Unknown / requires inspection"'
                    : '"No visible damage", "Possible minor damage", "Possible major damage", "Severe damage", "Unknown / requires inspection"'
                }. ` +
                `Never claim confirmed structural safety or verified rescue status; keep evidence objective and cautious.`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a remote-sensing computer vision and disaster damage estimation specialist. Be precise, conservative, and transparent about visual uncertainty.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              affectedAreaEstimateRatio: { type: Type.NUMBER },
              detections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    objectClass: { type: Type.STRING },
                    label: { type: Type.STRING },
                    confidence: { type: Type.NUMBER },
                    bbox: {
                      type: Type.OBJECT,
                      properties: {
                        x: { type: Type.NUMBER },
                        y: { type: Type.NUMBER },
                        w: { type: Type.NUMBER },
                        h: { type: Type.NUMBER },
                      },
                    },
                    damageCategory: { type: Type.STRING },
                    damageConfidence: { type: Type.NUMBER },
                    evidenceNote: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      }),
    'Gemini Vision analysis'
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<GeminiVisionAnalysisResult>;
  const allowedClasses: ObjectClass[] = ['person', 'vehicle', 'building', 'road', 'flood_region'];
  const allowedDamage: DamageCategory[] = [
    'No visible damage',
    'Minor damage',
    'Moderate damage',
    'Possible minor damage',
    'Possible major damage',
    'Severe damage',
    'Unknown / requires inspection',
  ];

  const normalizedDetections: GeminiDetectedObject[] = (parsed.detections ?? [])
    .slice(0, 18)
    .map((d) => ({
      objectClass: allowedClasses.includes(d.objectClass as ObjectClass)
        ? (d.objectClass as ObjectClass)
        : 'building',
      label: String(d.label || 'Detected feature').slice(0, 80),
      confidence: Math.max(0.35, Math.min(0.99, Number(d.confidence) || 0.75)),
      bbox: {
        x: Math.max(0, Math.min(0.95, Number(d.bbox?.x) || 0.1)),
        y: Math.max(0, Math.min(0.95, Number(d.bbox?.y) || 0.1)),
        w: Math.max(0.03, Math.min(0.95, Number(d.bbox?.w) || 0.15)),
        h: Math.max(0.03, Math.min(0.95, Number(d.bbox?.h) || 0.15)),
      },
      damageCategory: allowedDamage.includes(d.damageCategory as DamageCategory)
        ? (d.damageCategory as DamageCategory)
        : 'Unknown / requires inspection',
      damageConfidence: Math.max(0.3, Math.min(0.99, Number(d.damageConfidence) || 0.7)),
      evidenceNote: String(d.evidenceNote || 'Visual pattern detected via Gemini Vision').slice(0, 220),
    }));

  return {
    summary: parsed.summary || 'Multimodal vision analysis completed.',
    affectedAreaEstimateRatio: Math.max(0, Math.min(1, Number(parsed.affectedAreaEstimateRatio) || 0.25)),
    detections: normalizedDetections,
  };
}

/**
 * Resolves a static asset path (like /src/assets/images/...) or uploaded file path safely.
 */
export function resolveSafeAssetOrUploadPath(fileUrl: string, uploadsDir: string): string | null {
  if (fileUrl.startsWith('/src/assets/')) {
    const base = path.resolve(process.cwd(), 'src', 'assets');
    const resolved = path.resolve(process.cwd(), fileUrl.slice(1));
    if (resolved.startsWith(base + path.sep) && fs.existsSync(resolved)) {
      return resolved;
    }
  }
  if (fileUrl.startsWith('/api/files/')) {
    const filename = path.basename(fileUrl);
    const resolved = path.resolve(uploadsDir, filename);
    if (resolved.startsWith(uploadsDir + path.sep) && fs.existsSync(resolved)) {
      return resolved;
    }
  }
  return null;
}

/**
 * Generates explainable emergency recommendations using Gemini reasoning over multi-agent evidence.
 */
export async function synthesizeEmergencyPlanWithGemini(context: {
  missionName: string;
  category: string;
  locationName: string;
  detectionsSummary: string;
  infrastructureSummary: string;
}): Promise<{ executiveSummary: string; recommendations: GeminiRecommendationItem[] }> {
  const ai = getGeminiClient();

  const hazardPlanFocus =
    context.category === 'Cyclone'
      ? 'Prioritize coastal shelter readiness, hospital backup power/triage, evacuation corridor clearance, and storm-surge/wind exposure checks. Never claim independent landfall path prediction. '
      : context.category === 'Earthquake'
        ? 'Prioritize structural triage verification, search-and-rescue staging near collapsed zones, road debris clearance, hospital surge routing, and aftershock safety precautions. Never dispatch rescue autonomously into unverified structures. '
        : '';

  const response = await callWithRetry(
    () =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents:
          `Mission: ${context.missionName}\nCategory: ${context.category}\nLocation: ${context.locationName}\n` +
          `Detections & Damage Summary:\n${context.detectionsSummary}\n\n` +
          `Nearby Infrastructure & Road Accessibility:\n${context.infrastructureSummary}\n\n` +
          hazardPlanFocus +
          `Generate 2 to 4 prioritized, explainable emergency assessment recommendations requiring human commander verification. ` +
          `Never claim guaranteed rescue need or automatic dispatch.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are the Emergency Response Coordination Agent in AIDRIX (AI-DRIVEN DISASTER INTELLIGENCE). Produce structured, evidence-grounded recommendations with explicit uncertainty notes.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: { type: Type.STRING },
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    identifiedProblem: { type: Type.STRING },
                    supportingEvidence: { type: Type.STRING },
                    locationName: { type: Type.STRING },
                    priority: { type: Type.STRING },
                    suggestedResponse: { type: Type.STRING },
                    requiredResources: { type: Type.ARRAY, items: { type: Type.STRING } },
                    alternateRoute: { type: Type.STRING },
                    confidenceLevel: { type: Type.NUMBER },
                    uncertaintyNotes: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      }),
    'Gemini emergency plan synthesis'
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    executiveSummary?: string;
    recommendations?: GeminiRecommendationItem[];
  };
  const allowedPrio: PriorityLevel[] = ['Critical', 'High', 'Medium', 'Low'];

  return {
    executiveSummary:
      parsed.executiveSummary || 'Multi-agent synthesis completed pending human commander review.',
    recommendations: (parsed.recommendations ?? []).slice(0, 4).map((r) => ({
      identifiedProblem: String(r.identifiedProblem || 'Requires field assessment'),
      supportingEvidence: String(r.supportingEvidence || 'Multi-agent imagery and GIS correlation'),
      locationName: String(r.locationName || context.locationName),
      priority: allowedPrio.includes(r.priority as PriorityLevel) ? r.priority : 'High',
      suggestedResponse: String(r.suggestedResponse || 'Dispatch field verification team'),
      requiredResources: Array.isArray(r.requiredResources)
        ? r.requiredResources.slice(0, 5).map(String)
        : ['Field Assessment Unit'],
      alternateRoute: r.alternateRoute ? String(r.alternateRoute) : null,
      confidenceLevel: Math.max(0.4, Math.min(0.95, Number(r.confidenceLevel) || 0.78)),
      uncertaintyNotes: String(
        r.uncertaintyNotes || 'Automated analysis requires field verification under human supervision.'
      ),
    })),
  };
}
