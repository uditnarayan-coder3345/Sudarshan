# Sudarshan — Disaster Command Centre

<p align="center">
  <img src="https://img.shields.io/badge/status-active_development-orange?style=for-the-badge" alt="Status" />
  <img src="https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/TensorFlow.js-FF6F00?style=for-the-badge&logo=tensorflow&logoColor=white" alt="TensorFlow.js" />
  <img src="https://img.shields.io/badge/Supabase-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/PWA-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white" alt="PWA" />
</p>

Sudarshan is an offline-capable, AI-assisted disaster management platform for India. It combines live environmental data, browser-based flood prediction, emergency resource discovery, multilingual voice assistance, preparedness tools, and SOS workflows in a single command-centre interface.

> **Safety notice:** Sudarshan is a decision-support application under active development. It must not replace official government alerts, emergency services, or professional advice. Always verify critical warnings through authorized disaster-management authorities.

## Key Features

- **Live risk dashboard** — weather, flood, cyclone, air-quality, and disaster alerts
- **Flood prediction** — TensorFlow.js inference with hybrid rainfall and elevation overrides
- **Saarthi copilot** — Groq-powered text, voice, and multilingual assistance
- **Damage assessment** — image analysis for disaster type and severity
- **Emergency map** — nearby hospitals, police stations, fire services, and shelters
- **Offline-first PWA** — cached tiles, weather data, facilities, alerts, and SOS actions
- **Preparedness tools** — hazard checklists, go-bags, drills, contacts, and medical profiles
- **Community resources** — volunteer registration and resource availability
- **Alert and report history** — persistent notifications and downloadable PDF reports
- **Notification channels** — browser push notifications and optional AWS SNS SMS

## Technology Stack

| Area | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite |
| UI | Tailwind CSS, shadcn/ui, Radix UI |
| Mapping | Leaflet, Google Maps, OpenStreetMap |
| Machine learning | TensorFlow.js, Keras, Hugging Face Transformers |
| AI | Groq, Qwen, Llama 4 Scout |
| Backend | Express for local development, Vercel serverless functions |
| Data and auth | Supabase |
| Offline storage | IndexedDB, Workbox |
| Testing | Vitest, Testing Library |

## Architecture

```text
React SPA
  ├── Live feeds: Open-Meteo, GDACS, IMD, WAQI, Overpass
  ├── Browser ML: TensorFlow.js flood model
  ├── Offline storage: IndexedDB and Workbox
  └── API layer
      ├── /api/chat        — Groq chat proxy
      ├── /api/sns         — AWS SNS SMS delivery
      └── Supabase Edge     — alerts, weather, and copilot integrations
```

The frontend is a Vite-built React single-page application. Environment-aware API routes serve Express handlers during local development and Vercel serverless functions in production.

## Getting Started

### Prerequisites

- Node.js 18 or newer
- npm
- Supabase project, for optional cloud integrations
- Groq API key, for Saarthi chat and vision features
- AWS credentials, only for SMS delivery

### Installation

```bash
git clone https://github.com/uditnarayan-coder3345/Admin-panel.git
cd Admin-panel
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:8080`. The development command starts:

- Vite frontend on port `8080`
- Express API server on port `3001`

On Windows, if `cp` is unavailable, copy `.env.example` to `.env` manually.

## Environment Variables

Never commit `.env` or real credentials.

| Variable | Required | Purpose |
|---|---:|---|
| `VITE_SUPABASE_URL` | For Supabase | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | For Supabase | Supabase public/publishable key |
| `VITE_SUPABASE_PROJECT_ID` | Optional | Supabase project identifier |
| `GROQ_API_KEY` | Recommended | Server-side Groq key for protected chat routes |
| `VITE_GROQ_API_KEY` | Optional | Browser-side Groq key; exposes the key to users |
| `VITE_HF_TOKEN` | Optional | Hugging Face image-classification token |
| `VITE_GOOGLE_MAPS_API_KEY` | Optional | Google Maps directions embed |
| `VITE_WINDY_API_KEY` | Optional | Windy embedded map |
| `VITE_WAQI_TOKEN` | Optional | WAQI air-quality API token |
| `VITE_GOOGLE_APPS_SCRIPT_URL` | Optional | Google Apps Script email delivery |
| `AWS_REGION` | For SMS | AWS region, for example `ap-south-1` |
| `AWS_ACCESS_KEY_ID` | For SMS | AWS IAM access key ID |
| `AWS_SECRET_ACCESS_KEY` | For SMS | AWS IAM secret access key |
| `AWS_SNS_SMS_TYPE` | Optional | SNS SMS type; defaults to `Transactional` |

