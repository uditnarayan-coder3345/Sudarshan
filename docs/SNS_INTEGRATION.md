# SUDARSHAN · AWS SNS Integration

This document covers the production setup for the SNS-backed alert pipeline used
by **SUDERSHAN** (`sudarshann.jo3.org`) and the separate **Admin Command
Dashboard**.

## What is wired

| File | Responsibility |
|---|---|
| `src/services/snsService.ts` | Typed SNS service: transactional SMS, subscriptions, topic broadcasts, GCM push |
| `src/types/alerts.ts` | Shared severity labels + request/response contracts (browser-safe) |
| `src/utils/smsSegments.ts` | GSM-7 / UCS-2 character and segment accounting |
| `api/alerts/subscribe.ts` | `POST /api/alerts/subscribe` |
| `api/alerts/sos.ts` | `POST /api/alerts/sos` (live SOS + Background Sync) |
| `api/alerts/im-safe.ts` | `POST /api/alerts/im-safe` |
| `api/_relay.ts` | Shared SOS / "I'm Safe" validation and SMS relay |
| `api/admin/broadcast.ts` | `GET` / `POST /api/admin/broadcast` |
| `api/_adminAuth.ts` | HS256 JWT / static-token admin verification |
| `api/_audit.ts` | Structured broadcast audit trail |
| `api/_http.ts` | CORS, rate limiting, body parsing, safe errors |
| `src/components/BroadcastModal.tsx` | Dark-and-gold admin broadcast dialog |
| `src/components/EmergencySOS.tsx` | Live SOS button → `/api/alerts/sos` |
| `src/hooks/useOfflineSync.ts` | Replays queued SOS alerts through `/api/alerts/sos` |

Flow:

```text
Citizen phone/email ──► POST /api/alerts/subscribe ──► SNS Subscribe
                                                           │
Admin dashboard ─────► POST /api/admin/broadcast ──► SNS Publish (topic)
                                                           │
                                           ┌───────────────┴───────────────┐
                                      SMS subscribers                Email subscribers

Live SOS button ─────► POST /api/alerts/sos ──► SNS Publish (phone, transactional)
Offline SOS queue ───► Background Sync ──────► POST /api/alerts/sos ──► SNS Publish (phone)
"I'm Safe" relay ────► POST /api/alerts/im-safe ──► SNS Publish (phone) + email relay
```

## 1. Environment variables

These are **server-only**. Never prefix them with `VITE_`; every `VITE_*` value
is bundled into the browser. The local `.env` already contains this block with
empty placeholders.

| Variable | Required | Purpose |
|---|---|---|
| `AWS_REGION` | Yes | `ap-south-1` for Mumbai |
| `AWS_ACCESS_KEY_ID` | Yes* | IAM access key for the SNS publisher |
| `AWS_SECRET_ACCESS_KEY` | Yes* | IAM secret key |
| `AWS_SESSION_TOKEN` | Optional | Only for temporary STS credentials |
| `AWS_SNS_ALERT_TOPIC_ARN` | Yes | Standard topic ARN for mass alerts |
| `AWS_SNS_SENDER_ID` | Optional | TRAI DLT sender ID, e.g. `SDRSHN` |
| `AWS_SNS_SMS_TYPE` | Optional | `Transactional` (default) or `Promotional` |
| `ADMIN_JWT_SECRET` | Yes** | HS256 secret used to verify admin JWTs |
| `ADMIN_JWT_ROLES` | Optional | Accepted roles, default `admin,service_role` |
| `ADMIN_API_TOKEN` | Optional | Static machine token for the Admin Dashboard |
| `ADMIN_ALLOWED_ORIGINS` | Optional | Comma-separated browser origins |
| `SNS_AUDIT_LOG_PATH` | Optional | JSONL audit file for local runs |

\* Omit both keys to use the standard AWS chain (IAM role, ECS task role,
Lambda execution role, `~/.aws` profile).

