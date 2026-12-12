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
  normalizePhoneNumber,
  sendTransactionalSms,
} from "../src/services/snsService.js";
import type { SmsType } from "../src/types/alerts.js";

interface RecipientResult {
  phone: string;
  status: "sent" | "skipped" | "failed";
  messageId: string | null;
  error?: string;
  code?: string;
}

function parseSmsType(value: unknown): SmsType | undefined {
  if (value === "Promotional" || value === "Transactional") return value;
  return undefined;
}

/**
 * POST /api/sns
 *
 * Multi-recipient transactional SMS relay used by the "I'm Safe" button and
 * the Background Sync outbox. Accepts either `phone` or `phones`.
 */
export default async function handler(
  req: ApiRequest,
  res: ApiResponse,
): Promise<void> {
  applyCors(req, res);
  if (handlePreflight(req, res)) return;

  if (req.method !== "POST") {
    methodNotAllowed(res, "POST");
    return;
  }

  if (isRateLimited(req, "sns:send", 6, 10 * 60_000)) {
    sendError(
      res,
      429,
      "RATE_LIMITED",
      "Too many SMS batches from this device. Please wait before retrying.",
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
      "A JSON body with phone or phones and message is required.",
    );
    return;
  }

  const message =
    typeof body.message === "string" ? body.message.trim() : "";
  if (!message) {
    sendError(res, 400, "MESSAGE_REQUIRED", "message is required.");
    return;
  }
  if (message.length > 1600) {
    sendError(
      res,
      400,
      "MESSAGE_TOO_LONG",
      "message must be 1600 characters or fewer.",
    );
    return;
  }

  const rawPhones: string[] = [];
  if (typeof body.phone === "string") rawPhones.push(body.phone);
  if (Array.isArray(body.phones)) {
    for (const phone of body.phones) {
      if (typeof phone === "string") rawPhones.push(phone);
    }
  }

  const phones = Array.from(
    new Set(
      rawPhones
        .map((phone) => normalizePhoneNumber(phone))
        .filter((phone) => phone.length > 0),
    ),
  );

  if (phones.length === 0) {
    sendError(
      res,
      400,
      "INVALID_PHONE",
      "Provide a phone number in E.164 format, for example +919876543210.",
    );
    return;
  }
  if (phones.length > 10) {
    sendError(
      res,
      400,
      "TOO_MANY_RECIPIENTS",
      "A maximum of 10 recipients can be reached in one batch.",
    );
    return;
  }

  const smsType = parseSmsType(body.smsType);
  const results: RecipientResult[] = [];
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const phone of phones) {
    try {
      const delivery = await sendTransactionalSms(phone, message, {
        smsType,
      });

      if (delivery.status === "sent") {
        sent += 1;
        results.push({
          phone: delivery.phoneNumber,
          status: "sent",
          messageId: delivery.messageId,
        });
      } else {
        skipped += 1;
        results.push({
          phone: delivery.phoneNumber,
          status: "skipped",
          messageId: null,
          error: "The recipient opted out of SMS alerts.",
          code: "PHONE_OPTED_OUT",
        });
      }
    } catch (error) {
      if (error instanceof SnsServiceError) {
        if (error.code === "CONFIG_ERROR") {
          sendError(res, error.status, error.code, error.message);
          return;
        }
        failed += 1;
        results.push({
          phone,
          status: "failed",
          messageId: null,
          error: error.message,
          code: error.code,
        });
      } else {
        failed += 1;
        console.error("[SUDARSHAN SNS] SMS relay failed", error);
        results.push({
          phone,
          status: "failed",
          messageId: null,
          error: "The SMS relay failed. Please retry shortly.",
          code: "SNS_UNKNOWN_ERROR",
        });
      }
    }
  }

  const firstResult = results[0];

  res.status(200).json({
    success: failed === 0 && sent > 0,
    sent,
    skipped,
    failed,
    results,
    ...(sent === 0 && firstResult
      ? {
          error: {
            code: firstResult.code ?? "SMS_RELAY_FAILED",
            message:
              firstResult.error ??
              "No SMS could be delivered to the supplied numbers.",
          },
        }
      : {}),
  });
}
