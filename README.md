<p align="center">
  <img src="https://img.shields.io/badge/status-active_development-orange?style=for-the-badge" alt="Status" />
  <img src="https://img.shields.io/badge/React_18-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/TensorFlow.js-FF6F00?style=for-the-badge&logo=tensorflow&logoColor=white" alt="TensorFlow" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Supabase-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind" />
  <img src="https://img.shields.io/badge/PWA-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white" alt="PWA" />
</p>

<h1 align="center">☸️ Sudarshan</h1>
<h3 align="center">Chakra-Inspired Disaster Command Centre</h3>

<p align="center">
  <em>A real-time, AI-driven command centre for predicting, detecting, and managing natural disasters — with <b>Saarthi</b>, its multilingual AI copilot.</em>
</p>

---

> ## 🚧 Project Status: Active Development
>
> This project is **under active development** and is **not production-ready**. APIs, schemas, model files, and UI are subject to change without notice. Expect rough edges, incomplete features, and breaking changes between commits. Do not rely on this for real-world emergency decisions.

---

## 🌟 Overview

**Sudarshan** is a disaster intelligence platform built for India that aggregates real-time environmental data — floods, cyclones, weather, and air quality — and turns it into actionable intelligence through a multi-factorial risk engine. It runs neural-network inference entirely in the browser, renders highly localized GIS maps with authentic Indian political boundaries, ships a voice-and-text AI copilot (**Saarthi**), and stays useful when the network doesn't.

> **Why Sudarshan?** Named for the chakra of Lord Jagannath, it turns fragmented, reactive warning systems into one disciplined command centre that keeps working when the network doesn't.

> 📚 For the complete project reference—architecture, repository structure, integrations, ML training, offline behavior, deployment, testing, and security—see [Project Documentation](docs/PROJECT_DOCUMENTATION.md).

---

## ✨ Features

The dashboard exposes twelve focused modules, reachable from the sidebar or command palette:

<table>
<tr>
<td width="50%">

### 🗺️ Live Heatmap & GIS
- Real-time disaster visualization on Leaflet maps
- Google Maps tiles with `gl=IN` for accurate Indian boundaries
- Programmatic dark-mode via CSS filter matrix
- Offline tile caching via IndexedDB

</td>
<td width="50%">

### 🧠 Neural Prediction Engine
- **Flood prediction** — TF.js dense NN (96.0% accuracy, 0.99 AUC-ROC)
- Hybrid safety overrides from IMD rainfall thresholds and elevation
- All inference runs client-side for privacy

</td>
</tr>
<tr>
<td width="50%">

### ⚡ Early Warning System
- Multi-source alert aggregation (GDACS, Open-Meteo, IMD RSS)
- Four severity tiers (`advisory` → `watch` → `warning` → `emergency`); `watch` alerts are counted in the header but kept out of the alert card list
- Trend badges: each refresh compares an alert type's severity with the previous refresh and marks it **Rising** or **Easing** (`src/utils/alertTrend.ts`)
- Push notifications for critical alerts
- PDF report export with one click

</td>
<td width="50%">

### 🤖 Saarthi AI Copilot
- Context-aware assistant powered by Groq `qwen/qwen3.8-27b`
- **Text & voice modes** — Web Speech recognition + TTS with auto-listen back-and-forth
- **Six languages** — English, हिन्दी, தமிழ், తెలుగు, मराठी, বাংলা
- Live weather/AQI injection so answers use real data, never guesses
- Inline directions to the nearest matching facility

</td>
</tr>
<tr>
<td width="50%">

### 📷 AI Image Analyzer
- Upload or camera-capture a photo of damage
- Groq **Llama 4 Scout** vision returns severity (`none` → `catastrophic`), disaster type, observations, and recommendations
- Supplementary Hugging Face ViT classification when `VITE_HF_TOKEN` is set

</td>
<td width="50%">

### 🏥 Emergency Services Map
- Dynamic 25 km radius facility scan (hospitals, police, fire, shelters)
- Overpass QL queries with multi-mirror fallback and 30-min cache
- One-tap navigation to the nearest facility
- Real-time distance calculation