\** Not required when you only use `ADMIN_API_TOKEN`.

On Vercel, add the same names under **Project → Settings → Environment
Variables**. `.env` is never uploaded.

## 2. AWS setup

### 2.1 Create the standard topic

```bash
aws sns create-topic --name sudarshan-alerts --region ap-south-1
```

Copy the returned ARN into `AWS_SNS_ALERT_TOPIC_ARN`. The topic must be a
**standard** topic, not FIFO. The service rejects FIFO ARNs.

### 2.2 Enable SMS and the sender ID

In the SNS console open **Mobile → Text messaging (SMS)**:

1. Set the account spend limit.
2. Set the default SMS type to **Transactional**.
3. Set the default sender ID to `SDRSHN` (or your registered DLT sender ID).
4. Add the same value to `AWS_SNS_SENDER_ID`.

For India, TRAI DLT registration is mandatory before transactional SMS is
delivered to real subscribers. Register the principal entity, the sender ID,
and the message templates with your DLT operator. SNS forwards the sender ID
you configure; delivery still depends on DLT approval.

### 2.3 SMS sandbox and production access

New AWS accounts start in the SMS sandbox. Only **verified destination
numbers** receive SMS until production access is granted.

- Verify test numbers under **SNS → Mobile → Sandbox destination phone
  numbers**.
- Request production access from the same page.

The service pre-checks `GetSMSSandboxAccountStatus` and
`ListSMSSandboxPhoneNumbers` before publishing. An unverified recipient is
reported as `SNS_SANDBOX_UNVERIFIED` (HTTP 403) with a clear remediation
message, even when SNS would otherwise accept the Publish call and drop
delivery. Both `/api/alerts/sos` and `/api/alerts/im-safe` set
`sandboxRestricted: true` so the client can show the exact cause. If the
sandbox APIs are not permitted by IAM, the service falls back to the Publish
error mapping.

### 2.4 IAM policy

Attach a least-privilege policy to the IAM user or role. Replace the account
and topic with your values.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "TopicPublishAndSubscribe",
      "Effect": "Allow",
      "Action": ["sns:Publish", "sns:Subscribe"],
      "Resource": "arn:aws:sns:ap-south-1:123456789012:sudarshan-alerts"
    },
    {
      "Sid": "SmsAccountChecks",
      "Effect": "Allow",
      "Action": [
        "sns:CheckIfPhoneNumberIsOptedOut",
        "sns:GetSMSSandboxAccountStatus",
        "sns:ListSMSSandboxPhoneNumbers",
        "sns:GetSMSAttributes",
        "sns:SetSMSAttributes"
      ],
      "Resource": "*"
    },
    {
      "Sid": "PushEndpointPublish",
      "Effect": "Allow",
      "Action": "sns:Publish",
      "Resource": "arn:aws:sns:ap-south-1:123456789012:endpoint/GCM/sudarshan/*"
    }
  ]
}
```

### 2.5 Mobile push (optional)

1. Create an FCM project and obtain the server key/credentials.
2. In SNS create a **platform application** for `GCM` (SNS still uses the `GCM`
   protocol name for FCM).
3. Register each device token to get an endpoint ARN:
   `arn:aws:sns:ap-south-1:123456789012:endpoint/GCM/sudarshan/<id>`.
4. Store that ARN with the device record and call:

```ts
import { sendPushNotification } from "../src/services/snsService.ts";

await sendPushNotification(endpointArn, {
  title: "Cyclone update",
  body: "Offline shelter data refreshed. Open SUDARSHAN to sync.",
  data: { type: "offline_sync", region: "saurashtra" },
  priority: "high",
});
```

The service sends a JSON GCM payload with `MessageStructure: "json"` and a
`time_to_live`, so the sync trigger still arrives when the device reconnects.

## 3. Admin authentication

`POST /api/admin/broadcast` and `GET /api/admin/broadcast` accept either:

### Static token

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Put the output in `ADMIN_API_TOKEN`, then send:

```http
Authorization: Bearer <ADMIN_API_TOKEN>
```

`X-Admin-Token: <ADMIN_API_TOKEN>` also works.

### HS256 JWT

Set `ADMIN_JWT_SECRET` and issue a token with an accepted role:

```js
import { createHmac } from "node:crypto";

