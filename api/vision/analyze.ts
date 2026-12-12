import {
  applyCors,
  handlePreflight,
  isRateLimited,
  methodNotAllowed,
  parseJsonBody,
  sendError,
  sendUnexpectedError,
  type ApiRequest,
  type ApiResponse,
} from "../_http.js";
import {
  VISION_ANALYSIS_PROMPT,
  extractJsonObject,
  normalizeVisionReport,
} from "../_visionReport.js";

const HF_ROUTER_URL = "https://router.huggingface.co/v1/chat/completions";
const DEFAULT_MODEL = "Qwen/Qwen3-VL-8B-Instruct";
const MAX_DATA_URL_LENGTH = 12 * 1024 * 1024;
const DATA_URL_PATTERN =
  /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/;
const HF_TIMEOUT_MS = 55_000;

function extractContent(data: unknown): string {
  if (!data || typeof data !== "object") return "";

  const choices = (data as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return "";

  const message = (choices[0] as { message?: unknown }).message;
  if (!message || typeof message !== "object") return "";

  const content = (message as { content?: unknown }).content;
  if (typeof content === "string") return content;

  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (
          part &&
          typeof part === "object" &&
          typeof (part as { text?: unknown }).text === "string"
        ) {
          return (part as { text: string }).text;
        }
        return "";
      })
      .join("");
  }

  return "";
}

/**
 * POST /api/vision/analyze
 *
 * Server-side vision proxy. Keeps the Hugging Face token off the client and
 * runs a vision-language model through the HF Inference Providers router.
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

  if (isRateLimited(req, "vision:analyze", 8, 10 * 60_000)) {
    sendError(
      res,
      429,
      "VISION_RATE_LIMITED",
      "Too many image analyses from this device. Please wait before retrying.",
      { retryable: true },
    );
    return;
  }

  const body = parseJsonBody(req.body);
  if (!body || typeof body.image !== "string") {
    sendError(
      res,
      400,
      "INVALID_IMAGE",
      "A base64 data URL in the image field is required.",
    );
    return;
  }

  const image = body.image;
  if (image.length > MAX_DATA_URL_LENGTH) {
    sendError(
      res,
      413,
      "VISION_IMAGE_TOO_LARGE",
      "The image is too large. Choose a smaller photo and try again.",
    );
    return;
  }

  if (!DATA_URL_PATTERN.test(image)) {
    sendError(
      res,
      400,
      "INVALID_IMAGE",
      "image must be a base64 data URL for JPEG, PNG, WebP, or GIF.",
    );
    return;
  }

  const token = process.env.HF_TOKEN || process.env.VITE_HF_TOKEN;
  if (!token) {
    sendError(
      res,
      500,
      "VISION_NOT_CONFIGURED",
      "HF_TOKEN is not configured. Create a Hugging Face token with the 'Make calls to Inference Providers' permission and set it in the server environment.",
    );
    return;
  }

  const model = process.env.HF_VISION_MODEL?.trim() || DEFAULT_MODEL;

  try {
    const hfResponse = await fetch(HF_ROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: image } },
              { type: "text", text: VISION_ANALYSIS_PROMPT },
            ],
          },
        ],
        max_tokens: 900,
        temperature: 0.1,
      }),
      signal: AbortSignal.timeout(HF_TIMEOUT_MS),
    });

    const raw = await hfResponse.text();

    if (!hfResponse.ok) {
      console.error(
        `[SUDARSHAN VISION] Hugging Face error ${hfResponse.status}:`,
        raw.slice(0, 500),
      );

      if (hfResponse.status === 401 || hfResponse.status === 403) {
        sendError(
          res,
          502,
          "VISION_TOKEN_PERMISSION",
          "The Hugging Face token cannot call Inference Providers. Create a fine-grained token with the 'Make calls to Inference Providers' permission at https://huggingface.co/settings/tokens and set HF_TOKEN in the server environment.",
        );
        return;
      }

      if (hfResponse.status === 404) {
        sendError(
          res,
          502,
          "VISION_MODEL_NOT_FOUND",
          `The vision model ${model} is not available to this Hugging Face account. Set HF_VISION_MODEL to an available vision model such as Qwen/Qwen3-VL-8B-Instruct.`,
        );
        return;
      }

      if (hfResponse.status === 429) {
        sendError(
          res,
          429,
          "VISION_PROVIDER_RATE_LIMITED",
          "The vision provider is rate limiting requests. Please retry shortly.",
          { retryable: true },
        );
        return;
      }

      if (hfResponse.status === 413) {
        sendError(
          res,
          413,
          "VISION_IMAGE_TOO_LARGE",
          "The vision provider rejected the image as too large. Choose a smaller photo.",
        );
        return;
      }

      sendError(
        res,
        502,
        "VISION_PROVIDER_ERROR",
        "The vision provider could not analyze the image. Please retry shortly.",
        { retryable: true },
      );
      return;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      console.error("[SUDARSHAN VISION] Provider returned non-JSON.");
      sendError(
        res,
        502,
        "VISION_INVALID_RESPONSE",
        "The vision provider returned an unreadable response. Please retry.",
        { retryable: true },
      );
      return;
    }

    const content = extractContent(payload);
    const report = normalizeVisionReport(extractJsonObject(content));

    if (!report) {
      console.error(
        "[SUDARSHAN VISION] Could not parse the model assessment:",
        content.slice(0, 500),
      );
      sendError(
        res,
        502,
        "VISION_INVALID_RESPONSE",
        "The vision model returned an unreadable assessment. Please retry with a clearer photo.",
        { retryable: true },
      );
      return;
    }

    res.status(200).json({
      success: true,
      model,
      report,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "AbortError" || error.name === "TimeoutError")
    ) {
      sendError(
        res,
        504,
        "VISION_TIMEOUT",
        "The vision provider took too long to respond. Please retry.",
        { retryable: true },
      );
      return;
    }

    sendUnexpectedError(res, error, "Vision analysis failed");
  }
}
