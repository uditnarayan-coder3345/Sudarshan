import { isRecord, sanitizeString } from "./_http.ts";
import { normalizePhoneNumber } from "../src/utils/phone.ts";
import type { RelayKind } from "../src/types/alerts.ts";

export interface RelayContact {
  name: string;
  phone: string;
}

export interface RelayPayload {
  kind: RelayKind;
  userName: string;
  location: { lat: number; lng: number; address?: string };
  timestamp: string;
  status: string;
  contacts: RelayContact[];
  nearbyDisasters: string[];
}

const DEFAULT_STATUS: Record<RelayKind, string> = {
  sos: "Emergency assistance needed.",
  "im-safe": "I am safe and unhurt.",
};

export function parseRelayPayload(
  body: Record<string, unknown>,
  kind: RelayKind,
): { payload: RelayPayload } | { error: string } {
  const userName = sanitizeString(body.userName, 80);
  if (!userName) return { error: "userName is required." };

  const rawLocation = body.location;
  if (!isRecord(rawLocation)) {
    return { error: "location with numeric lat and lng is required." };
  }

  const lat = Number(rawLocation.lat);
  const lng = Number(rawLocation.lng);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return {
      error: "location.lat and location.lng must be valid coordinates.",
    };
  }

  const address = sanitizeString(rawLocation.address, 200);
  const status =
    sanitizeString(body.status, 160) || DEFAULT_STATUS[kind];

  const rawContacts = body.contacts;
  if (!Array.isArray(rawContacts) || rawContacts.length === 0) {
    return { error: "At least one emergency contact is required." };
  }
  if (rawContacts.length > 12) {
    return {
      error: "A maximum of 12 emergency contacts can be relayed at once.",
    };
  }

  const seen = new Set<string>();
  const contacts: RelayContact[] = [];

  for (const rawContact of rawContacts) {
    if (!isRecord(rawContact)) continue;
    const phone = sanitizeString(rawContact.phone, 32);
    if (!phone) continue;
    const normalized = normalizePhoneNumber(phone);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    contacts.push({
      name: sanitizeString(rawContact.name, 80) || "Emergency contact",
      phone: normalized,
    });
  }

  const rawDisasters = body.nearbyDisasters;
  const nearbyDisasters = Array.isArray(rawDisasters)
    ? rawDisasters
        .slice(0, 5)
        .map((item) => sanitizeString(item, 120))
        .filter(Boolean)
    : [];

  const rawTimestamp = sanitizeString(body.timestamp, 64);
  const parsedTimestamp = rawTimestamp ? new Date(rawTimestamp) : new Date();
  const timestamp = Number.isNaN(parsedTimestamp.getTime())
    ? new Date().toISOString()
    : parsedTimestamp.toISOString();

  return {
    payload: {
      kind,
      userName,
      location: { lat, lng, ...(address ? { address } : {}) },
      timestamp,
      status,
      contacts,
      nearbyDisasters,
    },
  };
}

export function buildRelayMessage(payload: RelayPayload): string {
  const isSos = payload.kind === "sos";
  const mapsLink = `https://maps.google.com/?q=${payload.location.lat},${payload.location.lng}`;
  const lines = [
    isSos ? "SUDARSHAN · EMERGENCY SOS" : "SUDARSHAN · I'M SAFE",
    `Name: ${payload.userName}`,
    `${isSos ? "SOS" : "Status"}: ${payload.status}`,
    `Location: ${payload.location.lat.toFixed(5)}, ${payload.location.lng.toFixed(5)}`,
    payload.location.address ? `Address: ${payload.location.address}` : "",
    `Map: ${mapsLink}`,
    payload.nearbyDisasters.length
      ? `Nearby hazards: ${payload.nearbyDisasters.join("; ")}`
      : "",
    `Time: ${new Date(payload.timestamp).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
    })} IST`,
    isSos ? "If you can reach them, call 112." : "",
  ];
  return lines.filter(Boolean).join("\n");
}
