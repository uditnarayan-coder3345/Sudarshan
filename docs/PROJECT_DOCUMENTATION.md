# Sudarshan / Saarthi Project Documentation

## 1. Project Summary

Sudarshan (Saarthi) is an India-focused disaster intelligence and emergency-response web application. It combines live disaster feeds, weather and air-quality data, maps, browser-side machine-learning models, an AI assistant, offline storage, and preparedness tools into one dashboard.

The project is currently under active development and is not a certified emergency-management system. Predictions and third-party alerts must not be treated as a replacement for official disaster authority guidance.

## 2. Goals and Scope

### Primary goals

- Visualize flood and broader disaster activity on a geographic map.
- Present local weather, forecast, elevation, and air-quality context.
- Estimate flood risk with TensorFlow.js models.
- Provide an emergency copilot with text, voice, and vision capabilities.
- Help users locate hospitals, police stations, fire stations, and shelters.
- Support offline access to cached information and queued SOS alerts.
- Provide preparedness checklists and timed disaster drills.

### Supported user areas

- Overview and live heat map
- Disaster list and early-alert history
- Weather and air quality
- AI copilot
- Emergency services
- Preparedness and drill exercises
- Volunteer and resource coordination
- Offline map and notification management
- Damage-image analysis
- Emergency contacts and SOS

## 3. Technology Stack

| Area | Technology |
|---|---|
| UI framework | React 18 |
| Language | TypeScript and JavaScript |
| Build tool | Vite 5 |
| Styling | Tailwind CSS, shadcn-style components, Radix UI |
| Routing | React Router |
| Data client | TanStack Query and Supabase JS |
| Maps | Leaflet, React Leaflet, Leaflet Routing Machine, Leaflet Heat |
| Charts | Recharts |
| Browser ML | TensorFlow.js |
| Python ML | TensorFlow/Keras, pandas, NumPy, scikit-learn |
| AI chat | Groq Qwen 3.8 27B |
| Vision analysis | Hugging Face Qwen3-VL via the server-side `/api/vision/analyze` proxy |
| Supplementary image ML | Hugging Face Transformers |
| Backend proxy | Express 5 |
| Serverless backend | Vercel Functions and Supabase Edge Functions |
| Edge runtime | Deno |
| Offline storage | IndexedDB through `idb` |
| PWA | Vite PWA / Workbox |
| Testing | Vitest, Testing Library, jsdom |
| Linting | ESLint 9 |

## 4. Repository Structure

```text
Predict AI/
├── src/
│   ├── components/          Feature components and reusable UI
│   ├── hooks/               React state, theme, and offline hooks
│   ├── integrations/
│   │   └── supabase/        Supabase browser client and generated types
│   ├── lib/                 Shared utility code
│   ├── pages/               Route-level pages
│   ├── test/                Vitest setup and utility tests
│   ├── types/               Shared application TypeScript types
│   └── utils/               API, ML, location, offline, security, and logic helpers
├── supabase/functions/      Deno edge endpoints
├── public/ml-models/        TensorFlow.js model JSON and binary shards
├── ml/                     Python training, dataset, and export pipeline
├── models/                 Generated Keras and TensorFlow.js model artifacts
├── api/chat.js              Vercel Groq chat proxy
├── server.js                Local Express Groq proxy
├── docs/                    Project documentation
└── dist/                    Generated production bundle
```

## 5. Application Architecture

```text
React/Vite client
  ├── GDACS, Open-Meteo, WAQI, IMD, OSM APIs
  ├── TensorFlow.js flood inference
  ├── IndexedDB cache and queued emergency alerts
  ├── Supabase Edge Functions
  ├── Groq through Express or Vercel proxy
  └── Google Maps, Nominatim, BigDataCloud, and route services
```

The dashboard fetches multiple external sources in the browser and normalizes them into shared `DisasterEvent`, `WeatherData`, `EmergencyFacility`, and location types. ML inference is performed locally after TensorFlow.js models and metadata are downloaded.

Supabase is primarily used for serverless edge-function delivery. The generated Supabase database types currently contain no application tables, so persistent backend storage must be explicitly added before relying on it for production volunteer or alert records.

## 6. Routes and Main Features

| Route | Purpose |
|---|---|
| `/` | Landing/entry experience |
| `/dashboard` | Main disaster dashboard; the `tab` query parameter selects a module |
| `/emergency` | Emergency mode and navigation content |
| `/install` | PWA installation guidance |
| `*` | Not-found page |

