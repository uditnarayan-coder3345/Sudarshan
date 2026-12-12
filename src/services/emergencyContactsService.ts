import { supabase } from "@/integrations/supabase/client";
import { recoveryDb } from "@/integrations/supabase/recoveryClient";
import type { EmergencyContact } from "@/types/emergency";
import type {
  EmergencyContactInsert,
  EmergencyContactRecord,
} from "@/types/recovery";
import {
  createContactId,
  readEmergencyContacts,
  writeEmergencyContacts,
} from "@/utils/contacts";

const PENDING_DELETES_KEY = "emergencyContactsPendingDeletes";
export const EMERGENCY_CONTACTS_UPDATED_EVENT =
  "sudarshan:emergency-contacts-updated";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function normalizeLocalContacts(): EmergencyContact[] {
  const local = readEmergencyContacts();
  let changed = false;
  const normalized = local.map((contact) => {
    if (isUuid(contact.id)) return contact;
    changed = true;
    return { ...contact, id: createContactId() };
  });
  if (changed) writeEmergencyContacts(normalized);
  return normalized;
}

export interface ContactSyncResult {
  contacts: EmergencyContact[];
  synced: boolean;
  reason?: string;
}

export interface ContactOperationResult {
  synced: boolean;
  reason?: string;
}

type SessionResult = { userId: string } | { error: string };

function readPendingDeletes(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(PENDING_DELETES_KEY) ?? "[]",
    );
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

function writePendingDeletes(ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PENDING_DELETES_KEY,
      JSON.stringify(Array.from(new Set(ids))),
    );
  } catch {
    // Local storage may be blocked; the remote deletion is simply retried
    // on the next successful sync.
  }
}

function addPendingDelete(id: string): void {
  writePendingDeletes([...readPendingDeletes(), id]);
}

function removePendingDelete(id: string): void {
  writePendingDeletes(readPendingDeletes().filter((value) => value !== id));
}

function isOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine;
}

function rowToContact(row: EmergencyContactRecord): EmergencyContact {
  return {
    id: row.id,
    name: row.name,
    email: row.email ?? "",
    phone: row.phone ?? undefined,
    relationship: row.relationship ?? undefined,
  };
}

function contactToInsert(
  contact: EmergencyContact,
  userId: string,
): EmergencyContactInsert {
  return {
    id: contact.id,
    user_id: userId,
    name: contact.name,
    email: contact.email.trim() || null,
    phone: contact.phone?.trim() || null,
    relationship: contact.relationship?.trim() || null,
    updated_at: new Date().toISOString(),
  };
}

function notifyContactsUpdated(contacts: EmergencyContact[]): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(EMERGENCY_CONTACTS_UPDATED_EVENT, {
      detail: contacts,
    }),
  );
}

function mergeWithLatestLocal(
  contacts: EmergencyContact[],
): EmergencyContact[] {
  const pending = new Set(readPendingDeletes());
  const merged = new Map(contacts.map((contact) => [contact.id, contact]));
  for (const contact of normalizeLocalContacts()) {
    if (!pending.has(contact.id)) merged.set(contact.id, contact);
  }
  return Array.from(merged.values());
}

let sessionPromise: Promise<SessionResult> | null = null;

function ensureAnonymousUser(): Promise<SessionResult> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) return { error: error.message };
      if (data.session?.user) return { userId: data.session.user.id };

      if (!isOnline()) {
        return {
          error:
            "Offline — contacts are saved on this device and will sync when online.",
        };
      }

      const anonymous = await supabase.auth.signInAnonymously();
      if (anonymous.error) {
        if (anonymous.error.code === "anonymous_provider_disabled") {
          return {
            error:
              "Anonymous sign-ins are disabled in Supabase. Enable Authentication → Providers → Anonymous sign-ins, then reload.",
          };
        }
        return { error: anonymous.error.message };
      }
      if (!anonymous.data.user) {
        return { error: "Could not create an anonymous Supabase session." };
      }
      return { userId: anonymous.data.user.id };
    })().then((result) => {
      if ("error" in result) sessionPromise = null;
      return result;
    });
  }
  return sessionPromise;
}

let syncPromise: Promise<ContactSyncResult> | null = null;

