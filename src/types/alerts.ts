// Shared alert vocabulary for the public SUDARSHAN site, the admin command
// dashboard, and the server-side SNS service. This module must stay free of
// Node-only imports so it can be bundled into the browser.

export type AlertSeverity =
  | "advisory"
  | "cyclone-warning"
  | "red-alert"
  | "rumour-debunk";

export interface AlertSeverityMeta {
  id: AlertSeverity;
  label: { en: string };
  smsTag: { en: string };
  description: { en: string };
  accent: string;
  accentSoft: string;
}

export const ALERT_SEVERITY_META: Record<AlertSeverity, AlertSeverityMeta> = {
  advisory: {
    id: "advisory",
    label: { en: "Advisory" },
    smsTag: { en: "ADVISORY" },
    description: {
      en: "Situational guidance. No immediate action required.",
    },
    accent: "#F5C351",
    accentSoft: "rgba(245, 195, 81, 0.16)",
  },
  "cyclone-warning": {
    id: "cyclone-warning",
    label: { en: "Cyclone Warning" },
    smsTag: { en: "CYCLONE WARNING" },
    description: {
      en: "Cyclone countdown and shelter capacity updates.",
    },
    accent: "#FB923C",
    accentSoft: "rgba(251, 146, 60, 0.16)",
  },
  "red-alert": {
    id: "red-alert",
    label: { en: "Red Alert / Evacuation" },
    smsTag: { en: "RED ALERT" },
    description: {
      en: "Immediate danger. Evacuate or move to high ground now.",
    },
    accent: "#EF4444",
    accentSoft: "rgba(239, 68, 68, 0.16)",
  },
  "rumour-debunk": {
    id: "rumour-debunk",
    label: { en: "Rumour Debunk" },
    smsTag: { en: "VERIFIED UPDATE" },
    description: {
      en: "Verified rumour check from trusted authorities.",
    },
    accent: "#2DD4BF",
    accentSoft: "rgba(45, 212, 191, 0.16)",
  },
};

export const ALERT_SEVERITIES: AlertSeverity[] = [
  "advisory",
  "cyclone-warning",
  "red-alert",
  "rumour-debunk",
];

export function isAlertSeverity(value: unknown): value is AlertSeverity {
  return (
    value === "advisory" ||
    value === "cyclone-warning" ||
    value === "red-alert" ||
    value === "rumour-debunk"
  );
}

export type SnsChannel = "sms" | "email";
export type SmsType = "Transactional" | "Promotional";

export interface SnsApiErrorBody {
  code: string;
  message: string;
  retryable: boolean;
  details?: unknown;
}

export interface AlertSubscriptionRequest {
  channel: SnsChannel;
  endpoint: string;
  locale?: "en";
}

export interface AlertSubscriptionResponse {
  success: true;
  subscription: {
    channel: SnsChannel;
    endpoint: string;
    subscriptionArn: string | null;
    pendingConfirmation: boolean;
    locale: string | null;
  };
}

export interface ImSafeContact {
  name: string;
  phone?: string;
  email?: string;
}

export interface ImSafeRequest {
  userName: string;
  location: {
    lat: number;
    lng: number;
    address?: string;
  };
  timestamp: string;
  status?: string;
  contacts: ImSafeContact[];
  nearbyDisasters?: string[];
}

export interface ImSafeDelivery {
  phoneNumber: string;
  status: "sent" | "skipped" | "failed";
  messageId: string | null;
  reason?: string;
}

export interface ImSafeResponse {
  success: boolean;
  requestId: string;
  sent: number;
  skipped: number;
  failed: number;
  sandboxRestricted: boolean;
  results: ImSafeDelivery[];
}

export type RelayKind = "sos" | "im-safe";

export interface RelayResponse {
  success: boolean;
  kind: RelayKind;
  requestId: string;
  sent: number;
  skipped: number;
  failed: number;
  sandboxRestricted: boolean;
  results: ImSafeDelivery[];
}

export interface BroadcastRequest {
  severity: AlertSeverity;
  english: string;
  subject?: string;
  region?: string;
  expiresAt?: string;
}

export interface BroadcastResponse {
  success: true;
  messageId: string | null;
  topicArn: string;
  severity: AlertSeverity;
  subject: string;
  auditId: string;
  dispatchedAt: string;
}

export interface BroadcastConfigResponse {
  success: true;
  config: {
    region: string;
    topicArn: string;
    senderId: string | null;
    smsType: SmsType;
    explicitCredentials: boolean;
  };
}