const b64url = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const header = b64url({ alg: "HS256", typ: "JWT" });
const payload = b64url({
  sub: "admin-123",
  role: "admin",
  exp: Math.floor(Date.now() / 1000) + 60 * 60,
});

const signature = createHmac("sha256", process.env.ADMIN_JWT_SECRET)
  .update(`${header}.${payload}`)
  .digest("base64url");

console.log(`${header}.${payload}.${signature}`);
```

The verifier checks the HS256 signature, `exp`/`nbf`, and one of:

- `payload.role` in `ADMIN_JWT_ROLES`
- `payload.app_metadata.role` in `ADMIN_JWT_ROLES`
- `payload.admin === true`

If you use Supabase JWTs, set `ADMIN_JWT_SECRET` to the Supabase JWT secret and
put `admin` in the user's `app_metadata.role`. A normal `role: authenticated`
token is rejected with `403 ADMIN_FORBIDDEN`.

Set `ADMIN_ALLOWED_ORIGINS` to the exact dashboard origins. When it is unset the
API defaults to `*`; browser credentials are not used, so the bearer token is
still required.

## 4. API reference

### `POST /api/alerts/subscribe` (public)

```bash
curl -X POST https://sudarshann.jo3.org/api/alerts/subscribe \
  -H "Content-Type: application/json" \
  -d '{"channel":"sms","endpoint":"+919876543210","locale":"en"}'
```

```json
{
  "success": true,
  "subscription": {
    "channel": "sms",
    "endpoint": "+919876543210",
    "subscriptionArn": "arn:aws:sns:ap-south-1:...:sudarshan-alerts:...",
    "pendingConfirmation": false,
    "locale": "en"
  }
}
```

Email subscriptions usually return `pendingConfirmation: true` until the
recipient clicks the SNS confirmation link.

### `POST /api/alerts/sos` (public, rate limited)

Used by the live SOS button and the Background Sync queue. The route checks
opt-out status for every phone number, then publishes a transactional SOS SMS
through SNS.

```bash
curl -X POST https://sudarshann.jo3.org/api/alerts/sos \
  -H "Content-Type: application/json" \
  -d '{
    "userName": "Ananya Rao",
    "status": "Trapped on the second floor, water rising.",
    "location": { "lat": 17.6868, "lng": 83.2185, "address": "MVP Colony, Visakhapatnam" },
    "timestamp": "2026-12-12T09:30:00.000Z",
    "contacts": [
      { "name": "Mother", "phone": "+919876543210" },
      { "name": "Brother", "phone": "9123456789", "email": "brother@example.com" }
    ],
    "nearbyDisasters": ["Cyclone Michaung · 42 km"]
  }'
```

```json
{
  "success": true,
  "kind": "sos",
  "requestId": "b0c4...",
  "sent": 2,
  "skipped": 0,
  "failed": 0,
  "sandboxRestricted": false,
  "results": [
    { "phoneNumber": "+919876543210", "status": "sent", "messageId": "..." }
  ]
}
```

The SOS SMS includes the sender name, the user's situation, GPS coordinates,
a Google Maps link, nearby hazards, and a reminder to call 112. The client
still sends email copies through the Google Apps Script relay.

`POST /api/alerts/im-safe` shares the same handler with `kind: "im-safe"` and
uses the "SUDARSHAN · I'M SAFE" message header.

### `POST /api/alerts/im-safe` (public, rate limited)

```bash
curl -X POST https://sudarshann.jo3.org/api/alerts/im-safe \
  -H "Content-Type: application/json" \
  -d '{
    "userName": "Ananya Rao",
    "status": "I am safe and at the shelter.",
    "location": { "lat": 17.6868, "lng": 83.2185, "address": "MVP Colony, Visakhapatnam" },
    "timestamp": "2026-12-12T09:30:00.000Z",
    "contacts": [
      { "name": "Mother", "phone": "+919876543210" },
      { "name": "Brother", "phone": "9123456789", "email": "brother@example.com" }
    ],
    "nearbyDisasters": ["Cyclone Michaung · 42 km"]
  }'
