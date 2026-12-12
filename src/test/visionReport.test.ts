import { describe, expect, it } from "vitest";
import {
  extractJsonObject,
  normalizeVisionReport,
} from "../../api/_visionReport.ts";

describe("vision report parsing", () => {
  it("extracts JSON from a fenced model response", () => {
    const content = '```json\n{"severity":"severe","confidence":0.91}\n```';
    expect(extractJsonObject(content)).toEqual({
      severity: "severe",
      confidence: 0.91,
    });
  });

  it("normalizes a complete report and clamps extremes", () => {
    const report = normalizeVisionReport({
      severity: "catastrophic",
      confidence: 1.4,
      disaster_type: "earthquake",
      description: "A collapsed apartment block with rubble across the road.",
      details: [
        { label: "collapsed structure", score: 1.7 },
        { label: "", score: 0.5 },
      ],
      recommendations: ["Evacuate immediately.", 42, "Call 112."],
    });

    expect(report).not.toBeNull();
    expect(report?.severity).toBe("catastrophic");
    expect(report?.confidence).toBe(1);
    expect(report?.details).toEqual([
      { label: "collapsed structure", score: 1 },
    ]);
    expect(report?.recommendations).toEqual([
      "Evacuate immediately.",
      "Call 112.",
    ]);
  });

  it("falls back to none for an unknown severity", () => {
    const report = normalizeVisionReport({
      severity: "apocalyptic",
      description: "Unknown scene.",
    });
    expect(report?.severity).toBe("none");
  });

  it("rejects an empty report", () => {
    expect(normalizeVisionReport({})).toBeNull();
    expect(normalizeVisionReport(null)).toBeNull();
  });
});