For production AI features, prefer `GROQ_API_KEY` over `VITE_GROQ_API_KEY`. Variables beginning with `VITE_` are included in browser JavaScript.

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Run frontend and local API server together |
| `npm run dev:frontend` | Start the Vite frontend |
| `npm run dev:backend` | Start the Express API server |
| `npm run build` | Create a production build in `dist/` |
| `npm run preview` | Preview the production build |
| `npm run test` | Run the Vitest test suite |
| `npm run test:watch` | Run tests in watch mode |
| `npm run lint` | Run ESLint |

## Deployment

The repository includes [vercel.json](vercel.json), Vercel serverless API functions, and a Vite production build configuration.

### Deploy with Vercel

1. Sign in to [Vercel](https://vercel.com) with GitHub.
2. Import `uditnarayan-coder3345/Admin-panel`.
3. Keep these build settings:
   - Framework preset: **Vite**
   - Build command: `npm run build`
   - Output directory: `dist`
   - Install command: `npm install`
4. Add the required environment variables in **Project Settings → Environment Variables**.
5. Deploy the project.

Deployments are automatically created for later pushes to the connected Git branch.

### AWS SMS Configuration

When SMS delivery is enabled:

- Set `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and optionally `AWS_SNS_SMS_TYPE`.
- Grant the IAM principal permission to call `sns:Publish`.
- If AWS SNS is in sandbox mode, verify or register destination phone numbers.
- Send phone numbers in E.164 format, for example `+919876543210`.

Prefer an attached IAM role or another secret-managed credential source over static credentials where possible.

## Machine Learning

The flood model is stored in TensorFlow.js format under `public/ml-models/`. The source training scripts are in `ml/`.

```bash
cd ml
pip install -r requirements.txt
python generate_flood_dataset.py
python train_flood_model.py
python export_to_tfjs.py
```

The exported model and shard files can then be served as static PWA assets.

## Project Structure

```text
api/                 Vercel and shared server-side handlers
docs/                Detailed project, vision, and SMS documentation
ml/                  Dataset generation and model training
public/              PWA manifest, icons, and exported ML assets
src/
  components/        Dashboard and feature components
  hooks/             React hooks and theme state
  integrations/      Supabase integration
  pages/             Route-level pages
  utils/             API, caching, location, security, and ML utilities
server.js            Local Express development server
vercel.json          Vercel build and routing configuration
vite.config.ts       Vite, PWA, proxy, and test configuration
```

## Documentation

- [Project documentation](docs/PROJECT_DOCUMENTATION.md)
- [Community Recovery, preparedness & panic mode](docs/COMMUNITY_RECOVERY.md)
- [Vision analyzer integration](docs/VISION_ANALYZER.md)
- [AWS SNS integration](docs/SNS_INTEGRATION.md)

## Security

- Keep API keys and AWS credentials in server-side environment variables.
- Never place a private credential in a `VITE_*` variable.
- Review `vercel.json` before changing CSP or routing rules.
- Restrict AWS IAM permissions to SNS actions required by the application.
- Rotate credentials immediately if they are exposed.

## Contributing

1. Create a branch from the active development branch.
2. Make focused changes with tests where appropriate.
3. Run `npm run lint`, `npm run test`, and `npm run build`.
4. Open a pull request describing the change and validation performed.

## License

No license has been selected yet. All rights are reserved until a license is explicitly added. Add a license before public redistribution or commercial use.
