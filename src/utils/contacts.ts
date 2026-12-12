import type { EmergencyContact } from '@/types/emergency';

/**
 * Single source of truth for emergency contacts.
 *
 * The Preparedness Hub, the SOS dialog and the contacts manager used to write
 * to two different localStorage keys with two different shapes, so contacts
 * saved in one place never reached the alert path. Everything now goes through
 * `emergencyContacts` in the canonical `EmergencyContact` shape.
 */
export const EMERGENCY_CONTACTS_KEY = 'emergencyContacts';

/** Older Preparedness Hub key, imported automatically on first read. */
const LEGACY_PREP_CONTACTS_KEY = 'predictaid-prep-contacts-v1';

const normalizeContact = (value: unknown): EmergencyContact | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'string' || typeof record.name !== 'string') return null;

  const relationship =
    typeof record.relationship === 'string'
      ? record.relationship
      : typeof record.relation === 'string'
        ? record.relation
        : undefined;

  return {
    id: record.id,
    name: record.name,
    email: typeof record.email === 'string' ? record.email : '',
    phone: typeof record.phone === 'string' ? record.phone : undefined,
    relationship,
  };
};

const parseContacts = (raw: string | null): EmergencyContact[] => {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeContact)
      .filter((contact): contact is EmergencyContact => contact !== null);
  } catch {
    return [];
  }
};

export const readEmergencyContacts = (): EmergencyContact[] => {
  if (typeof window === 'undefined') return [];

  const contacts = parseContacts(window.localStorage.getItem(EMERGENCY_CONTACTS_KEY));
  if (contacts.length > 0) return contacts;

  const legacy = parseContacts(window.localStorage.getItem(LEGACY_PREP_CONTACTS_KEY));
  if (legacy.length > 0) {
    writeEmergencyContacts(legacy);
    return legacy;
  }

  return contacts;
};

export const writeEmergencyContacts = (contacts: EmergencyContact[]): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EMERGENCY_CONTACTS_KEY, JSON.stringify(contacts));
  } catch {
    // storage may be blocked or full; the in-memory list still works
  }
};

export const createContactId = (): string => {
  try {
    return crypto.randomUUID();
  } catch {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
};