Main dashboard modules include Overview, Early Alerts, Weather, Copilot, Image Analyzer, Emergency Services, Preparedness, Drill Zone, Volunteer Hub, Alert History, and Offline tools.

## 7. Data and External Integrations

### Disaster and weather sources

- GDACS: major flood, cyclone, wildfire, and regional alerts.
- Open-Meteo: weather and forecast data.
- OpenWeather: optional edge/weather integration.
- WAQI: optional air-quality measurements.
- IMD RSS: Indian meteorological and cyclone information.
- BigDataCloud: browser-friendly reverse geocoding.
- Nominatim: geocoding support.
- Google Maps: directions embedding.

### Facilities and routing

- Supabase `v1-nearby` function queries OpenStreetMap infrastructure.
- The facility workflow searches hospitals, police stations, fire stations, and shelters.
- OSRM provides routing/distance assistance where used.
- Facilities remain tied to the device location rather than a separately searched map city.

### AI integrations

- Supabase `v1-copilot-chat` is the primary chat path.
- Express `server.js` or Vercel `api/chat.js` forwards chat requests to Groq.
- Image analysis runs through the server-side `/api/vision/analyze` route, which calls a Hugging Face vision-language model (Qwen3-VL) through Inference Providers. The browser only receives the structured report; the Hugging Face token stays server-side. See `docs/VISION_ANALYZER.md`.

## 8. Supabase Edge Functions

| Function | Responsibility |
|---|---|
| `v1-copilot-chat` | Context-aware Groq chat proxy, rate limiting, and emergency action tokens |
| `v1-weather` | OpenWeather/Open-Meteo data aggregation |
| `v1-early-alerts` | Aggregated early-warning feed |
| `v1-generate-ai-brief` | AI-generated emergency briefing |
| `v1-nearby` | Secure nearby-facility lookup |
| `v1-send-emergency-alert` | Emergency notification delivery |

Local function development requires the Supabase CLI and a configured project. Supabase secrets should be supplied with `supabase secrets set`, not committed to `.env`.

## 9. Machine-Learning Pipeline

### Flood model

- Architecture: `Dense(32) -> Dense(16) -> Dense(8) -> Sigmoid`.
- Training data: 2,500 generated Indian weather samples.
- Exported metrics: 96% accuracy and 0.9906 AUC-ROC.
- Inputs:
  - Rainfall over 24, 48, and 72 hours
  - Maximum hourly rainfall
  - Temperature
  - Humidity
  - Pressure
  - Wind speed
  - Monsoon flag
  - Coastal flag

### Hybrid safety behavior

Raw model output is not always presented unchanged:

- Flood risk is increased for rainfall above IMD heavy-rain thresholds.
- Low-elevation locations increase flood probability.
- High-elevation locations reduce flood probability.

The elevation and threshold rules are fail-safe UI logic; they do not replace official forecasts.

### Training and export

```bash
cd ml
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
python generate_flood_dataset.py
python train_flood_model.py
python export_to_tfjs.py
```

The export script copies or writes browser models under `public/ml-models/`. Keep `model.json`, binary shards, and `metadata.json` together.

## 10. Offline and PWA Behavior

IndexedDB database name: `saarthi-offline`.

Object stores:

- `disasters`: last disaster records
- `weather`: weather data keyed by coordinates
- `facilities`: nearby emergency facilities
- `mapTiles`: downloaded map tile blobs
- `guidelines`: local guidance content
- `pendingAlerts`: queued emergency messages

Cached disaster, weather, facility, and tile data expires after 7 days. The PWA uses a Workbox cache configured for up to 35 MiB so model and WebAssembly assets can be available offline.

Pending alerts are replayed after the browser regains connectivity. The current implementation sends queued data through the optional Google Apps Script URL.

## 11. Environment and Secrets

Copy `.env.example` to `.env`, then provide only values needed for the selected features.

