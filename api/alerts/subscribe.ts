import {
  applyCors,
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
  SnsServiceError,
  subscribeToAlerts,
} from "../../src/services/snsService.js";
import type {
  AlertSubscriptionResponse,
  SnsChannel,
} from "../../src/types/alerts.js";

/**
 * POST /api/alerts/subscribe
 *
 * Public endpoint. Registers a citizen phone number (sms) or email address to
 * the regional SNS alert topic so they receive every subsequent fan-out.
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

  if (isRateLimited(req, "alerts:subscribe", 20, 10 * 60_000)) {
    sendError(
      res,
      429,
      "RATE_LIMITED",
      "Too many subscription attempts. Please try again later.",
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
      "A JSON body with channel and endpoint is required.",
    );
    return;
  }

  const channel = body.channel;
  if (channel !== "sms" && channel !== "email") {
    sendError(
      res,
      400,
      "INVALID_CHANNEL",
      "channel must be either 'sms' or 'email'.",
    );
    return;
  }

  const endpoint = sanitizeString(body.endpoint, 320);
  if (!endpoint) {
    sendError(
      res,
      400,
      "ENDPOINT_REQUIRED",
      "endpoint must be a phone number in E.164 format or an email address.",
    );
    return;
  }

  const rawLocale = body.locale;
  const locale = rawLocale === "en" ? "en" : undefined;

  try {
    const subscription = await subscribeToAlerts({
      channel: channel as SnsChannel,
      endpoint,
      locale,
    });

    const response: AlertSubscriptionResponse = {
      success: true,
      subscription,
    };
    res.status(201).json(response);
  } catch (error) {
    if (error instanceof SnsServiceError) {
      sendError(res, error.status, error.code, error.message, {
        retryable: error.retryable,
      });
      return;
    }
    sendUnexpectedError(res, error, "Alert subscription failed");
  }
}
