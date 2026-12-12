import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { recoveryDb } from "@/integrations/supabase/recoveryClient";
import type {
  HazardReportInsert,
  HazardReportRecord,
  HazardStatus,
  MedicineInput,
  MedicineRecord,
  MissingPersonInsert,
  MissingPersonRecord,
  MissingStatus,
  OutboxItem,
  OutboxPayloadMap,
  OutboxType,
  RecoveryRecord,
  RecoveryRowStatus,
  RecoveryTable,
  ReliefRequestInsert,
  ReliefRequestRecord,
  ReliefStatus,
} from "@/types/recovery";

interface GoBagItemState {
  id: string;
  completed: boolean;
  updatedAt: number;
}

interface LivelihoodItemState {
  id: string;
  completed: boolean;
  updatedAt: number;
}

interface RecoveryCacheEntry {
  key: string;
  table: RecoveryTable;
  record: RecoveryRecord;
  cachedAt: number;
}

interface DisasterDB extends DBSchema {
  gobag_items: {
    key: string;
    value: GoBagItemState;
  };
  gobag_medicines: {
    key: string;
    value: MedicineRecord;
  };
  livelihood_checklists: {
    key: string;
    value: LivelihoodItemState;
  };
  offline_sync_outbox: {
    key: string;
    value: OutboxItem;
    indexes: { "by-created": number };
  };
  recovery_cache: {
    key: string;
    value: RecoveryCacheEntry;
    indexes: { "by-table": string };
  };
}

const DB_NAME = "sudarshan-disaster-offline";
const DB_VERSION = 1;
const RECOVERY_EVENT = "sudarshan:recovery-updated";
const OUTBOX_EVENT = "sudarshan:outbox-flushed";

let dbPromise: Promise<IDBPDatabase<DisasterDB>> | null = null;

function getDb(): Promise<IDBPDatabase<DisasterDB>> {
  if (!dbPromise) {
    dbPromise = openDB<DisasterDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("gobag_items")) {
          db.createObjectStore("gobag_items", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("gobag_medicines")) {
          db.createObjectStore("gobag_medicines", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("livelihood_checklists")) {
          db.createObjectStore("livelihood_checklists", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("offline_sync_outbox")) {
          const store = db.createObjectStore("offline_sync_outbox", {
            keyPath: "id",
          });
          store.createIndex("by-created", "createdAt");
        }
        if (!db.objectStoreNames.contains("recovery_cache")) {
          const store = db.createObjectStore("recovery_cache", {
            keyPath: "key",
          });
          store.createIndex("by-table", "table");
        }
      },
    });
  }
  return dbPromise;
}

function createId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function notifyRecoveryUpdated(table: RecoveryTable): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(RECOVERY_EVENT, { detail: { table } }),
  );
}

// ---------------------------------------------------------------------------
// Go-bag checklist
// ---------------------------------------------------------------------------

export async function getGoBagState(): Promise<Record<string, boolean>> {
  const db = await getDb();
  const rows = await db.getAll("gobag_items");
  return Object.fromEntries(rows.map((row) => [row.id, row.completed]));
}

export async function setGoBagItem(
  id: string,
  completed: boolean,
): Promise<void> {
  const db = await getDb();
  await db.put("gobag_items", { id, completed, updatedAt: Date.now() });
}

export async function resetGoBagState(): Promise<void> {
  const db = await getDb();
  await db.clear("gobag_items");
}

// ---------------------------------------------------------------------------
// Medicine expiry tracker
// ---------------------------------------------------------------------------

export async function getMedicines(): Promise<MedicineRecord[]> {
  const db = await getDb();
  const rows = await db.getAll("gobag_medicines");
  return rows.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
}