</td>
</tr>
<tr>
<td width="50%">

### 🎯 Preparedness & Drills
- **Preparedness Hub** — household checklists per hazard, go-bag tracker, emergency contacts, medical profile
- **Drill Zone** — timed, scenario-based practice (flood, cyclone, heatwave, wildfire) with scoring and best-run ranking
- Everything persists locally so plans survive offline

</td>
<td width="50%">

### 🤝 Volunteer & Resource Hub
- Register as a volunteer with skills and contact
- Post and claim resources (vehicles, food, water, medical, other)
- Availability states (`available` / `in-use` / `needed`)
- Inputs sanitized and rate-limited client-side

</td>
</tr>
<tr>
<td width="50%">

### 📱 Offline-First PWA
- Installable Progressive Web App via `vite-plugin-pwa`
- IndexedDB caching for maps, alerts, weather, and facilities
- **Offline SOS** with device sensors and queue-and-sync
- Seamless online/offline transitions

</td>
<td width="50%">

### 🔔 Alert History & Command Palette
- Persistent notification history of past alerts
- `⌘K` / `Ctrl+K` command palette for fast navigation
- Multilingual UI (English + हिन्दी)

</td>
</tr>
</table>

---

## 🏗️ Architecture

The platform uses a modular **Client → Edge/Server → Database** architecture. The frontend aggregates data concurrently from multiple environmental feeds and runs ML inference client-side to minimize latency. LLM calls are proxied through an edge/server layer so the Groq key never has to reach the browser for the text path.

```
┌──────────────────────────────────────────────────────────────────────────┐
│                        🖥️  PRESENTATION LAYER                          │
│                                                                          │
│  ┌────────────────┐  ┌──────────────────┐  ┌───────────────────────┐   │
│  │ React Dashboard│  │ Leaflet GIS Maps │  │ Saarthi Copilot        │   │
│  │ (Vite + TS)    │  │ (Google gl=IN)   │  │ (Text + Voice + Vision)│   │
│  └───────┬────────┘  └────────┬─────────┘  └───────────┬───────────┘   │
└──────────┼────────────────────┼────────────────────────┼────────────────┘
           │                    │                        │
┌──────────┼────────────────────┼────────────────────────┼────────────────┐
│          ▼                    ▼                        ▼                │
│  ┌──────────────────────────────────────┐  ┌───────────────────────┐   │
│  │  Client-Side Parallel Fetcher        │  │ Supabase Edge Funcs   │   │
│  │  (Bulk REST Aggregation)             │  │ (Deno + rate limit)   │   │
│  └────────┬─────────────────────────────┘  └───────────┬───────────┘   │
│           │        🌐 CONNECTIVITY / AI LAYER           │               │
└───────────┼─────────────────────────────────────────────┼──────────────┘
            │                                             │
┌───────────┼─────────────────────────────────────────────┼──────────────┐
│           ▼                                             ▼              │
│  ┌──────────────────┐  ┌─────────────────┐  ┌──────────────────────┐  │
│  │ Multi-Factor Risk│  │ Early Warning   │  │ Groq LLM             │  │
│  │ Matrix Engine    │  │ Pattern Engine  │  │ (Edge / Express /    │  │
│  │ (+ TF.js models) │  │ (IMD + GDACS)   │  │  Vercel proxy)       │  │
│  └──────────────────┘  └─────────────────┘  └──────────────────────┘  │
│                    ⚙️  CORE ENGINES                                    │
└───────────┼─────────────────────────────────────────────┼──────────────┘
            │                                             │
┌───────────┼─────────────────────────────────────────────┼──────────────┐
│           ▼                                             ▼              │
│  ┌──────────────────────────┐         ┌────────────────────────────┐  │
│  │  PostgreSQL (Supabase)   │         │  IndexedDB (Offline Cache) │  │
│  │  Alert history / sync    │         │  Tiles + Alerts + Weather  │  │
│  └──────────────────────────┘         └────────────────────────────┘  │
│                        💾 DATA LAYER                                   │
└───────────┼────────────────────────────────────────────────────────────┘
            │
┌───────────┼────────────────────────────────────────────────────────────┐
│           ▼                                                            │
│  ┌─────────┐ ┌──────────────┐ ┌──────────────┐                         │
│  │ GDACS   │ │ Open-Meteo   │ │ IMD RSS      │                         │
│  │ Alerts  │ │ Weather + AQI│ │ Cyclone warn │                         │
│  └─────────┘ └──────────────┘ └──────────────┘                         │
│  ┌───────────┐ ┌─────────┐ ┌──────────────┐                           │
│  │ Overpass  │ │Nominatim│ │ BigDataCloud │                           │
│  │ Facilities│ │ Geocode │ │ Reverse geo  │                           │
│  └───────────┘ └─────────┘ └──────────────┘                           │
│                     🌍 LIVE SENSOR FEEDS                               │
└────────────────────────────────────────────────────────────────────────┘
```