| Variable | Scope | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | Browser | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser | Public publishable key |
| `VITE_SUPABASE_PROJECT_ID` | Browser/build tooling | Supabase project identifier |
| `VITE_GROQ_API_KEY` | Browser/development | Groq key for direct or legacy client paths |
| `GROQ_API_KEY` | Server | Groq key for Express/Vercel/Supabase server use |
| `HF_TOKEN` | Server | Hugging Face token with Inference Providers permission for `/api/vision/analyze` |
| `HF_VISION_MODEL` | Server | Optional vision model override; default `Qwen/Qwen3-VL-8B-Instruct` |
| `VITE_HF_TOKEN` | Browser/legacy | Deprecated for the analyzer; kept only as a server fallback |
| `VITE_WAQI_TOKEN` | Browser | Optional WAQI token |
| `VITE_GOOGLE_MAPS_API_KEY` | Browser | Google Maps directions embed |
| `VITE_GOOGLE_APPS_SCRIPT_URL` | Browser | Optional legacy email delivery webhook |
| `SENT_API_KEY` | Server | Sent (sent.dm) key for RCS/SMS SOS delivery |
| `SENT_SANDBOX` | Server | `true` validates without delivery; `false` sends live |
| `OPENWEATHER_API_KEY` | Supabase Deno secret | Weather and air-quality edge function |
| `PORT` | Express server | Optional local proxy port; default `3001` |

Every `VITE_*` value is bundled into browser output and must be considered public. Use server-side secrets for Groq, weather providers, delivery services, and private provider credentials.

Before deployment, revoke or rotate credentials that were ever committed or exposed in example files or build output.

## 12. Local Development

### Prerequisites

- Node.js 18 or newer
- npm
- Python 3.10 or newer for ML retraining
- Optional Supabase CLI
- Provider API credentials for enabled integrations

### Install and run

```bash
npm install
cp .env.example .env
npm run dev
```

Local URLs:

- Frontend: `http://localhost:8080`
- Express chat proxy: `http://localhost:3001`

The Vite proxy sends `/api` to port `3001` and `/hf-api` to the Hugging Face router.

## 13. Available Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Run frontend and Express proxy together |
| `npm run dev:frontend` | Run Vite only |
| `npm run dev:backend` | Run Express proxy only |
| `npm run build` | Create a production bundle in `dist/` |
| `npm run build:dev` | Create a development-mode bundle |
| `npm run preview` | Preview the built application |
| `npm run lint` | Run ESLint |
| `npm run test` | Run all Vitest tests once |
| `npm run test:watch` | Run Vitest in watch mode |

## 14. Testing

Current tests cover selected components, hooks, location behavior, theme bootstrapping, and drill logic.

```bash
npm run test
npm run lint
npm run build
```

Recommended smoke tests before release:

1. Load `/dashboard` and verify live disaster data or documented offline fallback.
2. Select and change map layers.
3. Use geolocation and location search.
4. Submit a Saarthi text query and verify it receives weather/location context.
5. Test emergency facility search and route navigation.
6. Upload a valid and invalid image in the damage analyzer.
7. Run one drill and verify score persistence.
8. Disconnect the browser, reload available PWA content, and add a queued SOS.
9. Reconnect and verify queue synchronization.

## 15. Build and Deployment

The project includes Vercel configuration for:

- SPA fallback routing
- Production build and `dist/` output
- Hugging Face API rewrites
- Security headers including CSP and HSTS

Deploy on Vercel after:

1. Configuring non-secret and public environment variables.
2. Configuring `GROQ_API_KEY` server-side.
3. Deploying required Supabase Edge Functions.
4. Setting Supabase and provider secrets.
5. Verifying PWA asset paths.
6. Setting provider allowlists and API quotas.

Supabase functions can be deployed with the Supabase CLI after linking the project.

## 16. Security and Reliability

### Security requirements

- Never commit `.env` or provider credentials.
- Rotate exposed credentials immediately.
- Prefer `GROQ_API_KEY` over `VITE_GROQ_API_KEY`.
- Restrict Supabase keys and provider API keys by domain and service.
- Apply a real Supabase database/RLS model if application data becomes persistent.
- Sanitize user-supplied content before HTML rendering.
- Revalidate SOS payloads, contact details, and server inputs.
- Keep CSP and HSTS headers under deployment review.

### Reliability limitations

- Public third-party feeds can rate-limit or become unavailable.
- GDACS, Overpass, and geocoding fallbacks may vary by network.
- Browser-side models depend on successfully cached model assets.
- Synthetic ML datasets do not establish real-world operational accuracy.
- Offline cached data can be stale; it should display as cached.
- No-cors or third-party delivery webhooks can make delivery confirmation difficult.
- This project has no certified production data-availability SLA.

## 17. Current Known Gaps

- No public license is selected.
- Supabase generated types contain no application database tables.
- Volunteer/resource persistence is not fully implemented.
- Automated test coverage is limited and should be expanded with end-to-end tests.
- Several integration keys can vary between browser-exposed and server-only configuration.
- AI and ML responses require prominent emergency disclaimers.
- Accessibility, localization, provider fallback, and deployment hardening remain incomplete.
