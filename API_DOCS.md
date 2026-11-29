# AirAware AI REST API Documentation (`API_DOCS.md`)

All endpoints are served under `/api` and return `application/json`. State-changing requests (`POST`, `PATCH`, `DELETE`) require `Content-Type: application/json` and `X-Requested-With: AirAware-Client` (or same-origin browser `Origin`).

## Rate Limits
- General `/api/*`: **120 requests / minute / IP**
- AI endpoints (`/api/ai/*`): **20 requests / minute / IP**
- Exceeding limits returns HTTP `429` with `Retry-After` header.

---

## Endpoints

### `GET /api/health`
Returns service readiness, storage engine mode (`postgresql` or `memory-local`), integration capability booleans (never secrets), and server cache statistics.

### `GET /api/locations/presets`
Returns curated preset cities (`New Delhi`, `Lahore`, `Beijing`, `London`, `Los Angeles`, `Warsaw`, `Kathmandu`, `Seoul`).

### `GET /api/locations/search?q=<city>`
Searches global cities via Open-Meteo Geocoding API (cached 1h).
- **Query**: `q` (2–80 chars, alphanumeric + punctuation only)
- **Errors**: `400` on invalid/short query.

### `GET /api/air-quality?lat=<number>&lon=<number>&name=<string>&country=<string>`
Returns live air quality measurements (`pm2_5`, `pm10`, `no2`, `so2`, `o3`, `co`), US EPA AQI & European EAQI, meteorology & thermal inversion risk, 48h hourly trend, 5-day forecast, timestamps, staleness flags, and source attribution.
- **Errors**: `400` on out-of-bounds coordinates (`lat ∈ [-90, 90]`, `lon ∈ [-180, 180]`).

### `GET /api/stations?lat=<number>&lon=<number>&name=<string>`
Returns nearby monitoring stations from OpenAQ v3 (when `OPENAQ_API_KEY` is configured) or real Open-Meteo regional atmospheric grid nodes, including coordinates, timestamps, coverage summary, and verified hotspot flags.

### `POST /api/ai/assist`
Generates structured Gemini AI air quality advice grounded in the supplied `airContext`.
- **Body**:
  ```json
  {
    "question": "Is morning walking advisable today?",
    "profile": "general | children | older_adults | respiratory_sensitive",
    "airContext": {
      "locationName": "New Delhi, India",
      "usAqi": 182,
      "pm2_5": 98.4
    }
  }
  ```
- **Response (`200`)**: Structured JSON matching `GeminiAssistantOutputSchema` (`summary`, `riskContext`, `recommendations[]`, `indoorGuidance[]`, `assumptions[]`, `uncertainties[]`, `disclaimer`, `dataAttribution`, `model`, `generatedAt`, `cached`).
- **Errors**: `400` on validation or prompt injection block, `429` on rate limit, `503` if `GEMINI_API_KEY` is unset.

### `POST /api/ai/routine`
Generates a 6-part daily routine (`morning`, `afternoon`, `evening`, `commute`, `household`, `outdoor_adjustments`) grounded in live forecast context.

### `POST /api/simulator/calculate`
Validates simulation inputs and returns weekly/monthly/annualized CO₂e avoided, distance avoided, fuel savings, per-category formula traces, assumptions, and the CO₂e vs PM2.5 scientific distinction notice.

### `GET /api/reports`
Returns the Weekly Sustainability Score (with weighted breakdown), monthly progress series, daily actions, community challenges, and active `storageMode`.

### `POST /api/reports/actions` | `PATCH /api/reports/actions/:id` | `DELETE /api/reports/actions/:id`
Creates, toggles completion, or deletes a daily clean-air action item.

### `PATCH /api/reports/challenges/:id`
Joins or leaves a community smog-reduction challenge and updates progress days.

### `POST /api/reports/log-simulation`
Logs a What-If Impact Simulator scenario directly into the Daily Action Tracker.