### Deployment topology

- **Frontend** — React SPA served from Vercel (`dist/`).
- **Local dev backend** — `server.js` (Express, port `3001`) proxies Groq chat requests and is the `/api` Vite proxy target.
- **Production backend** — `api/chat.js`, a Vercel Serverless Function providing the same `/api/chat` contract.
- **Supabase Edge Functions** (Deno) — `v1-copilot-chat`, `v1-early-alerts`, `v1-generate-ai-brief`, `v1-nearby`, `v1-send-emergency-alert`, `v1-weather`.

The copilot tries the `v1-copilot-chat` edge function first and transparently falls back to the `/api/chat` proxy (Express locally, Vercel in production).

---

## 🧠 Neural Prediction Engine

The system uses **client-side neural inference** to provide accurate, privacy-preserving disaster predictions directly in the browser. Models are trained in Python/Keras, exported to TensorFlow.js, and served from `public/ml-models/`.

### Models

| Model | Framework | Training Data | Metrics | Purpose |
|-------|-----------|---------------|---------|---------|
| **Flood Prediction NN** | TensorFlow.js | 2,500 Indian weather samples | 96.0% accuracy · 0.99 AUC-ROC | 10 features (24/48/72h rainfall, humidity, pressure, wind, monsoon & coastal flags) → flood probability |
| **SOS / Image Analysis** | Groq + HF | Llama 4 Scout (vision), optional ViT | Zero-Shot | Damage severity, disaster type, recommendations |

The flood network uses the `Dense(32→16→8)→Sigmoid` architecture with dropout. On top of raw inference, **hybrid safety overrides** apply IMD "heavy rain" (100/200 mm) thresholds and elevation modulation, so extreme conditions are never under-reported.

### Inference Pipeline

```
Live Sensor Data → Feature Normalization → Neural Execution (WebGL/WASM) → Visual Deployment
       │                    │                        │                            │
  Open-Meteo,          Same scalers             model.predict()             Heatmaps &
  weather feeds        from Python              via TF.js                alert markers
                       training phase
```

Retrain end-to-end with `ml/`:

```bash
cd ml
pip install -r requirements.txt
python generate_flood_dataset.py
python train_flood_model.py
python export_to_tfjs.py   # writes public/ml-models/*
```

---

## 💻 Tech Stack

<table>
<tr>
<td valign="top" width="25%">

### Machine Learning
- **TensorFlow.js** — Browser neural networks
- **Transformers.js** — Local NLP pipelines
- **Hugging Face Inference** — ViT image classification
- **Python / Keras** — Training & dataset generation

</td>
<td valign="top" width="25%">

### Frontend
- **React 18 + Vite** — PWA-ready SPA
- **TypeScript** — Type-safe ML integration
- **Tailwind CSS + shadcn/Radix UI** — Glassmorphism UI
- **Leaflet** — Interactive GIS mapping
- **Recharts** — Data visualization
- **TanStack Query** — Data fetching

