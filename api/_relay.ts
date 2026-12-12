import { randomUUID } from "node:crypto";
import {
  applyCors,
  handlePreflight,
  isRateLimited,
  methodNotAllowed,
  parseJsonBody,
  sendError,
  type ApiRequest,
  type ApiResponse,
} from "./_http.js";
import {
  SnsServiceError,
  sendTransactionalSms,
} from "../src/services/snsService.js";
import {
  buildRelayMessage,
  parseRelayPayload,
} from "./_relayPayload.js";
import type {
  ImSafeDelivery,
  RelayKind,
  RelayResponse,
} from "../src/types/alerts.js";

const RELAY_COPY: Record<
  RelayKind,
  { routeLabel: string; rateLimitMessage: string }
> = {
  sos: {
    routeLabel: "SOS relay",
    rateLimitMessage:
      "Too many SOS relays from this device. Please wait before retrying.",
  },
  "im-safe": {
    routeLabel: "I'm Safe relay",
    rateLimitMessage:
      "Too many safety relays from this device. Please wait before retrying.",
  },
};

/**
 * Shared handler for the two citizen SMS relays:
 *  - POST /api/alerts/sos       (live SOS button + Background Sync queue)
 *  - POST /api/alerts/im-safe   ("I'm Safe" family relay)
 *
 * Every phone contact is checked for SMS opt-out before publishing. Emails
 * remain on the client's existing relay path.
 */
export async function handleRelay(
  req: ApiRequest,
  res: ApiResponse,
  kind: RelayKind,
): Promise<void> {
  applyCors(req, res);
  if (handlePreflight(req, res)) return;

  if (req.method !== "POST") {
    methodNotAllowed(res, "POST");
    return;
  }

  const copy = RELAY_COPY[kind];

  if (isRateLimited(req, `alerts:${kind}`, 8, 10 * 60_000)) {
    sendError(res, 429, "RATE_LIMITED", copy.rateLimitMessage, {
      retryable: true,
    });
    return;
  }

  const body = parseJsonBody(req.body);
  if (!body) {
    sendError(
      res,
      400,
      "INVALID_BODY",
      "A JSON body with userName, location, timestamp, and contacts is required.",
    );
    return;
  }

  const parsed = parseRelayPayload(body, kind);
  if ("error" in parsed) {
    sendError(res, 400, "INVALID_PAYLOAD", parsed.error);
    return;
  }

  const payload = parsed.payload;
  const requestId = randomUUID();

  if (payload.contacts.length === 0) {
    const emptyResponse: RelayResponse = {
      success: true,
      kind,
      requestId,
      sent: 0,
      skipped: 0,
      failed: 0,
      sandboxRestricted: false,
      results: [],
    };
    res.status(200).json(emptyResponse);
    return;
  }

  const message = buildRelayMessage(payload);
  const results: ImSafeDelivery[] = [];
  let sent = 0;
  let skipped = 0;
  let failed = 0;
  let sandboxRestricted = false;

  for (const contact of payload.contacts) {
    try {
      const delivery = await sendTransactionalSms(contact.phone, message);
      if (delivery.status === "sent") {
        sent += 1;
        results.push({
          phoneNumber: delivery.phoneNumber,
          status: "sent",
          messageId: delivery.messageId,
        });
      } else {
        skipped += 1;
        results.push({
          phoneNumber: delivery.phoneNumber,
          status: "skipped",
          messageId: null,
          reason: "The recipient opted out of SMS alerts.",
        });
      }
    } catch (error) {
      if (error instanceof SnsServiceError) {
        if (error.code === "CONFIG_ERROR") {
          sendError(res, error.status, error.code, error.message);
          return;
        }
        failed += 1;
        if (error.code === "SNS_SANDBOX_UNVERIFIED") {
          sandboxRestricted = true;
        }
        results.push({
          phoneNumber: contact.phone,
          status: "failed",
          messageId: null,
          reason: error.message,
        });
      } else {
        failed += 1;
        console.error(`[SUDARSHAN SNS] ${copy.routeLabel} failed`, error);
        results.push({
          phoneNumber: contact.phone,
          status: "failed",
          messageId: null,
          reason: "The SMS relay failed. The alert remains queued for retry.",
        });
      }
    }
  }

  const response: RelayResponse = {
    success: failed === 0,
    kind,
    requestId,
    sent,
    skipped,
    failed,
    sandboxRestricted,
    results,
  };

  res.status(200).json(response);
}