export async function saveMedicine(
  input: MedicineInput,
  id?: string,
): Promise<MedicineRecord> {
  const db = await getDb();
  const now = new Date().toISOString();
  const existing = id ? await db.get("gobag_medicines", id) : undefined;
  const record: MedicineRecord = {
    id: id ?? createId(),
    ...input,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await db.put("gobag_medicines", record);
  return record;
}

export async function deleteMedicine(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("gobag_medicines", id);
}

// ---------------------------------------------------------------------------
// Livelihood checklists
// ---------------------------------------------------------------------------

export async function getLivelihoodState(): Promise<Record<string, boolean>> {
  const db = await getDb();
  const rows = await db.getAll("livelihood_checklists");
  return Object.fromEntries(rows.map((row) => [row.id, row.completed]));
}

export async function setLivelihoodItem(
  profile: string,
  itemId: string,
  completed: boolean,
): Promise<void> {
  const db = await getDb();
  await db.put("livelihood_checklists", {
    id: `${profile}:${itemId}`,
    completed,
    updatedAt: Date.now(),
  });
}

export async function resetLivelihoodState(profile: string): Promise<void> {
  const db = await getDb();
  const rows = await db.getAll("livelihood_checklists");
  const tx = db.transaction("livelihood_checklists", "readwrite");
  await Promise.all(
    rows
      .filter((row) => row.id.startsWith(`${profile}:`))
      .map((row) => tx.store.delete(row.id)),
  );
  await tx.done;
}

// ---------------------------------------------------------------------------
// Offline outbox
// ---------------------------------------------------------------------------

export async function queueOutbox<K extends OutboxType>(
  type: K,
  payload: OutboxPayloadMap[K],
): Promise<OutboxItem> {
  const db = await getDb();
  const item = {
    id: createId(),
    type,
    payload,
    createdAt: Date.now(),
    attempts: 0,
  } as OutboxItem;
  await db.put("offline_sync_outbox", item);
  return item;
}

export async function getOutbox(): Promise<OutboxItem[]> {
  const db = await getDb();
  return db.getAllFromIndex("offline_sync_outbox", "by-created");
}

export async function getOutboxCount(): Promise<number> {
  const db = await getDb();
  return db.count("offline_sync_outbox");
}

async function pushInsert(item: OutboxItem): Promise<void> {
  switch (item.type) {
    case "missing_persons": {
      const { error } = await recoveryDb
        .from("missing_persons")
        .insert(item.payload);
      if (error) throw new Error(error.message);
      return;
    }
    case "hazard_reports": {
      const { error } = await recoveryDb
        .from("hazard_reports")
        .insert(item.payload);
      if (error) throw new Error(error.message);
      return;
    }
    case "relief_requests": {
      const { error } = await recoveryDb
        .from("relief_requests")
        .insert(item.payload);
      if (error) throw new Error(error.message);
      return;
    }
    case "im_safe": {
      const response = await fetch("/api/sns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.payload),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        throw new Error(
          body?.error?.message || `SMS relay failed (${response.status})`,
        );
      }
      return;
    }
    default:
      throw new Error(`Unsupported outbox type: ${item.type}`);
  }
}

async function pushStatus(item: OutboxItem): Promise<void> {
  switch (item.type) {
    case "missing_persons_status": {
      const { error } = await recoveryDb
        .from("missing_persons")
        .update({ status: item.payload.status })
        .eq("id", item.payload.id);
      if (error) throw new Error(error.message);
      return;
    }
    case "hazard_reports_status": {
      const { error } = await recoveryDb
        .from("hazard_reports")
        .update({ status: item.payload.status })
        .eq("id", item.payload.id);
      if (error) throw new Error(error.message);
      return;
    }
    case "relief_requests_status": {
      const { error } = await recoveryDb
        .from("relief_requests")
        .update({ status: item.payload.status })
        .eq("id", item.payload.id);
      if (error) throw new Error(error.message);
      return;
    }
    default:
      throw new Error(`Unsupported status outbox type: ${item.type}`);
  }
}

export interface FlushResult {
  sent: number;
  failed: number;
  remaining: number;
}

let flushPromise: Promise<FlushResult> | null = null;

async function doFlushOutbox(): Promise<FlushResult> {
  const db = await getDb();
  const items = await getOutbox();

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { sent: 0, failed: 0, remaining: items.length };
  }

  let sent = 0;
  let failed = 0;

  for (const item of items) {
    try {
      if (item.type.endsWith("_status")) {
        await pushStatus(item);
      } else {
        await pushInsert(item);
      }
      await db.delete("offline_sync_outbox", item.id);
      sent += 1;
    } catch (error) {
      failed += 1;
      const message =
        error instanceof Error ? error.message : "Sync failed";
      await db.put("offline_sync_outbox", {
        ...item,
        attempts: item.attempts + 1,
        lastError: message,
      });
    }
  }

  const remaining = await db.count("offline_sync_outbox");
  const result = { sent, failed, remaining };

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(OUTBOX_EVENT, { detail: result }),
    );
  }

  return result;
}

