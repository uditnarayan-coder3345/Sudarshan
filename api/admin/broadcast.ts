import { randomUUID } from "node:crypto";
import {
  applyCors,
  clientIp,
  handlePreflight,
  isRateLimited,
  methodNotAllowed,
  parseJsonBody,
  sanitizeString,
  sendError,
  sendUnexpectedError,
  type ApiRequest,
  type ApiResponse,
} from "../_http.js";
import {
  AdminAuthError,
  requireAdmin,
  type AdminPrincipal,
} from "../_adminAuth.js";
import { recordAudit } from "../_audit.js";
import {
  BROADCAST_MAX_LENGTH,
  SnsServiceError,
  broadcastTopicAlert,
  getSnsPublicConfig,
} from "../../src/services/snsService.js";
import {
  isAlertSeverity,
  type BroadcastConfigResponse,
  type BroadcastResponse,
} from "../../src/types/alerts.js";

interface BroadcastInput {
  severity: "advisory" | "cyclone-warning" | "red-alert" | "rumour-debunk";
  english: string;
  subject: string;
  region: string;
  expiresAt: string;
}

function parseBroadcastBody(
  body: Record<string, unknown>,
): { input: BroadcastInput } | { error: string } {
  if (!isAlertSeverity(body.severity)) {
    return {
      error:
        "severity must be advisory, cyclone-warning, red-alert, or rumour-debunk.",
    };
  }

  const english = sanitizeString(body.english, BROADCAST_MAX_LENGTH);
  if (!english) {
    return { error: "english message body is required." };
  }

  const subject = sanitizeString(body.subject, 120);
  const region = sanitizeString(body.region, 80);
  const expiresAtRaw = sanitizeString(body.expiresAt, 40);

  if (expiresAtRaw) {
    const parsed = new Date(expiresAtRaw);
    if (Number.isNaN(parsed.getTime())) {
      return { error: "expiresAt must be a valid ISO-8601 timestamp." };
    }
  }

  return {
    input: {
      severity: body.severity,
      english,
      subject,
      region,
      expiresAt: expiresAtRaw,
    },
  };
}

function respondAuthError(res: ApiResponse, error: AdminAuthError): void {
  sendError(
    res,
    error.status,
    error.status === 403 ? "ADMIN_FORBIDDEN" : "ADMIN_UNAUTHORIZED",
    error.message,
  );
}

/**
 * GET /api/admin/broadcast
 * Returns the non-secret SNS configuration the confirmation dialog needs.
 *
 * POST /api/admin/broadcast
 * Protected admin broadcast. Fans an emergency advisory out to every SMS and
 * email subscriber and writes an audit record before responding.
 */
export default async function handler(
  req: ApiRequest,
  res: ApiResponse,
): Promise<void> {
  applyCors(req, res);
  if (handlePreflight(req, res)) return;

  let principal: AdminPrincipal;
  try {
    principal = requireAdmin(req);
  } catch (error) {
    if (error instanceof AdminAuthError) {
      respondAuthError(res, error);
      return;
    }
    sendUnexpectedError(res, error, "Admin authentication failed");
    return;
  }

  if (req.method === "GET") {
    try {
      const response: BroadcastConfigResponse = {
        success: true,
        config: getSnsPublicConfig(),
      };
      res.status(200).json(response);
    } catch (error) {
      if (error instanceof SnsServiceError) {
        sendError(res, error.status, error.code, error.message);
        return;
      }
      sendUnexpectedError(res, error, "Broadcast configuration lookup failed");
    }
    return;
  }

  if (req.method !== "POST") {
    methodNotAllowed(res, "GET or POST");
    return;
  }

  if (isRateLimited(req, "admin:broadcast", 20, 60_000)) {
    sendError(
      res,
      429,
      "RATE_LIMITED",
      "Too many broadcasts in the last minute. Pause before retrying.",
      { retryable: true },
    );
    return;
  }

  const body = parseJsonBody(req.body);
  if (!body) {
    sendError(
      res,
      400,
      "INVALID_BODY",
      "A JSON body with severity and english is required.",
    );
    return;
  }

  const parsed = parseBroadcastBody(body);
  if ("error" in parsed) {
    sendError(res, 400, "INVALID_BROADCAST", parsed.error);
    return;
  }

  const input = parsed.input;
  const alertId = randomUUID();
  const ip = clientIp(req);

  try {
    const result = await broadcastTopicAlert({
      severity: input.severity,
      english: input.english,
      ...(input.subject ? { subject: input.subject } : {}),
      ...(input.region ? { region: input.region } : {}),
      ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}),
      alertId,
    });

    const auditId = await recordAudit({
      action: "sns.disaster.broadcast",
      actor: principal.subject,
      actorRole: principal.role,
      actorMethod: principal.method,
      ip,
      outcome: "success",
      severity: input.severity,
      topicArn: result.topicArn,
      messageId: result.messageId,
      subject: result.subject,
      alertId,
      metadata: {
        characters: result.characters,
        region: input.region || null,
        expiresAt: input.expiresAt || null,
      },
    });

    const response: BroadcastResponse = {
      success: true,
      messageId: result.messageId,
      topicArn: result.topicArn,
      severity: result.severity,
      subject: result.subject,
      auditId,
      dispatchedAt: new Date().toISOString(),
    };

    res.status(202).json(response);
  } catch (error) {
    const code =
      error instanceof SnsServiceError ? error.code : "SNS_UNKNOWN_ERROR";

    await recordAudit({
      action: "sns.disaster.broadcast",
      actor: principal.subject,
      actorRole: principal.role,
      actorMethod: principal.method,
      ip,
      outcome: "failure",
      severity: input.severity,
      topicArn: process.env.AWS_SNS_ALERT_TOPIC_ARN,
      subject: input.subject || undefined,
      alertId,
      metadata: {
        errorCode: code,
        region: input.region || null,
        expiresAt: input.expiresAt || null,
      },
    });

    if (error instanceof SnsServiceError) {
      sendError(res, error.status, error.code, error.message, {
        retryable: error.retryable,
      });
      return;
    }
    sendUnexpectedError(res, error, "Disaster broadcast failed");
  }
}