```

```json
{
  "success": true,
  "requestId": "b0c4...",
  "sent": 2,
  "skipped": 0,
  "failed": 0,
  "sandboxRestricted": false,
  "results": [
    { "phoneNumber": "+919876543210", "status": "sent", "messageId": "..." }
  ]
}
```

The route performs `CheckIfPhoneNumberIsOptedOutCommand` before every publish.
Opted-out recipients are reported as `skipped`, not `failed`.

### `GET /api/admin/broadcast` (admin)

Returns the non-secret SNS configuration the confirmation dialog displays:

```json
{
  "success": true,
  "config": {
    "region": "ap-south-1",
    "topicArn": "arn:aws:sns:ap-south-1:123456789012:sudarshan-alerts",
    "senderId": "SDRSHN",
    "smsType": "Transactional",
    "explicitCredentials": true
  }
}
```

### `POST /api/admin/broadcast` (admin)

```bash
curl -X POST https://sudarshann.jo3.org/api/admin/broadcast \
  -H "Authorization: Bearer $ADMIN_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "severity": "cyclone-warning",
    "english": "Cyclone Michaung is 180 km off the coast. Move to the nearest shelter now.",
    "region": "Saurashtra coast",
    "expiresAt": "2026-12-12T18:00:00.000Z"
  }'
```

```json
{
  "success": true,
  "messageId": "8f2c...",
  "topicArn": "arn:aws:sns:ap-south-1:123456789012:sudarshan-alerts",
  "severity": "cyclone-warning",
  "subject": "SUDARSHAN · Cyclone Warning",
  "auditId": "3d91...",
  "dispatchedAt": "2026-12-12T09:35:12.000Z"
}
```

Every attempt — success or failure — is written to the audit trail.

## 5. Admin broadcast UI

`src/components/BroadcastModal.tsx` is self-contained and can be mounted in the
Admin Command Dashboard:

```tsx
import { useState } from "react";
import BroadcastModal from "@/components/BroadcastModal";

export function CommandDashboard() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button onClick={() => setOpen(true)}>Open broadcast</button>
      <BroadcastModal
        open={open}
        onOpenChange={setOpen}
        adminToken={adminSession.jwt}
        onDispatched={(result) => console.log(result.auditId, result.messageId)}
      />
    </>
  );
}
```

If `adminToken` is omitted, the component reads `sudarshan_admin_token` or
`sudarshan_admin_jwt` from local/session storage. The topic ARN is resolved from
`GET /api/admin/broadcast` so operators never type it by hand.

Features:

- Severity: Advisory, Cyclone Warning, Red Alert / Evacuation, Rumour Debunk.
- Single English composer with live character and SMS-segment counters.
- Confirmation step with the resolved topic ARN and message preview.
- Delivery result with copyable `MessageId` and `auditId`.
- Fixed `#060508` / `#F5C351` theme, responsive down to narrow phone widths.

## 6. Error handling

