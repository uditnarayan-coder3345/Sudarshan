# SUDARSHAN · Image Analyzer (Vision)

## What was broken

The analyzer called Groq directly with
`meta-llama/llama-4-scout-17b-16e-instruct`. That model is no longer available
to the configured Groq key (`model_not_found`); the account's model list now
contains only text and audio models. The supplementary Hugging Face ViT path
also failed because the legacy `api-inference.huggingface.co` endpoint is gone.

## Current architecture

```text
Browser
  └─ downscale to 1280 px JPEG
       └─ POST /api/vision/analyze          (same-origin, no key exposed)
            └─ Hugging Face Inference Providers router
                 └─ Qwen/Qwen3-VL-8B-Instruct
                      └─ structured JSON damage report
```

Files:

| File | Responsibility |
|---|---|
| `src/components/DisasterImageAnalyzer.tsx` | Upload, client-side resize, result UI |
| `api/vision/analyze.ts` | Server-side vision proxy + error mapping |
| `api/_visionReport.ts` | Prompt, JSON extraction, report normalization |
| `vercel.json` | 60-second max duration for the vision function |

The Hugging Face token stays server-side. The browser never sees it.

## Setup

### 1. Give the Hugging Face token Inference Providers access

Your current token is fine-grained and only has `repo.content.read`, which
cannot call Inference Providers.

1. Open <https://huggingface.co/settings/tokens>.
2. Edit the existing token (or create a new fine-grained token).
3. Add the permission **Make calls to Inference Providers**.
4. Copy the token value.

### 2. Add it to the server environment

In `.env`:

```dotenv
HF_TOKEN="hf_..."
HF_VISION_MODEL="Qwen/Qwen3-VL-8B-Instruct"
```

On Vercel, add the same names under **Project → Settings → Environment
Variables**, then redeploy. `HF_TOKEN` is server-only. Do not prefix it with
`VITE_`.

`HF_VISION_MODEL` is optional. Other models available through the router
include `Qwen/Qwen3-VL-30B-A3B-Instruct` and
`Qwen/Qwen2.5-VL-72B-Instruct`; they cost more and respond more slowly.

### 3. Restart

```bash
npm run dev
```

Then open **Dashboard → Image Analyzer** and upload a photo.

## API

### `POST /api/vision/analyze`

Request:

```json
{
  "image": "data:image/jpeg;base64,..."
}
```

The client resizes images to a maximum dimension of 1280 px and re-encodes them
as JPEG at 0.85 quality. The route accepts JPEG, PNG, WebP, and GIF data URLs up
to 12 MB. Rate limit: 8 requests per IP per 10 minutes.

Success (HTTP 200):

```json
{
  "success": true,
  "model": "Qwen/Qwen3-VL-8B-Instruct",
  "report": {
    "severity": "severe",
    "confidence": 0.93,
    "disaster_type": "flood",
    "description": "Floodwater covers the street and reaches the ground-floor windows.",
    "details": [
      { "label": "flooded roadway", "score": 0.95 },
      { "label": "submerged vehicles", "score": 0.88 }
    ],
    "recommendations": [
      "Move to higher ground immediately.",
      "Avoid walking or driving through floodwater.",
      "Call 112 if lives are at risk."
    ]
  }
}
```

## Error codes

| Code | HTTP | Meaning | Action |
|---|---|---|---|
| `VISION_TOKEN_PERMISSION` | 502 | Token cannot call Inference Providers | Add the permission and update `HF_TOKEN` |
| `VISION_MODEL_NOT_FOUND` | 502 | Model not available to the account | Set `HF_VISION_MODEL` to an available model |
| `VISION_NOT_CONFIGURED` | 500 | `HF_TOKEN` missing | Add it to the server environment |
| `VISION_RATE_LIMITED` | 429 | App-level limit | Wait and retry |
| `VISION_PROVIDER_RATE_LIMITED` | 429 | Hugging Face throttled the request | Retry shortly |
| `VISION_IMAGE_TOO_LARGE` | 413 | Payload over 12 MB or provider rejection | Use a smaller photo |
| `VISION_TIMEOUT` | 504 | Provider took over 55 seconds | Retry |
| `VISION_INVALID_RESPONSE` | 502 | Model returned unreadable JSON | Retry with a clearer photo |
| `VISION_PROVIDER_ERROR` | 502 | Other provider failure | Retry shortly |

All error responses use the shape:

```json
{
  "success": false,
  "error": {
    "code": "VISION_TOKEN_PERMISSION",
    "message": "…",
    "retryable": false
  }
}
```

## Privacy and limits

- The resized image is sent to Hugging Face Inference Providers for analysis.
  SUDARSHAN does not store it.
- The server does not log image bytes or the token.
- The route is rate limited and bounded by a 55-second upstream timeout.
- AI output is advisory. For emergencies, call **112**.
- The Copilot chat's image attachment still uses the old Groq vision model; it
  can be migrated to this same route later.
