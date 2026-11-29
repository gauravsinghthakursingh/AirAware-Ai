# System Architecture (`ARCHITECTURE.md`)

## High-Level Overview

AirAware AI follows a clean, layered TypeScript monorepo architecture separating shared domain math/validation, server-side integrations, and lazy-loaded React views.

```text
Browser (React 19 + Tailwind CSS v4 + Chart.js)
   │  X-Requested-With: AirAware-Client
   ▼
Express Server (server.ts -> server/app.ts)
   ├── Security Layer (Headers, CORS, CSRF, Sliding-Window Rate Limiter, Prompt Guard)
   ├── LRU/TTL Cache Layer (server/services/cache.ts)
   ├── Environmental Data Service (Open-Meteo Air Quality, Weather, Geocoding, OpenAQ v3)
   ├── Gemini AI Service (@google/genai, gemini-4-hydrogen, JSON responseSchema + Zod)
   ├── Impact Simulator Engine (shared deterministic formulas in src/shared/impactCalculator.ts)
   └── Persistence Layer (PostgreSQL via pg when DATABASE_URL is set, else local memory)
```

## Separation of Concerns & GenAI Responsibility

AirAware AI strictly separates four distinct categories of information:

1. **Measured / Reanalysis Environmental Data**: Retrieved directly from Open-Meteo Air Quality/Weather APIs and OpenAQ v3 ground sensors. Missing measurements remain `null` ("Unavailable") and timestamps older than 180 minutes are flagged as stale. If an upstream API fails, fallback data is explicitly labeled `isSimulatedFallback: true`.
2. **Forecasts**: Hourly (48h) and daily (5-day) atmospheric forecasts rendered in Chart.js with tabular screen-reader alternatives.
3. **Deterministic Calculations**: HEPA CADR sizing (`4.8–6.0 ACH`), optimal ventilation windows, Weekly Sustainability Score, and the What-If Environmental Impact Simulator run via pure, unit-tested TypeScript formulas in `src/shared/`.
4. **AI-Generated Reasoning**: Google Gemini (`gemini-4-hydrogen`) is used solely for personalized reasoning and routine synthesis grounded in the measured context, outputting structured JSON containing explicit assumptions, uncertainties, data attribution, and non-medical disclaimers.

## Efficiency & Caching Strategy

- **Debounced Location Search**: 300ms client debounce + 1-hour server TTL cache.
- **Air Quality Telemetry**: 10-minute server TTL cache keyed by rounded coordinates (`lat.toFixed(3), lon.toFixed(3)`).
- **Monitoring Stations**: 15-minute server TTL cache.
- **Gemini AI Deduplication**: 5–10 minute TTL cache keyed by SHA-256 hash of normalized question, profile, location, and AQI bucket to eliminate redundant LLM calls.
- **Code Splitting**: Secondary React views load lazily via `React.lazy` + `Suspense`; Low-Bandwidth Mode disables chart animations.

## PostgreSQL Schema (Optional Persistence)

When `DATABASE_URL` is configured, `server/services/persistenceService.ts` initializes three parameterized tables automatically:
- `daily_actions (id, title, category, completed, estimated_co2_kg, logged_date, notes)`
- `community_challenges (id, title, description, target_action, duration_days, joined, progress_days, estimated_co2_kg)`
- `impact_snapshots (id, week_label, co2_saved_kg, actions_completed, created_at)`