| Code | HTTP | Meaning | Client action |
|---|---|---|---|
| `SNS_SANDBOX_UNVERIFIED` | 403 | Recipient is not verified in the SMS sandbox | Verify number or request production access |
| `PHONE_OPTED_OUT` | — | Recipient replied STOP; publish is skipped | Do not retry |
| `SNS_THROTTLED` | 429 | SNS rate limit | Retry with backoff |
| `SNS_UNAUTHORIZED` | 502 | IAM policy or credentials are wrong | Fix IAM, do not retry blindly |
| `SNS_INVALID_REQUEST` | 400 | SNS rejected the payload | Fix input |
| `INVALID_PHONE` | 400 | Not E.164 | Normalize input |
| `CONFIG_ERROR` | 500 | Missing `AWS_REGION` / topic ARN | Fix environment |
| `RATE_LIMITED` | 429 | App-level abuse guard | Back off |
| `ADMIN_UNAUTHORIZED` | 401 | Missing/expired token | Sign in again |
| `ADMIN_FORBIDDEN` | 403 | Token lacks admin role | Use an admin session |

Sandbox errors are surfaced without retry loops. The broadcast dialog shows the
exact remediation text.

## 7. SMS segments

| Encoding | Single segment | Concatenated segment |
|---|---|---|
| GSM-7 (English) | 160 units | 153 units |
| UCS-2 (non-GSM characters) | 70 units | 67 units |

English punctuation such as `^ { } \ [ ~ ] | €` counts as two GSM units.
Non-GSM characters use UCS-2. The combined broadcast is capped at 1,600
characters so SNS topic fan-out remains intact for every subscriber.

## 8. Local development

Node.js **22.18+** (or 23.6+) strips TypeScript types by default, which lets
`server.js` import the `.ts` API routes without a loader. Node 24 LTS is
recommended.

```bash
npm install
npm run dev
```

`server.js` loads `.env`, then exposes:

- `POST /api/alerts/subscribe`
- `POST /api/alerts/im-safe`
- `GET|POST /api/admin/broadcast`
- `POST /api/v1/sns/send` (legacy direct SMS)

The Vite dev server proxies `/api` to `http://localhost:3001`.

## 9. Vercel deployment

1. Add every variable from section 1 in the Vercel project settings.
2. Deploy normally; `api/**/*.ts` becomes Node serverless functions.
3. Keep `ADMIN_ALLOWED_ORIGINS` set to the public site and admin dashboard.
4. Ship the structured `[SUDARSHAN_AUDIT]` stdout line to your log drain; Vercel
   filesystems are read-only outside `/tmp`.
5. Complete the SMS production-access request before launch.

## 10. Twilio fallback for admin OTPs

The direct SMS operation is suitable as the primary OTP sender or as a fallback
when Twilio fails. Keep the fallback decision on retryable SNS failures only:

```ts
import {
  SnsServiceError,
  sendTransactionalSms,
} from "./src/services/snsService.ts";

export async function sendAdminOtp(phone: string, otp: string) {
  try {
    return await sendTransactionalSms(
      phone,
      `SUDARSHAN admin OTP ${otp}. Valid for 5 minutes. Never share this code.`,
    );
  } catch (error) {
    if (
      error instanceof SnsServiceError &&
      (error.retryable || error.code === "SNS_SANDBOX_UNVERIFIED")
    ) {
      return sendViaTwilio(phone, otp); // existing provider
    }
    throw error;
  }
}
```

An opted-out number returns `status: "skipped"` instead of throwing, so Do Not
Disturb preferences are preserved.

## 11. Security checklist

- Keep all AWS and admin values server-side; never use `VITE_` for them.
- Rotate access keys and `ADMIN_API_TOKEN` if they are ever exposed.
- Restrict the IAM policy to the exact topic and endpoint ARNs.
- Treat `/api/alerts/im-safe` as an SMS-spend endpoint: it is rate limited to 8
  batches per IP per 10 minutes, but monitor CloudWatch spend and add a
  challenge token if abuse appears.
- Audit records contain the admin subject, IP, severity, topic ARN, and
  `MessageId`; they intentionally exclude message bodies and phone numbers.
- Keep SNS CloudWatch delivery-failure alarms enabled and review them after
  every red-alert broadcast.
