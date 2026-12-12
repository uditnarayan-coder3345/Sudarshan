import { randomUUID } from "node:crypto";
import { appendFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";

export interface AuditEntry {
  action: string;
  actor: string;
  actorRole: string;
  actorMethod: string;
  ip: string;
  outcome: "success" | "failure";
  severity?: string;
  topicArn?: string;
  messageId?: string | null;
  subject?: string;
  alertId?: string;
  metadata?: Record<string, unknown>;
}

export interface AuditRecord extends AuditEntry {
  auditId: string;
  timestamp: string;
}

function auditLogPath(): string | undefined {
  const configured = process.env.SNS_AUDIT_LOG_PATH;
  if (configured && configured.trim()) return configured.trim();
  // Vercel's filesystem is read-only outside /tmp. In that environment the
  // structured stdout record is the durable audit trail (ship it to a log
  // drain). Locally we also append a JSONL file for easy inspection.
  if (process.env.VERCEL) return undefined;
  return resolve(process.cwd(), "logs", "sns-audit.log");
}

/**
 * Writes a structured audit record for every admin broadcast. The stdout line
 * is always emitted so the record survives even when file persistence is not
 * available. File failures never block the broadcast itself.
 */
export async function recordAudit(entry: AuditEntry): Promise<string> {
  const auditId = randomUUID();
  const record: AuditRecord = {
    auditId,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  const serialized = JSON.stringify(record);

  console.info("[SUDARSHAN_AUDIT]", serialized);

  const logPath = auditLogPath();
  if (!logPath) return auditId;

  try {
    await mkdir(dirname(logPath), { recursive: true });
    await appendFile(logPath, `${serialized}\n`, "utf8");
  } catch (error) {
    console.error(
      "[SUDARSHAN_AUDIT] Could not persist the audit file; the stdout record is still available.",
      error,
    );
  }

  return auditId;
}
