export type VisionSeverity =
  | "none"
  | "minor"
  | "moderate"
  | "severe"
  | "catastrophic";

export interface VisionDetail {
  label: string;
  score: number;
}

export interface VisionReport {
  severity: VisionSeverity;
  confidence: number;
  disaster_type: string;
  description: string;
  details: VisionDetail[];
  recommendations: string[];
}

const SEVERITIES: VisionSeverity[] = [
  "none",
  "minor",
  "moderate",
  "severe",
  "catastrophic",
];

export const VISION_ANALYSIS_PROMPT = `You are SUDARSHAN, a disaster damage assessment AI for India. Analyze the image carefully and respond with ONLY a valid JSON object. Do not use markdown, code fences, or any explanation.

{
  "severity": "none" | "minor" | "moderate" | "severe" | "catastrophic",
  "confidence": 0.0 to 1.0,
  "disaster_type": "flood" | "fire" | "cyclone" | "landslide" | "storm" | "earthquake" | "none" | "other",
  "description": "2-3 sentence detailed description of what you see and the damage level",
  "details": [
    { "label": "specific damage category", "score": 0.0 to 1.0 }
  ],
  "recommendations": ["specific action 1", "specific action 2", "specific action 3"]
}

Assessment rules:
- Collapsed or crumbled buildings are catastrophic structural damage (confidence 0.9+).
- Flooded streets or water damage are severe flood damage.
- Burned or charred structures are severe fire damage.
- If buildings are visibly destroyed, severity MUST be "severe" or "catastrophic".
- Confidence should reflect how clearly the damage is visible.
- Details should list 3-5 specific observations with scores.
- Recommendations should be actionable safety advice, including calling 112 when lives are at risk.
- If the image is unclear or unrelated to a disaster, use severity "none" and explain why.`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeDetails(value: unknown): VisionDetail[] {
  if (!Array.isArray(value)) return [];

  return value
    .slice(0, 8)
    .map((item) => {
      if (!isRecord(item)) return null;
      const label =
        typeof item.label === "string" ? item.label.trim().slice(0, 120) : "";
      const rawScore =
        typeof item.score === "number" ? item.score : Number(item.score);
      const score = Number.isFinite(rawScore)
        ? Math.min(Math.max(rawScore, 0), 1)
        : 0;
      return label ? { label, score } : null;
    })
    .filter((item): item is VisionDetail => item !== null);
}

function normalizeRecommendations(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => (typeof item === "string" ? item.trim().slice(0, 240) : ""))
    .filter(Boolean)
    .slice(0, 6);
}

export function extractJsonObject(content: string): unknown | null {
  const cleaned = content
    .replace(/```(?:json)?/gi, "")
    .replace(/```/g, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return null;

  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function normalizeVisionReport(value: unknown): VisionReport | null {
  if (!isRecord(value)) return null;

  const severity =
    typeof value.severity === "string" &&
    (SEVERITIES as string[]).includes(value.severity)
      ? (value.severity as VisionSeverity)
      : "none";

  const rawConfidence =
    typeof value.confidence === "number"
      ? value.confidence
      : Number(value.confidence);
  const confidence = Number.isFinite(rawConfidence)
    ? Math.min(Math.max(rawConfidence, 0), 1)
    : 0.5;

  const disasterType =
    typeof value.disaster_type === "string"
      ? value.disaster_type.trim().slice(0, 60) || "other"
      : "other";
  const description =
    typeof value.description === "string"
      ? value.description.trim().slice(0, 1200)
      : "";
  const details = normalizeDetails(value.details);
  const recommendations = normalizeRecommendations(value.recommendations);

  if (!description && details.length === 0 && recommendations.length === 0) {
    return null;
  }

  return {
    severity,
    confidence,
    disaster_type: disasterType,
    description,
    details,
    recommendations,
  };
}