export function flushOutbox(): Promise<FlushResult> {
  if (!flushPromise) {
    flushPromise = doFlushOutbox().finally(() => {
      flushPromise = null;
    });
  }
  return flushPromise;
}

let autoFlushStarted = false;

/**
 * Registers the reconnect flush. Call once at app start. Returns a cleanup
 * function for tests or hot-reload environments.
 */
export function startOutboxAutoFlush(): () => void {
  if (typeof window === "undefined" || autoFlushStarted) {
    return () => undefined;
  }
  autoFlushStarted = true;

  const handleOnline = () => {
    void flushOutbox().catch((error) => {
      console.error("Recovery outbox flush failed:", error);
    });
  };

  window.addEventListener("online", handleOnline);
  if (navigator.onLine) {
    void flushOutbox().catch((error) => {
      console.error("Recovery outbox flush failed:", error);
    });
  }

  return () => {
    window.removeEventListener("online", handleOnline);
    autoFlushStarted = false;
  };
}

export { OUTBOX_EVENT, RECOVERY_EVENT };

// ---------------------------------------------------------------------------
// Recovery cache + online/offline reads
// ---------------------------------------------------------------------------

async function cacheRecoveryRecords(
  table: RecoveryTable,
  records: RecoveryRecord[],
): Promise<void> {
  const db = await getDb();
  const tx = db.transaction("recovery_cache", "readwrite");
  await Promise.all(
    records.map((record) =>
      tx.store.put({
        key: `${table}:${record.id}`,
        table,
        record,
        cachedAt: Date.now(),
      }),
    ),
  );
  await tx.done;
}

async function readCachedRecoveryRecords(
  table: RecoveryTable,
): Promise<RecoveryRecord[]> {
  const db = await getDb();
  const rows = await db.getAllFromIndex("recovery_cache", "by-table", table);
  return rows.map((row) => row.record);
}

async function fetchRemoteRecords(
  table: RecoveryTable,
): Promise<RecoveryRecord[]> {
  if (table === "missing_persons") {
    const { data, error } = await recoveryDb
      .from("missing_persons")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []) as MissingPersonRecord[];
  }

  if (table === "hazard_reports") {
    const { data, error } = await recoveryDb
      .from("hazard_reports")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []) as HazardReportRecord[];
  }

  const { data, error } = await recoveryDb
    .from("relief_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as ReliefRequestRecord[];
}

function defaultStatus(table: RecoveryTable): RecoveryRowStatus {
  if (table === "missing_persons") return "open";
  if (table === "hazard_reports") return "active";
  return "needed";
}

function applyPendingOutbox(
  table: RecoveryTable,
  records: RecoveryRecord[],
  items: OutboxItem[],
): RecoveryRecord[] {
  const merged = new Map(records.map((record) => [record.id, record]));

  for (const item of items) {
    if (item.type === table) {
      const payload = item.payload as RecoveryRecord & {
        id?: string;
        created_at?: string;
        status?: RecoveryRowStatus;
      };
      const id = payload.id ?? item.id;
      if (!merged.has(id)) {
        merged.set(id, {
          ...payload,
          id,
          status: payload.status ?? defaultStatus(table),
          created_at:
            payload.created_at ?? new Date(item.createdAt).toISOString(),
        } as RecoveryRecord);
      }
    }
  }

  for (const item of items) {
    if (item.type === `${table}_status`) {
      const payload = item.payload as {
        id: string;
        status: RecoveryRowStatus;
      };
      const existing = merged.get(payload.id);
      if (existing) {
        merged.set(payload.id, {
          ...existing,
          status: payload.status,
        } as RecoveryRecord);
      }
    }
  }

  return Array.from(merged.values()).sort((a, b) =>
    a.created_at < b.created_at ? 1 : -1,
  );
}