async function performSync(): Promise<ContactSyncResult> {
  const local = normalizeLocalContacts();

  if (!isOnline()) {
    return {
      contacts: local,
      synced: false,
      reason: "Offline — contacts are saved on this device.",
    };
  }

  const session = await ensureAnonymousUser();
  if ("error" in session) {
    return { contacts: local, synced: false, reason: session.error };
  }

  try {
    const { data, error } = await recoveryDb
      .from("emergency_contacts")
      .select("*")
      .eq("user_id", session.userId);

    if (error) {
      return { contacts: local, synced: false, reason: error.message };
    }

    const rawPendingDeletes = readPendingDeletes();
    const pendingDeletes = rawPendingDeletes.filter(isUuid);
    if (pendingDeletes.length !== rawPendingDeletes.length) {
      writePendingDeletes(pendingDeletes);
    }
    const pendingSet = new Set(pendingDeletes);
    const remote = ((data ?? []) as EmergencyContactRecord[])
      .filter((row) => !pendingSet.has(row.id))
      .map(rowToContact);

    const merged = new Map(remote.map((contact) => [contact.id, contact]));
    for (const contact of local) {
      if (!pendingSet.has(contact.id)) merged.set(contact.id, contact);
    }
    const mergedContacts = Array.from(merged.values());

    const upsertable = local.filter(
      (contact) => !pendingSet.has(contact.id),
    );
    if (upsertable.length > 0) {
      const { error: upsertError } = await recoveryDb
        .from("emergency_contacts")
        .upsert(
          upsertable.map((contact) =>
            contactToInsert(contact, session.userId),
          ),
          { onConflict: "id" },
        );
      if (upsertError) {
        const finalContacts = mergeWithLatestLocal(mergedContacts);
        writeEmergencyContacts(finalContacts);
        notifyContactsUpdated(finalContacts);
        return {
          contacts: finalContacts,
          synced: false,
          reason: upsertError.message,
        };
      }
    }

    let deletionFailed = false;
    for (const id of pendingDeletes) {
      const { error: deleteError } = await recoveryDb
        .from("emergency_contacts")
        .delete()
        .eq("id", id)
        .eq("user_id", session.userId);
      if (deleteError) {
        deletionFailed = true;
      } else {
        removePendingDelete(id);
      }
    }

    const finalContacts = mergeWithLatestLocal(mergedContacts);
    writeEmergencyContacts(finalContacts);
    notifyContactsUpdated(finalContacts);

    return {
      contacts: finalContacts,
      synced: !deletionFailed,
      reason: deletionFailed
        ? "Some contact deletions are still pending."
        : undefined,
    };
  } catch (error) {
    return {
      contacts: local,
      synced: false,
      reason:
        error instanceof Error ? error.message : "Contact sync failed.",
    };
  }
}

/**
 * Merges local and Supabase contacts for the anonymous user. Local contacts
 * win on conflicts, and pending deletions are flushed. If the session or
 * network is unavailable, the local contacts are returned unchanged.
 */
export function syncEmergencyContacts(): Promise<ContactSyncResult> {
  if (!syncPromise) {
    syncPromise = performSync().finally(() => {
      syncPromise = null;
    });
  }
  return syncPromise;
}

export async function upsertEmergencyContact(
  contact: EmergencyContact,
): Promise<ContactOperationResult> {
  if (!isUuid(contact.id)) {
    return {
      synced: false,
      reason:
        "Contact ID is not a valid UUID; it will be normalized on the next sync.",
    };
  }

  if (!isOnline()) {
    return { synced: false, reason: "Offline — saved on this device." };
  }

  const session = await ensureAnonymousUser();
  if ("error" in session) {
    return { synced: false, reason: session.error };
  }

  try {
    const { error } = await recoveryDb
      .from("emergency_contacts")
      .upsert(contactToInsert(contact, session.userId), {
        onConflict: "id",
      });
    if (error) return { synced: false, reason: error.message };

    removePendingDelete(contact.id);
    notifyContactsUpdated(readEmergencyContacts());
    return { synced: true };
  } catch (error) {
    return {
      synced: false,
      reason:
        error instanceof Error ? error.message : "Contact sync failed.",
    };
  }
}

export async function deleteEmergencyContact(
  id: string,
): Promise<ContactOperationResult> {
  addPendingDelete(id);

  if (!isUuid(id)) {
    removePendingDelete(id);
    return { synced: true };
  }

  if (!isOnline()) {
    return {
      synced: false,
      reason: "Offline — deletion queued until the connection returns.",
    };
  }

  const session = await ensureAnonymousUser();
  if ("error" in session) {
    return { synced: false, reason: session.error };
  }

  try {
    const { error } = await recoveryDb
      .from("emergency_contacts")
      .delete()
      .eq("id", id)
      .eq("user_id", session.userId);
    if (error) return { synced: false, reason: error.message };

    removePendingDelete(id);
    notifyContactsUpdated(readEmergencyContacts());
    return { synced: true };
  } catch (error) {
    return {
      synced: false,
      reason:
        error instanceof Error ? error.message : "Contact deletion failed.",
    };
  }
}
