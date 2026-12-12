import { describe, expect, it } from "vitest";
import {
  buildRelayMessage,
  parseRelayPayload,
  type RelayPayload,
} from "../../api/_relayPayload.js";

const baseBody = {
  userName: "Ananya Rao",
  status: "Trapped on the second floor, water rising.",
  location: {
    lat: 17.6868,
    lng: 83.2185,
    address: "MVP Colony, Visakhapatnam",
  },
  timestamp: "2026-12-12T09:30:00.000Z",
  contacts: [
    { name: "Mother", phone: "9876543210" },
    { name: "Mother duplicate", phone: "+91 98765 43210" },
    { name: "Brother", phone: "9123456789", email: "brother@example.com" },
  ],
  nearbyDisasters: ["Cyclone Michaung · 42 km"],
};

function payloadFor(kind: "sos" | "im-safe"): RelayPayload {
  const parsed = parseRelayPayload(baseBody, kind);
  if ("error" in parsed) throw new Error(parsed.error);
  return parsed.payload;
}

describe("SOS relay payload", () => {
  it("normalizes and deduplicates phone contacts", () => {
    const payload = payloadFor("sos");
    expect(payload.kind).toBe("sos");
    expect(payload.contacts.map((contact) => contact.phone)).toEqual([
      "+919876543210",
      "+919123456789",
    ]);
  });

  it("builds an SOS SMS with location, hazards and 112", () => {
    const message = buildRelayMessage(payloadFor("sos"));
    expect(message).toContain("SUDARSHAN · EMERGENCY SOS");
    expect(message).toContain("Name: Ananya Rao");
    expect(message).toContain("SOS: Trapped on the second floor");
    expect(message).toContain("https://maps.google.com/?q=17.6868,83.2185");
    expect(message).toContain("Nearby hazards: Cyclone Michaung · 42 km");
    expect(message).toContain("call 112");
  });

  it("keeps the I'm Safe header for the im-safe relay", () => {
    const message = buildRelayMessage(payloadFor("im-safe"));
    expect(message).toContain("SUDARSHAN · I'M SAFE");
    expect(message).toContain("Status: Trapped on the second floor");
    expect(message).not.toContain("EMERGENCY SOS");
  });

  it("rejects missing coordinates", () => {
    const result = parseRelayPayload(
      { ...baseBody, location: { lat: "x", lng: 83.2 } },
      "sos",
    );
    expect("error" in result).toBe(true);
  });
});