async function loadRecoveryTable<T extends RecoveryRecord>(
  table: RecoveryTable,
): Promise<T[]> {
  const items = await getOutbox();
  let records: RecoveryRecord[] = [];

  if (typeof navigator === "undefined" || navigator.onLine) {
    try {
      records = await fetchRemoteRecords(table);
      await cacheRecoveryRecords(table, records);
    } catch {
      records = await readCachedRecoveryRecords(table);
    }
  } else {
    records = await readCachedRecoveryRecords(table);
  }

  return applyPendingOutbox(table, records, items) as T[];
}

export function loadMissingPersons(): Promise<MissingPersonRecord[]> {
  return loadRecoveryTable<MissingPersonRecord>("missing_persons");
}

export function loadHazardReports(): Promise<HazardReportRecord[]> {
  return loadRecoveryTable<HazardReportRecord>("hazard_reports");
}

export function loadReliefRequests(): Promise<ReliefRequestRecord[]> {
  return loadRecoveryTable<ReliefRequestRecord>("relief_requests");
}

export interface SaveResult<T> {
  record: T;
  queued: boolean;
  error?: string;
}

async function persistMissingPerson(
  payload: MissingPersonInsert,
): Promise<SaveResult<MissingPersonRecord>> {
  const id = payload.id ?? createId();
  const record: MissingPersonRecord = {
    ...payload,
    id,
    status: payload.status ?? "open",
    created_at: payload.created_at ?? new Date().toISOString(),
  };

  if (typeof navigator === "undefined" || navigator.onLine) {
    try {
      const { data, error } = await recoveryDb
        .from("missing_persons")
        .insert(record)
        .select()
        .single();
      if (error) throw error;
      const saved = (data ?? record) as MissingPersonRecord;
      await cacheRecoveryRecords("missing_persons", [saved]);
      notifyRecoveryUpdated("missing_persons");
      return { record: saved, queued: false };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Supabase insert failed";
      await queueOutbox("missing_persons", record);
      await cacheRecoveryRecords("missing_persons", [record]);
      notifyRecoveryUpdated("missing_persons");
      return { record, queued: true, error: message };
    }
  }

  await queueOutbox("missing_persons", record);
  await cacheRecoveryRecords("missing_persons", [record]);
  notifyRecoveryUpdated("missing_persons");
  return { record, queued: true };
}

export function saveMissingPerson(
  payload: MissingPersonInsert,
): Promise<SaveResult<MissingPersonRecord>> {
  return persistMissingPerson(payload);
}

async function persistHazardReport(
  payload: HazardReportInsert,
): Promise<SaveResult<HazardReportRecord>> {
  const id = payload.id ?? createId();
  const record: HazardReportRecord = {
    ...payload,
    id,
    status: payload.status ?? "active",
    created_at: payload.created_at ?? new Date().toISOString(),
  };

  if (typeof navigator === "undefined" || navigator.onLine) {
    try {
      const { data, error } = await recoveryDb
        .from("hazard_reports")
        .insert(record)
        .select()
        .single();
      if (error) throw error;
      const saved = (data ?? record) as HazardReportRecord;
      await cacheRecoveryRecords("hazard_reports", [saved]);
      notifyRecoveryUpdated("hazard_reports");
      return { record: saved, queued: false };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Supabase insert failed";
      await queueOutbox("hazard_reports", record);
      await cacheRecoveryRecords("hazard_reports", [record]);
      notifyRecoveryUpdated("hazard_reports");
      return { record, queued: true, error: message };
    }
  }

  await queueOutbox("hazard_reports", record);
  await cacheRecoveryRecords("hazard_reports", [record]);
  notifyRecoveryUpdated("hazard_reports");
  return { record, queued: true };
}

export function saveHazardReport(
  payload: HazardReportInsert,
): Promise<SaveResult<HazardReportRecord>> {
  return persistHazardReport(payload);
}

