import {
  CheckIfPhoneNumberIsOptedOutCommand,
  GetSMSSandboxAccountStatusCommand,
  ListSMSSandboxPhoneNumbersCommand,
  PublishCommand,
  SNSClient,
  SubscribeCommand,
  type MessageAttributeValue,
} from "@aws-sdk/client-sns";
import {
  ALERT_SEVERITY_META,
  type AlertSeverity,
  type SmsType,
  type SnsChannel,
} from "../types/alerts.js";
import {
  isValidE164,
  normalizePhoneNumber,
} from "../utils/phone.js";

export { isValidE164, normalizePhoneNumber };

// ---------------------------------------------------------------------------
// Constants and configuration
// ---------------------------------------------------------------------------

const EMAIL_PATTERN =
  /^[\w.!#$%&'*+/=?^`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const TOPIC_ARN_PATTERN =
  /^arn:aws:sns:[a-z0-9-]+:\d{12}:[A-Za-z0-9_-]+$/;
const TARGET_ARN_PATTERN =
  /^arn:aws:sns:[a-z0-9-]+:\d{12}:endpoint\/[A-Za-z0-9_./-]+$/;

export const SMS_MAX_LENGTH = 1600;
export const BROADCAST_MAX_LENGTH = 1600;
export const EMAIL_MAX_LENGTH = 254;

export type SnsErrorCode =
  | "CONFIG_ERROR"
  | "INVALID_PHONE"
  | "INVALID_ENDPOINT"
  | "INVALID_MESSAGE"
  | "INVALID_TOPIC"
  | "INVALID_TARGET_ARN"
  | "PHONE_OPTED_OUT"
  | "SNS_SANDBOX_UNVERIFIED"
  | "SNS_THROTTLED"
  | "SNS_UNAUTHORIZED"
  | "SNS_INVALID_REQUEST"
  | "SNS_PUBLISH_FAILED";

export class SnsServiceError extends Error {
  readonly code: SnsErrorCode;
  readonly status: number;
  readonly retryable: boolean;

  constructor(
    message: string,
    code: SnsErrorCode,
    status = 502,
    retryable = false,
  ) {
    super(message);
    this.name = "SnsServiceError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

export interface SnsEnvironmentConfig {
  region: string;
  topicArn: string;
  senderId?: string;
  smsType: SmsType;
  hasExplicitCredentials: boolean;
}

export interface SnsPublicConfig {
  region: string;
  topicArn: string;
  senderId: string | null;
  smsType: SmsType;
  explicitCredentials: boolean;
}

function readEnv(name: string): string | undefined {
  const value = process.env[name];
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function requireRegion(): string {
  const region = readEnv("AWS_REGION");
  if (!region) {
    throw new SnsServiceError(
      "AWS_REGION is not configured on the server.",
      "CONFIG_ERROR",
      500,
    );
  }
  return region;
}

function requireTopicArn(): string {
  const topicArn = readEnv("AWS_SNS_ALERT_TOPIC_ARN");
  if (!topicArn) {
    throw new SnsServiceError(
      "AWS_SNS_ALERT_TOPIC_ARN is not configured on the server.",
      "CONFIG_ERROR",
      500,
    );
  }
  if (topicArn.endsWith(".fifo") || !TOPIC_ARN_PATTERN.test(topicArn)) {
    throw new SnsServiceError(
      "AWS_SNS_ALERT_TOPIC_ARN must be a standard SNS topic ARN, for example arn:aws:sns:ap-south-1:123456789012:sudarshan-alerts.",
      "INVALID_TOPIC",
      500,
    );
  }
  return topicArn;
}

function readSmsType(): SmsType {
  return readEnv("AWS_SNS_SMS_TYPE") === "Promotional"
    ? "Promotional"
    : "Transactional";
}

export function getSnsEnvironmentConfig(): SnsEnvironmentConfig {
  return {
    region: requireRegion(),
    topicArn: requireTopicArn(),
    senderId: readEnv("AWS_SNS_SENDER_ID"),
    smsType: readSmsType(),
    hasExplicitCredentials: Boolean(
      readEnv("AWS_ACCESS_KEY_ID") && readEnv("AWS_SECRET_ACCESS_KEY"),
    ),
  };
}

/**
 * Safe configuration view for the authenticated admin broadcast dialog. The
 * topic ARN is not a secret, but it is still only exposed behind admin auth.
 */
export function getSnsPublicConfig(): SnsPublicConfig {
  const config = getSnsEnvironmentConfig();
  return {
    region: config.region,
    topicArn: config.topicArn,
    senderId: config.senderId ?? null,
    smsType: config.smsType,
    explicitCredentials: config.hasExplicitCredentials,
  };
}

// ---------------------------------------------------------------------------
// Client + helpers
// ---------------------------------------------------------------------------

let cachedClient: SNSClient | undefined;
let cachedClientRegion: string | undefined;

function getClient(region: string): SNSClient {
  if (!cachedClient || cachedClientRegion !== region) {
    const accessKeyId = readEnv("AWS_ACCESS_KEY_ID");
    const secretAccessKey = readEnv("AWS_SECRET_ACCESS_KEY");
    const sessionToken = readEnv("AWS_SESSION_TOKEN");

    if (Boolean(accessKeyId) !== Boolean(secretAccessKey)) {
      throw new SnsServiceError(
        "AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY must be configured together, or both omitted to use an IAM role.",
        "CONFIG_ERROR",
        500,
      );
    }

    cachedClient = new SNSClient({
      region,
      maxAttempts: 3,
      ...(accessKeyId && secretAccessKey
        ? {
            credentials: {
              accessKeyId,
              secretAccessKey,
              ...(sessionToken ? { sessionToken } : {}),
            },
          }
        : {}),
    });
    cachedClientRegion = region;
  }

  return cachedClient;
}

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email);
}

interface SandboxState {
  isInSandbox: boolean;
  verifiedNumbers: Set<string>;
  fetchedAt: number;
}

const SANDBOX_CACHE_MS = 5 * 60_000;
let cachedSandbox: SandboxState | undefined;

/**
 * AWS SNS can accept a Publish call for an unverified number while the account
 * is in the SMS sandbox, then drop delivery. Checking the sandbox allowlist
 * first lets SOS report the restriction honestly instead of a false "sent".
 * If the sandbox APIs are not permitted, fall through to Publish so the real
 * SNS error is still mapped.
 */
async function assertSandboxRecipient(
  client: SNSClient,
  phoneNumber: string,
): Promise<void> {
  try {
    const now = Date.now();

    if (!cachedSandbox || now - cachedSandbox.fetchedAt > SANDBOX_CACHE_MS) {
      const status = await client.send(
        new GetSMSSandboxAccountStatusCommand({}),
      );

      if (status.IsInSandbox !== true) {
        cachedSandbox = {
          isInSandbox: false,
          verifiedNumbers: new Set(),
          fetchedAt: now,
        };
        return;
      }

      const list = await client.send(
        new ListSMSSandboxPhoneNumbersCommand({}),
      );
      const verifiedNumbers = new Set(
        (list.PhoneNumbers ?? [])
          .filter(
            (entry) =>
              entry.Status === "Verified" &&
              typeof entry.PhoneNumber === "string",
          )
          .map((entry) => entry.PhoneNumber as string),
      );

      cachedSandbox = {
        isInSandbox: true,
        verifiedNumbers,
        fetchedAt: now,
      };
    }

    if (
      cachedSandbox.isInSandbox &&
      !cachedSandbox.verifiedNumbers.has(phoneNumber)
    ) {
      throw new SnsServiceError(
        "AWS SNS SMS sandbox blocked this recipient. Verify the number under SNS > Mobile > Sandbox destination phone numbers, or request production access for the account.",
        "SNS_SANDBOX_UNVERIFIED",
        403,
        false,
      );
    }
  } catch (error) {
    if (error instanceof SnsServiceError) throw error;
    console.warn(
      "[SUDARSHAN SNS] Sandbox pre-check unavailable; falling back to the Publish error.",
      error,
    );
  }
}

function stringAttribute(value: string): MessageAttributeValue {
  return { DataType: "String", StringValue: value };
}

function mapSnsError(error: unknown, action: string): SnsServiceError {
  if (error instanceof SnsServiceError) return error;

  const candidate = error as {
    name?: string;
    message?: string;
    $metadata?: { httpStatusCode?: number };
  };
  const name = candidate.name ?? "";
  const rawMessage = candidate.message ?? "AWS SNS request failed.";
  const message = rawMessage.toLowerCase();

  if (
    name === "PhoneNumberNotVerified" ||
    message.includes("unverified") ||
    message.includes("not verified") ||
    message.includes("sandbox")
  ) {
    return new SnsServiceError(
      "AWS SNS SMS sandbox rejected this recipient. Verify the number under SNS > Mobile > Sandbox destination phone numbers, or request production access for the account.",
      "SNS_SANDBOX_UNVERIFIED",
      403,
      false,
    );
  }

  if (
    name === "Throttling" ||
    name === "ThrottlingException" ||
    name === "TooManyRequestsException" ||
    candidate.$metadata?.httpStatusCode === 429 ||
    message.includes("throttl")
  ) {
    return new SnsServiceError(
      "AWS SNS is throttling requests. Retry with exponential backoff.",
      "SNS_THROTTLED",
      429,
      true,
    );
  }

  if (
    name === "AuthorizationError" ||
    name === "AccessDenied" ||
    name === "AccessDeniedException" ||
    name === "NotAuthorized" ||
    message.includes("not authorized") ||
    message.includes("access denied")
  ) {
    return new SnsServiceError(
      "AWS SNS denied the request. Check the IAM policy for sns:Publish, sns:Subscribe, and sns:CheckIfPhoneNumberIsOptedOut.",
      "SNS_UNAUTHORIZED",
      502,
      false,
    );
  }

  if (
    name === "InvalidParameter" ||
    name === "InvalidParameterException" ||
    name === "ValidationException" ||
    name === "InvalidParameterValue"
  ) {
    return new SnsServiceError(
      `AWS SNS rejected the ${action} request: ${rawMessage}`,
      "SNS_INVALID_REQUEST",
      400,
      false,
    );
  }

  return new SnsServiceError(
    `AWS SNS could not ${action}. Please retry shortly.`,
    "SNS_PUBLISH_FAILED",
    502,
    true,
  );
}

// ---------------------------------------------------------------------------
// 1. Direct transactional SMS (OTP + "I'm Safe" relays)
// ---------------------------------------------------------------------------

export interface SendTransactionalSmsOptions {
  smsType?: SmsType;
  senderId?: string;
  /** Set to false only for providers that already performed an opt-out check. */
  checkOptOut?: boolean;
}

export interface SmsDeliveryResult {
  status: "sent" | "skipped";
  phoneNumber: string;
  messageId: string | null;
  optedOut: boolean;
  smsType: SmsType;
}

/**
 * Publishes a direct transactional SMS to an E.164 number. Used for admin 2FA
 * OTPs (primary or Twilio fallback) and citizen "I'm Safe" family relays.
 */
export async function sendTransactionalSms(
  phoneNumber: string,
  message: string,
  options: SendTransactionalSmsOptions = {},
): Promise<SmsDeliveryResult> {
  const region = requireRegion();
  const normalized = normalizePhoneNumber(phoneNumber);

  if (!isValidE164(normalized)) {
    throw new SnsServiceError(
      "phoneNumber must use E.164 format, for example +919876543210.",
      "INVALID_PHONE",
      400,
    );
  }

  const trimmed = message.trim();
  if (!trimmed) {
    throw new SnsServiceError(
      "message is required.",
      "INVALID_MESSAGE",
      400,
    );
  }
  if (trimmed.length > SMS_MAX_LENGTH) {
    throw new SnsServiceError(
      `message must be ${SMS_MAX_LENGTH} characters or fewer.`,
      "INVALID_MESSAGE",
      400,
    );
  }

  const smsType = options.smsType ?? readSmsType();
  const senderId = options.senderId ?? readEnv("AWS_SNS_SENDER_ID");
  const client = getClient(region);

  await assertSandboxRecipient(client, normalized);

  if (options.checkOptOut !== false) {
    try {
      const optOut = await client.send(
        new CheckIfPhoneNumberIsOptedOutCommand({ phoneNumber: normalized }),
      );

      if (optOut.isOptedOut === true) {
        return {
          status: "skipped",
          phoneNumber: normalized,
          messageId: null,
          optedOut: true,
          smsType,
        };
      }
    } catch (error) {
      throw mapSnsError(error, "check the opt-out status");
    }
  }

  const attributes: Record<string, MessageAttributeValue> = {
    "AWS.SNS.SMS.SMSType": stringAttribute(smsType),
  };
  if (senderId) {
    attributes["AWS.SNS.SMS.SenderID"] = stringAttribute(senderId);
  }

  try {
    const response = await client.send(
      new PublishCommand({
        PhoneNumber: normalized,
        Message: trimmed,
        MessageAttributes: attributes,
      }),
    );

    return {
      status: "sent",
      phoneNumber: normalized,
      messageId: response.MessageId ?? null,
      optedOut: false,
      smsType,
    };
  } catch (error) {
    throw mapSnsError(error, "publish the transactional SMS");
  }
}

// ---------------------------------------------------------------------------
// 2. Citizen alert subscription
// ---------------------------------------------------------------------------

export interface SubscribeToAlertsInput {
  channel: SnsChannel;
  endpoint: string;
  locale?: "en";
}

export interface SubscriptionResult {
  channel: SnsChannel;
  endpoint: string;
  subscriptionArn: string | null;
  pendingConfirmation: boolean;
  locale: string | null;
}

/**
 * Subscribes a citizen phone number or email address to the regional alert
 * topic. SNS automatically fans topic publishes out to every subscriber.
 */
export async function subscribeToAlerts(
  input: SubscribeToAlertsInput,
): Promise<SubscriptionResult> {
  const region = requireRegion();
  const topicArn = requireTopicArn();

  if (input.channel !== "sms" && input.channel !== "email") {
    throw new SnsServiceError(
      "channel must be either 'sms' or 'email'.",
      "INVALID_ENDPOINT",
      400,
    );
  }

  const endpoint =
    input.channel === "sms"
      ? normalizePhoneNumber(input.endpoint)
      : input.endpoint.trim().toLowerCase();

  if (input.channel === "sms" && !isValidE164(endpoint)) {
    throw new SnsServiceError(
      "A valid E.164 phone number is required for SMS subscriptions.",
      "INVALID_PHONE",
      400,
    );
  }
  if (input.channel === "email" && !isValidEmail(endpoint)) {
    throw new SnsServiceError(
      "A valid email address is required for email subscriptions.",
      "INVALID_ENDPOINT",
      400,
    );
  }
  if (endpoint.length > EMAIL_MAX_LENGTH) {
    throw new SnsServiceError(
      "endpoint is too long.",
      "INVALID_ENDPOINT",
      400,
    );
  }

  try {
    const response = await getClient(region).send(
      new SubscribeCommand({
        TopicArn: topicArn,
        Protocol: input.channel,
        Endpoint: endpoint,
        ReturnSubscriptionArn: true,
      }),
    );

    const subscriptionArn = response.SubscriptionArn ?? null;
    const pendingConfirmation =
      !subscriptionArn ||
      subscriptionArn.toLowerCase().startsWith("pending");

    return {
      channel: input.channel,
      endpoint,
      subscriptionArn,
      pendingConfirmation,
      locale: input.locale ?? null,
    };
  } catch (error) {
    throw mapSnsError(error, "create the alert subscription");
  }
}

// ---------------------------------------------------------------------------
// 3. Admin mass disaster broadcast
// ---------------------------------------------------------------------------

export interface BroadcastDisasterAlertInput {
  severity: AlertSeverity;
  english: string;
  subject?: string;
  alertId?: string;
  region?: string;
  expiresAt?: string;
}

export interface BroadcastResult {
  messageId: string | null;
  topicArn: string;
  severity: AlertSeverity;
  subject: string;
  characters: number;
}

function sanitizeSubject(raw: string): string {
  const ascii = raw
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return (ascii || "SUDARSHAN disaster alert").slice(0, 99);
}

function composeBroadcastMessage(input: BroadcastDisasterAlertInput): string {
  const severity = ALERT_SEVERITY_META[input.severity];
  const english = input.english.trim();

  const parts = [
    `[SUDARSHAN · ${severity.smsTag.en}]`,
    english,
    input.region ? `Region: ${input.region.trim()}` : "",
    input.expiresAt ? `Valid until: ${input.expiresAt}` : "",
    "Emergency: 112 · SUDARSHAN",
  ];

  return parts.filter((part) => part.length > 0).join("\n\n");
}

/**
 * Publishes a disaster advisory to the alert topic. SNS fans the message out
 * simultaneously to every SMS and email subscriber of the topic.
 */
export async function broadcastDisasterAlert(
  input: BroadcastDisasterAlertInput,
): Promise<BroadcastResult> {
  const config = getSnsEnvironmentConfig();
  const severity = ALERT_SEVERITY_META[input.severity];

  if (!severity) {
    throw new SnsServiceError(
      "severity is not a recognised SUDARSHAN alert level.",
      "INVALID_MESSAGE",
      400,
    );
  }

  const english = input.english.trim();
  if (!english) {
    throw new SnsServiceError(
      "english message body is required.",
      "INVALID_MESSAGE",
      400,
    );
  }

  const message = composeBroadcastMessage(input);
  if (message.length > BROADCAST_MAX_LENGTH) {
    throw new SnsServiceError(
      `The combined broadcast must be ${BROADCAST_MAX_LENGTH} characters or fewer so every SMS subscriber receives it intact.`,
      "INVALID_MESSAGE",
      400,
    );
  }

  const subject = sanitizeSubject(
    input.subject?.trim() ||
      `SUDARSHAN · ${severity.label.en}`,
  );

  const attributes: Record<string, MessageAttributeValue> = {
    severity: stringAttribute(input.severity),
    source: stringAttribute("sudarshan"),
    language: stringAttribute("en"),
  };
  if (input.alertId) {
    attributes.alertId = stringAttribute(input.alertId);
  }

  try {
    const response = await getClient(config.region).send(
      new PublishCommand({
        TopicArn: config.topicArn,
        Subject: subject,
        Message: message,
        MessageAttributes: attributes,
      }),
    );

    return {
      messageId: response.MessageId ?? null,
      topicArn: config.topicArn,
      severity: input.severity,
      subject,
      characters: message.length,
    };
  } catch (error) {
    throw mapSnsError(error, "broadcast the disaster alert");
  }
}

/** Alias used by the admin broadcast route for readability. */
export const broadcastTopicAlert = broadcastDisasterAlert;

// ---------------------------------------------------------------------------
// 4. Mobile push notifications (FCM through SNS)
// ---------------------------------------------------------------------------

export interface PushNotificationPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
  imageUrl?: string;
  sound?: string;
  collapseKey?: string;
  priority?: "normal" | "high";
  ttlSeconds?: number;
}

export interface PushNotificationResult {
  messageId: string | null;
  targetArn: string;
}

/**
 * Publishes a JSON GCM payload to a registered device endpoint ARN. Used to
 * trigger pre-disaster offline data sync on installed PWAs and mobile apps.
 */
export async function sendPushNotification(
  targetArn: string,
  payload: PushNotificationPayload,
): Promise<PushNotificationResult> {
  const region = requireRegion();

  if (!TARGET_ARN_PATTERN.test(targetArn)) {
    throw new SnsServiceError(
      "targetArn must be an SNS platform endpoint ARN, for example arn:aws:sns:ap-south-1:123456789012:endpoint/GCM/sudarshan/abc123.",
      "INVALID_TARGET_ARN",
      400,
    );
  }

  const title = payload.title.trim();
  const body = payload.body.trim();
  if (!title || !body) {
    throw new SnsServiceError(
      "Push notifications require a non-empty title and body.",
      "INVALID_MESSAGE",
      400,
    );
  }

  const gcm: Record<string, unknown> = {
    notification: {
      title,
      body,
      ...(payload.imageUrl ? { image: payload.imageUrl } : {}),
      ...(payload.sound ? { sound: payload.sound } : {}),
    },
    ...(payload.data ? { data: payload.data } : {}),
    ...(payload.collapseKey ? { collapse_key: payload.collapseKey } : {}),
    ...(payload.priority ? { priority: payload.priority } : {}),
    ...(payload.ttlSeconds
      ? { time_to_live: Math.max(0, Math.floor(payload.ttlSeconds)) }
      : {}),
  };

  try {
    const response = await getClient(region).send(
      new PublishCommand({
        TargetArn: targetArn,
        Message: JSON.stringify({ GCM: JSON.stringify(gcm) }),
        MessageStructure: "json",
      }),
    );

    return {
      messageId: response.MessageId ?? null,
      targetArn,
    };
  } catch (error) {
    throw mapSnsError(error, "publish the push notification");
  }
}