</td>
<td valign="top" width="25%">

### Backend & AI
- **Groq** — Qwen 3.8 27B (chat) + Llama 4 Scout (vision, if available on the key)
- **Express** — Local dev proxy (`server.js`)
- **Vercel Functions** — Production chat proxy (`api/chat.js`)
- **Supabase Edge Functions** — Deno serverless endpoints

</td>
<td valign="top" width="25%">

### Data & Infra
- **Supabase** — PostgreSQL + auth
- **IndexedDB** — Offline caching
- **Open-Meteo** — Weather + air quality
- **GDACS / IMD** — Alerts & cyclone warnings
- **Overpass / Nominatim / BigDataCloud** — OSM facilities & geocoding

</td>
</tr>
</table>

---

## 🚀 Getting Started

> Development is ongoing — treat the setup below as a moving target.

### Prerequisites

- **Node.js** ≥ 18
- **npm** (or `yarn` / `bun`)
- A [Supabase](https://supabase.com) project (for edge functions & alert history)
- A [Groq](https://console.groq.com) API key (for Saarthi)

### Installation

```bash
# Clone your copy of the repository
git clone <your-repo-url>
cd <project-directory>

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env
# then fill in your keys (see the table below)

# Run backend (Express :3001) + frontend (Vite :8080) together
npm run dev
```

Open **http://localhost:8080**. The `dev` script launches the Express proxy and Vite concurrently; Vite proxies `/api` to `http://localhost:3001` and `/hf-api` to the Hugging Face router.

### Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Run backend + frontend together (concurrently) |
| `npm run dev:frontend` | Vite dev server only (`:8080`) |
| `npm run dev:backend` | Express Groq proxy only (`:3001`) |
| `npm run build` | Production build to `dist/` |
| `npm run build:dev` | Development-mode build |
| `npm run preview` | Preview the production build |
| `npm run lint` | ESLint |
| `npm run test` | Run Vitest suite once |
| `npm run test:watch` | Vitest in watch mode |

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_SUPABASE_URL` | ✅ | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | ✅ | Supabase anon/publishable key |
| `VITE_SUPABASE_PROJECT_ID` | – | Supabase project ID |
| `VITE_GROQ_API_KEY` | – | Optional client-side Groq key (vision/direct paths); text uses `GROQ_API_KEY` |
| `VITE_HF_TOKEN` | – | Hugging Face token (supplementary ViT classification) |
| `VITE_GOOGLE_MAPS_API_KEY` | – | Google Maps key for the directions embed |
| `VITE_GOOGLE_APPS_SCRIPT_URL` | – | Optional legacy Apps Script email delivery for SOS |
| `VITE_WAQI_TOKEN` | – | WAQI air-quality token |
| `GROQ_API_KEY` | – | Server-side Groq key for the Express proxy / Supabase secret |
| `AWS_REGION` | ✅ for SMS SOS | AWS region used by the SNS SMS sender in `api/_sns.js` |
| `AWS_SNS_SMS_TYPE` | – | `Transactional` (default) or `Promotional` SNS SMS type |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | ✅ for SMS SOS | Server-only AWS credentials, or use an attached IAM role |

> **Security note:** any `VITE_*` variable is bundled into the client. For production, prefer keeping the Groq key as a Supabase secret (`GROQ_API_KEY`) and a Vercel env var, and routing all LLM traffic through the server proxy rather than shipping `VITE_GROQ_API_KEY` to the browser.

---

## 🗺️ Roadmap

This section tracks where development stands. Items are in flux.

- [x] Client-side flood neural network (TF.js)
- [x] Multi-source early warning (GDACS, IMD, Open-Meteo)
- [x] Saarthi copilot — text, voice, six languages
- [x] Vision-based damage assessment
- [x] Offline-first PWA with tile & data caching
- [x] Preparedness Hub, Drill Zone, Volunteer Hub, Alert History
- [ ] Persistent backend storage for volunteer/resource listings
- [ ] Expand automated test coverage (unit + E2E)
- [ ] Accessibility and localization hardening
- [ ] Finalize project name, branding, and license
- [ ] Production deployment hardening

---

## 🔧 Key Implementation Details

<details>
<summary><b>🤖 Secure, Resilient AI Copilot</b></summary>

Text chat calls the `v1-copilot-chat` Supabase Edge Function (rate-limited to 15 req/min/IP, with the `GROQ_API_KEY` stored as a Deno secret). If that is unreachable it falls back to the `/api/chat` proxy — Express in local dev, a Vercel Serverless Function in production — which forwards to Groq `qwen/qwen3.8-27b`. The frontend packages location, live weather/AQI, and the last 10 turns into the payload, and streams back action tokens (`[ACTION:SHOW_FACILITIES:hospital]`) that the UI turns into facility cards and buttons.
</details>

<details>
<summary><b>🎙️ Voice Mode with Automatic Turn-Taking</b></summary>

Voice mode uses the browser Web Speech API for recognition (with interim results, 1.5 s silence auto-send, and restart-on-end keepalive) and `speechSynthesis` for replies. Text is chunked to dodge Chrome's TTS cutoff bug, a `resume()` keepalive prevents silent pauses, and the mic re-arms after speaking for a natural conversation loop. Supports `en-IN`, `hi-IN`, `ta-IN`, `te-IN`, `mr-IN`, and `bn-IN`.
</details>

<details>
<summary><b>📷 Damage Assessment via Llama 4 Scout Vision</b></summary>

The Image Analyzer sends the image as a base64 data URL to Groq's `meta-llama/llama-4-scout-17b-16e-instruct` and asks for strict JSON (severity, disaster type, observations, recommendations). A Hugging Face ViT classifier runs in parallel as supplementary signal when a token is configured. Files are validated (type + 10 MB cap) before analysis.
</details>

<details>
<summary><b>🗺️ Map Accuracy & Dark Mode Engineering</b></summary>

The platform strips OSM fallback tiles and initializes Leaflet strictly with `mt1.google.com…gl=IN` for definitive legal Indian boundaries. Dark mode is achieved without a secondary tile server using a custom CSS matrix:

```css
.dark-map-tiles {
  filter: invert(100%) hue-rotate(180deg) brightness(85%) contrast(120%) saturate(80%);
}
```
</details>

<details>
<summary><b>⚡ High-Performance Data Ingestion</b></summary>

Instead of dozens of individual calls, the client compiles all coordinates into bulk Open-Meteo URLs and uses batched `Promise.all` with gentle delays. GDACS tries direct access then CORS proxies; Overpass queries (hospitals, police, fire, schools, shelters) rotate across multiple mirrors, cache for 30 minutes in `localStorage`, and fall back to cache on failure.
</details>

<details>
<summary><b>🏥 Overpass API Optimization</b></summary>

```javascript
// nwr query captures polygons (schools, temples) as well as nodes within a 25 km radius
`[out:json][timeout:25];(nwr["amenity"="hospital"](around:25000,${lat},${lng});...);out center;`
```

`out center` returns one representative point per feature, cutting OSM payload size dramatically versus full geometry.
</details>

<details>
<summary><b>📶 Resilient Offline Strategy</b></summary>

Map tiles are intercepted, converted to Blobs, and cached in IndexedDB; if the network fails (e.g., during a cyclone) the map renders from local cache. Alerts, weather, and facilities are persisted for offline reads, and offline SOS actions are queued and replayed when connectivity returns. The Workbox cache limit is raised to 35 MiB so the WASM inference pipeline can be cached for offline use.
</details>

---

## 🔐 Security

Strict Content-Security-Policy and HSTS headers are configured in `vercel.json`, user-supplied text is sanitized before rendering, and production secrets should be kept in Supabase/Vercel rather than committed to the repo. **Never commit a real `.env`.**

---

## 📄 License

No license has been chosen yet. This project is currently for development and evaluation only; a license will be added before any public release.

---

<p align="center">
  <sub>🚧 Under active development — built for disaster resilience</sub>
</p>
