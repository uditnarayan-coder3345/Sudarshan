# SUDARSHAN · Preparedness, Panic & Community Recovery

This document covers the seven features added to the dashboard, their offline
storage, and the Supabase/SNS setup they need.

## Feature map

| Feature | Code | Where it appears |
|---|---|---|
| Go-bag checklist + medicine expiry | `src/components/preparedness/GoBagMedicineManager.tsx` | Preparedness tab |
| Farmer / fisher / cattle checklists | `src/components/preparedness/LivelihoodChecklists.tsx` | Preparedness tab |
| Panic mode | `src/components/emergency/PanicMode.tsx` | Floating “Panic Mode” trigger |
| “I’m Safe” SMS | `src/components/emergency/ImSafeSmsButton.tsx` | SOS bar on the map + panic mode |
| Missing & found board | `src/components/recovery/MissingFoundBoard.tsx` | Community Recovery tab |
| Hazard pin reporter | `src/components/recovery/HazardPinReporter.tsx` | Community Recovery tab + Live Heatmap pins |
| Relief needs board | `src/components/recovery/ReliefNeedsBoard.tsx` | Community Recovery tab |

Supporting files:

- `src/utils/offlineDisasterStore.ts` — IndexedDB state + sync outbox.
- `src/services/emergencyContactsService.ts` — anonymous Supabase contact sync.
- `src/utils/voiceGuidance.ts` — English speech synthesis for panic guidance.
- `src/utils/imageCompression.ts` — client-side photo compression.
- `src/hooks/useHazardMapLayer.ts` — Leaflet hazard markers.
- `src/data/preparedness.ts` — checklist content.
- `api/sns.ts` — multi-recipient SNS relay.

## Offline-first storage

IndexedDB database: `sudarshan-disaster-offline` (version 1).

| Store | Contents |
|---|---|
| `gobag_items` | Go-bag completion state |
| `gobag_medicines` | Medicine name, dosage, quantity, expiry, notes |
| `livelihood_checklists` | Farmer / fisher / cattle completion state |
| `offline_sync_outbox` | Queued missing/found reports, hazards, relief requests, “I’m Safe” SMS payloads, and status updates |
| `recovery_cache` | Last-known recovery records for offline viewing |

`startOutboxAutoFlush()` is called from `src/main.tsx`. It flushes on the
`window` `online` event and once at app start. Inserts go to Supabase when
online; failed inserts and status changes stay in the outbox and retry on the
next reconnect. “I’m Safe” SMS payloads flush through `POST /api/sns`.

The browser Notification API is used for medicines expiring within 30 days
when permission has been granted. Use the **Enable reminders** button in the
medicine panel to request permission.

## Emergency contacts

Emergency contacts are stored privately in `public.emergency_contacts`, scoped
to an anonymous Supabase user through RLS (`auth.uid() = user_id`). The app
signs in anonymously on startup, merges local contacts with the remote list,
and flushes pending deletions.

Setup:

1. Apply `supabase/migrations/sudarshan_emergency_contacts.sql` to the project
   used by `VITE_SUPABASE_URL`.
2. Enable **Authentication → Providers → Anonymous sign-ins** in Supabase.
3. For local Supabase, `supabase/config.toml` already sets
   `enable_anonymous_sign_ins = true`.

If anonymous auth is unavailable, contacts remain on the device and the dialog
shows “Saved on this device”. Pending deletions are tracked in
`emergencyContactsPendingDeletes` and retried on the next successful sync.

## Supabase migration

Apply:

```bash
supabase db push
```

Or paste both migration files into the Supabase SQL editor:

- `supabase/migrations/sudarshan_recovery_boards.sql`
- `supabase/migrations/sudarshan_emergency_contacts.sql`

The recovery migration creates:

- `public.missing_persons`
- `public.hazard_reports`
- `public.relief_requests`

The recovery tables have RLS enabled, public `select`/`insert` policies, and a
public update policy restricted by column grants to the `status` column only.
Indexes cover status, type/category and `created_at`.

The contacts migration creates `public.emergency_contacts` with owner-only RLS
(`auth.uid() = user_id`) for select, insert, update and delete. It is not
publicly readable.

If the migrations are not applied, the UI still works locally through
IndexedDB; online inserts fall back to the outbox and the boards read the cache.

## SNS multi-recipient relay

`POST /api/sns` accepts:

```json
{
  "phones": ["+919876543210", "+919123456789"],
  "message": "SUDARSHAN · I'M SAFE\nName: …\nMap: https://maps.google.com/?q=…",
  "smsType": "Transactional"
}
```

`phone` (singular) is also accepted. At most 10 unique E.164 recipients are
allowed per batch. Every recipient is individually checked for SMS opt-out and
sandbox verification before publishing. Response:

```json
{
  "success": true,
  "sent": 2,
  "skipped": 0,
  "failed": 0,
  "results": [
    { "phone": "+919876543210", "status": "sent", "messageId": "…" }
  ]
}
```

Failures include a structured `error` and `code`. If SMS cannot be dispatched,
the browser queues the message in `offline_sync_outbox` and retries; when
offline, the “I’m Safe” button opens the native `sms:` composer instead.

The old `api/sns.js` and `api/_sns.js` helpers were replaced by `api/sns.ts`.
`server.js` still serves both `/api/sns` and the legacy
`/api/v1/sns/send` alias, with a 15 MB JSON body limit for compressed photos.

## Voice guidance

`src/utils/voiceGuidance.ts` uses `window.speechSynthesis` with an English
voice (`en-IN` preferred) for the panic-mode instructions. There are no audio
files or network requests. The browser's default English voice is used when no
`en-IN` voice is installed.

## Privacy and moderation

- Photos are compressed to a maximum 800 px JPEG (quality 0.75) and stored as
  a data URL in `photo_url`. For production scale, move photos to Supabase
  Storage and keep only the object URL in the row.
- The recovery tables use public insert policies. Add rate limiting, a
  moderation queue, or authenticated inserts before opening the board to a
  large public audience.
- SNS remains subject to the AWS SMS sandbox until a number is verified or
  production access is approved. India production delivery also needs DLT
  registration and `AWS_SNS_SENDER_ID`.

## Validation

```bash
npm run lint
npx tsc -b
npm run test
npm run build
```
