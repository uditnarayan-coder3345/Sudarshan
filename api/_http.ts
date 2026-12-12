import type { SnsApiErrorBody } from "../src/types/alerts.js";

export interface ApiRequest {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
  end(): void;
}

const RATE_BUCKETS = new Map<string, { start: number; count: number }>();

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseJsonBody(
  body: unknown,
): Record<string, unknown> | null {
  if (body == null) return null;

  if (typeof body === "string") {
    try {
      const parsed: unknown = JSON.parse(body);
      return isRecord(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  return isRecord(body) ? body : null;
}

export function sanitizeString(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return [...value]
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0;
      if (code === 9 || code === 10 || code === 13) return true;
      if (code === 127) return false;
      if (code >= 128 && code <= 159) return false;
      return code >= 32;
    })
    .join("")
    .trim()
    .slice(0, maxLength);
}

export function readHeader(
  headers: ApiRequest["headers"],
  name: string,
): string | undefined {
  const value = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0];
  return typeof value === "string" ? value : undefined;
}

export function clientIp(req: ApiRequest): string {
  const forwarded = readHeader(req.headers, "x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.socket?.remoteAddress || "unknown";
}

export function isRateLimited(
  req: ApiRequest,
  namespace: string,
  maxRequests: number,
  windowMs: number,
): boolean {
  const key = `${namespace}:${clientIp(req)}`;
  const now = Date.now();
  const bucket = RATE_BUCKETS.get(key);

  if (!bucket || now - bucket.start > windowMs) {
    RATE_BUCKETS.set(key, { start: now, count: 1 });
    return false;
  }

  bucket.count += 1;
  return bucket.count > maxRequests;
}

export function applyCors(req: ApiRequest, res: ApiResponse): void {
  const configured = (process.env.ADMIN_ALLOWED_ORIGINS || "*")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const requestOrigin = readHeader(req.headers, "origin");

  const allowOrigin =
    configured.includes("*") || configured.length === 0
      ? "*"
      : requestOrigin && configured.includes(requestOrigin)
        ? requestOrigin
        : configured[0];

  res.setHeader("Access-Control-Allow-Origin", allowOrigin);
  res.setHeader("Vary", "Origin");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, OPTIONS",
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Admin-Token",
  );
  res.setHeader("Access-Control-Max-Age", "86400");
}

export function handlePreflight(
  req: ApiRequest,
  res: ApiResponse,
): boolean {
  applyCors(req, res);
  if (req.method !== "OPTIONS") return false;
  res.status(204).end();
  return true;
}

export function sendError(
  res: ApiResponse,
  status: number,
  code: string,
  message: string,
  options: { retryable?: boolean; details?: unknown } = {},
): void {
  const body: { success: false; error: SnsApiErrorBody } = {
    success: false,
    error: {
      code,
      message,
      retryable: options.retryable ?? false,
      ...(options.details === undefined ? {} : { details: options.details }),
    },
  };
  res.status(status).json(body);
}

export function sendUnexpectedError(
  res: ApiResponse,
  error: unknown,
  context: string,
): void {
  console.error(`[SUDARSHAN SNS] ${context}`, error);
  sendError(
    res,
    502,
    "SNS_UNKNOWN_ERROR",
    "The notification service could not complete the request. Please retry shortly.",
    { retryable: true },
  );
}

export function methodNotAllowed(res: ApiResponse, allowed: string): void {
  sendError(
    res,
    405,
    "METHOD_NOT_ALLOWED",
    `Use ${allowed} for this endpoint.`,
  );
}
