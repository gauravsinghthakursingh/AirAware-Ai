# AirAware AI — Intelligent Winter Smog & Urban Pollution Assistant

**Breathe Smarter. Live Healthier. Build Cleaner Communities.**

AirAware AI is a full-stack environmental intelligence platform designed to help families and communities navigate winter smog episodes and urban air pollution through live environmental telemetry, server-side Google Gemini AI reasoning, indoor air protection tools, and a scientifically transparent What-If Environmental Impact Simulator.

## Core Modules

1. **Intelligent AQI Dashboard**: Debounced global location search (Open-Meteo Geocoding), live measurements (PM2.5, PM10, NO₂, SO₂, O₃, CO), US EPA & European EAQI standard toggle, winter thermal inversion risk assessment, 48-hour Chart.js trend line & 5-day forecast bar charts with accessible data tables, stale-data detection, and null-safe missing reading handling.
2. **Gemini AI Assistant**: Secure server-side Google Gemini (`gemini-4-hydrogen`) natural-language assistant grounded in live AQI and weather readings. Returns strictly schema-validated structured JSON explaining actions, why each matters, expected impact, assumptions, uncertainties, attribution, and a non-medical disclaimer.
3. **Smart Indoor Air Advisor**: Live outdoor-driven ventilation window calculator, interactive HEPA CADR room sizing calculator (4.8–6.0 ACH), kitchen exhaust, dust control, smoke prevention, budget DIY MERV-13 filter guidance, and an explicit scientific note explaining why houseplants are not a substitute for mechanical HEPA filtration.
4. **AI Daily Routine Planner**: Generates personalized Morning, Afternoon, Evening, Commute, Household, and Outdoor Adjustment plans from live 24-hour forecasts, with one-click saving to the Daily Action Tracker.
5. **What-If Environmental Impact Simulator**: Models weekly/monthly/annualized CO₂e avoided, solo car distance avoided, and fuel savings with auditable mathematical formulas, documented emission factors (EPA/DEFRA/IEA averages), and an explicit distinction between CO₂e savings and local PM2.5 particulate reductions.
6. **Family Safety Mode**: Tailored informational guidance for General Households, Children, Older Adults, and Respiratory-Sensitive individuals without medical diagnoses or unsupported safety guarantees.
7. **Community Air Quality Map**: Interactive geo-spatial station plot and accessible directory displaying OpenAQ v3 ground stations (when `OPENAQ_API_KEY` is configured) or real Open-Meteo regional atmospheric grid nodes, flagging hotspots strictly from measured threshold exceedances.
8. **Environmental Impact Reports**: Daily Action Tracker, transparent weighted Weekly Sustainability Score (0–100), monthly progress chart, community challenges, and shareable Markdown export.

## Technology Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Chart.js (`react-chartjs-2`), Lucide Icons, React lazy code splitting
- **Backend**: Node.js, Express, Zod validation, `@google/genai` (server-side only), optional PostgreSQL (`pg`) with parameterized SQL
- **Environmental APIs**: Open-Meteo Air Quality API, Open-Meteo Weather & Geocoding APIs, OpenAQ v3 API
- **Testing**: Vitest (unit, formula, Gemini schema, security, HTTP API integration, accessibility tests)
- **Deployment**: Docker + Google Cloud Run (`Dockerfile`, `cloudrun.yaml`)

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (copy `.env.example` to `.env`):
   - `GEMINI_API_KEY` (required for Gemini AI Assistant & Daily Routine Planner)
   - `DATABASE_URL` (optional; enables PostgreSQL persistence; falls back cleanly to local server memory when unset)
   - `OPENAQ_API_KEY` (optional; enables OpenAQ v3 ground sensor overlay)
   - `ALLOWED_ORIGINS` (optional; comma-separated production CORS allowlist)
3. Start development server on port 3000:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```
5. Run automated tests and type checks:
   ```bash
   npm run lint
   npm test
   ```

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System design, caching, persistence, and GenAI responsibility separation
- [SECURITY.md](./SECURITY.md) — Defense-in-depth security controls and threat model
- [API_DOCS.md](./API_DOCS.md) — Complete REST API reference and schemas
