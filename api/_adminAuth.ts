import { createHmac, timingSafeEqual } from "node:crypto";
import type { ApiRequest } from "./_http.ts";
import { readHeader } from "./_http.ts";

export interface AdminPrincipal {
  subject: string;
  role: string;
  method: "jwt" | "static-token";
}

export class AdminAuthError extends Error {
  readonly status: number;

  constructor(message: string, status = 401) {
    super(message);
    this.name = "AdminAuthError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, "utf8");
  const rightBuffer = Buffer.from(right, "utf8");
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}

function decodeBase64Url(value: string): Buffer {
  return Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

function allowedRoles(): string[] {
  return (process.env.ADMIN_JWT_ROLES || "admin,service_role")
    .split(",")
    .map((role) => role.trim())
    .filter(Boolean);
}

function verifyHs256Jwt(token: string, secret: string): AdminPrincipal {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new AdminAuthError("Admin token is malformed.", 401);
  }

  const [headerPart, payloadPart, signaturePart] = parts;
  let header: unknown;
  let payload: unknown;

  try {
    header = JSON.parse(decodeBase64Url(headerPart).toString("utf8"));
    payload = JSON.parse(decodeBase64Url(payloadPart).toString("utf8"));
  } catch {
    throw new AdminAuthError("Admin token is malformed.", 401);
  }

  if (!isRecord(header) || header.alg !== "HS256") {
    throw new AdminAuthError("Admin token must use HS256.", 401);
  }
  if (!isRecord(payload)) {
    throw new AdminAuthError("Admin token payload is malformed.", 401);
  }

  const expectedSignature = createHmac("sha256", secret)
    .update(`${headerPart}.${payloadPart}`)
    .digest();
  const providedSignature = decodeBase64Url(signaturePart);

  if (
    expectedSignature.length !== providedSignature.length ||
    !timingSafeEqual(expectedSignature, providedSignature)
  ) {
    throw new AdminAuthError("Admin token signature is invalid.", 401);
  }

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp === "number" && payload.exp <= now) {
    throw new AdminAuthError("Admin session has expired. Sign in again.", 401);
  }
  if (typeof payload.nbf === "number" && payload.nbf > now) {
    throw new AdminAuthError("Admin session is not active yet.", 401);
  }

  const role = typeof payload.role === "string" ? payload.role : "";
  const appRole =
    isRecord(payload.app_metadata) &&
    typeof payload.app_metadata.role === "string"
      ? payload.app_metadata.role
      : "";
  const isExplicitAdmin = payload.admin === true;
  const roles = allowedRoles();

  if (
    !isExplicitAdmin &&
    !roles.includes(role) &&
    !roles.includes(appRole)
  ) {
    throw new AdminAuthError(
      "This session does not carry an admin role.",
      403,
    );
  }

  return {
    subject:
      typeof payload.sub === "string" ? payload.sub : "admin-session",
    role: role || appRole || "admin",
    method: "jwt",
  };
}

/**
 * Accepts either:
 *  - `Authorization: Bearer <HS256 JWT>` signed with ADMIN_JWT_SECRET
 *  - `Authorization: Bearer <ADMIN_API_TOKEN>` or `X-Admin-Token` for machine
 *    callers such as the separate Admin Command Dashboard.
 */
export function requireAdmin(req: ApiRequest): AdminPrincipal {
  const authorization = readHeader(req.headers, "authorization");
  const bearer = authorization?.toLowerCase().startsWith("bearer ")
    ? authorization.slice(7).trim()
    : "";
  const token = bearer || readHeader(req.headers, "x-admin-token") || "";

  if (!token) {
    throw new AdminAuthError(
      "An admin bearer token is required.",
      401,
    );
  }

  const staticToken = process.env.ADMIN_API_TOKEN;
  if (staticToken && safeEqual(token, staticToken)) {
    return {
      subject: "admin-api-token",
      role: "admin",
      method: "static-token",
    };
  }

  const secret = process.env.ADMIN_JWT_SECRET;
  if (!secret) {
    throw new AdminAuthError(
      "ADMIN_JWT_SECRET is not configured on the server.",
      500,
    );
  }

  return verifyHs256Jwt(token, secret);
}
