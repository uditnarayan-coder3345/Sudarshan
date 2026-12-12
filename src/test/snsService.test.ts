import { describe, expect, it } from "vitest";
import {
  isValidEmail,
  isValidE164,
  normalizePhoneNumber,
} from "@/services/snsService";
import {
  formatSegmentLabel,
  getSmsSegmentInfo,
} from "@/utils/smsSegments";

describe("SNS phone normalization", () => {
  it("accepts Indian 10-digit numbers", () => {
    expect(normalizePhoneNumber("9876543210")).toBe("+919876543210");
  });

  it("keeps E.164 numbers and strips separators", () => {
    expect(normalizePhoneNumber("+91 98765 43210")).toBe("+919876543210");
  });

  it("adds the plus to a country-coded number without one", () => {
    expect(normalizePhoneNumber("919876543210")).toBe("+919876543210");
  });

  it("validates E.164 boundaries", () => {
    expect(isValidE164("+919876543210")).toBe(true);
    expect(isValidE164("9876543210")).toBe(false);
    expect(isValidE164("+0123456789")).toBe(false);
  });
});

describe("SNS email validation", () => {
  it("accepts a normal address and rejects malformed input", () => {
    expect(isValidEmail("citizen@sudarshann.jo3.org")).toBe(true);
    expect(isValidEmail("not-an-address")).toBe(false);
  });
});

describe("SMS segment accounting", () => {
  it("keeps short English inside one GSM-7 segment", () => {
    const info = getSmsSegmentInfo("Cyclone warning: move inland now.");
    expect(info.encoding).toBe("GSM-7");
    expect(info.segments).toBe(1);
    expect(info.perSegment).toBe(160);
  });

  it("splits long English at 153 units per concatenated segment", () => {
    const info = getSmsSegmentInfo("a".repeat(161));
    expect(info.encoding).toBe("GSM-7");
    expect(info.segments).toBe(2);
    expect(info.perSegment).toBe(153);
  });

  it("counts astral emoji as two UCS-2 code units", () => {
    expect(getSmsSegmentInfo("🚨".repeat(35)).segments).toBe(1);
    expect(getSmsSegmentInfo("🚨".repeat(36)).segments).toBe(2);
  });

  it("returns a zeroed state for an empty message", () => {
    const info = getSmsSegmentInfo("");
    expect(info.segments).toBe(0);
    expect(formatSegmentLabel(info)).toBe("0 characters · 0 SMS segments");
  });
});