async function persistReliefRequest(
  payload: ReliefRequestInsert,
): Promise<SaveResult<ReliefRequestRecord>> {
  const id = payload.id ?? createId();
  const record: ReliefRequestRecord = {
    ...payload,
    id,
    status: payload.status ?? "needed",
    created_at: payload.created_at ?? new Date().toISOString(),
  };

  if (typeof navigator === "undefined" || navigator.onLine) {
    try {
      const { data, error } = await recoveryDb
        .from("relief_requests")
        .insert(record)
        .select()
        .single();
      if (error) throw error;
      const saved = (data ?? record) as ReliefRequestRecord;
      await cacheRecoveryRecords("relief_requests", [saved]);
      notifyRecoveryUpdated("relief_requests");
      return { record: saved, queued: false };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Supabase insert failed";
      await queueOutbox("relief_requests", record);
      await cacheRecoveryRecords("relief_requests", [record]);
      notifyRecoveryUpdated("relief_requests");
      return { record, queued: true, error: message };
    }
  }

  await queueOutbox("relief_requests", record);
  await cacheRecoveryRecords("relief_requests", [record]);
  notifyRecoveryUpdated("relief_requests");
  return { record, queued: true };
}

export function saveReliefRequest(
  payload: ReliefRequestInsert,
): Promise<SaveResult<ReliefRequestRecord>> {
  return persistReliefRequest(payload);
}

async function patchCachedStatus(
  table: RecoveryTable,
  id: string,
  status: RecoveryRowStatus,
): Promise<void> {
  const db = await getDb();
  const key = `${table}:${id}`;
  const existing = await db.get("recovery_cache", key);
  if (!existing) return;
  await db.put("recovery_cache", {
    ...existing,
    record: { ...existing.record, status } as RecoveryRecord,
    cachedAt: Date.now(),
  });
}

async function pushStatusUpdate(
  table: RecoveryTable,
  id: string,
  status: RecoveryRowStatus,
): Promise<string | null> {
  if (table === "missing_persons") {
    const { error } = await recoveryDb
      .from("missing_persons")
      .update({ status: status as MissingStatus })
      .eq("id", id);
    return error?.message ?? null;
  }
  if (table === "hazard_reports") {
    const { error } = await recoveryDb
      .from("hazard_reports")
      .update({ status: status as HazardStatus })
      .eq("id", id);
    return error?.message ?? null;
  }
  const { error } = await recoveryDb
    .from("relief_requests")
    .update({ status: status as ReliefStatus })
    .eq("id", id);
  return error?.message ?? null;
}

async function queueStatusUpdate(
  table: RecoveryTable,
  id: string,
  status: RecoveryRowStatus,
): Promise<void> {
  if (table === "missing_persons") {
    await queueOutbox("missing_persons_status", {
      id,
      status: status as MissingStatus,
    });
    return;
  }
  if (table === "hazard_reports") {
    await queueOutbox("hazard_reports_status", {
      id,
      status: status as HazardStatus,
    });
    return;
  }
  await queueOutbox("relief_requests_status", {
    id,
    status: status as ReliefStatus,
  });
}

export interface StatusUpdateResult {
  queued: boolean;
  error?: string;
}

export async function updateRecoveryStatus(
  table: RecoveryTable,
  id: string,
  status: RecoveryRowStatus,
): Promise<StatusUpdateResult> {
  if (typeof navigator !== "undefined" && navigator.onLine) {
    const error = await pushStatusUpdate(table, id, status).catch(
      (caught: unknown) =>
        caught instanceof Error ? caught.message : "Status update failed",
    );
    if (!error) {
      await patchCachedStatus(table, id, status);
      notifyRecoveryUpdated(table);
      return { queued: false };
    }
    await queueStatusUpdate(table, id, status);
    await patchCachedStatus(table, id, status);
    notifyRecoveryUpdated(table);
    return { queued: true, error };
  }

  await queueStatusUpdate(table, id, status);
  await patchCachedStatus(table, id, status);
  notifyRecoveryUpdated(table);
  return { queued: true };
}

export function updateMissingPersonStatus(
  id: string,
  status: MissingStatus,
): Promise<StatusUpdateResult> {
  return updateRecoveryStatus("missing_persons", id, status);
}

export function updateHazardStatus(
  id: string,
  status: HazardStatus,
): Promise<StatusUpdateResult> {
  return updateRecoveryStatus("hazard_reports", id, status);
}

export function updateReliefStatus(
  id: string,
  status: ReliefStatus,
): Promise<StatusUpdateResult> {
  return updateRecoveryStatus("relief_requests", id, status);
}
