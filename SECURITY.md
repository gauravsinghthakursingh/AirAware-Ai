# Security Policy & Defense-in-Depth Architecture (`SECURITY.md`)

AirAware AI implements defense-in-depth protections across secrets management, HTTP transport headers, input validation, prompt injection defense, rate limiting, and database query safety.

## 1. Secret Management & Credential Boundaries

- **Server-Side Only**: `GEMINI_API_KEY`, `DATABASE_URL`, and `OPENAQ_API_KEY` are read exclusively on the Node.js server from `process.env`.
- **Zero Client Exposure**: The frontend bundle (`src/`) never imports `@google/genai` and never references `GEMINI_API_KEY`. This invariant is enforced automatically in `tests/accessibility.test.ts`.
- **No API Key UI**: The web interface never prompts users to paste API keys or displays secret values.
- **Redacting Logs**: `server/config/security.ts` (`redactSensitiveText`) strips Google API keys (`AIza...`), bearer tokens, and PostgreSQL connection URIs before writing server logs.

## 2. Input Validation & Injection Defenses

- **Strict Schema Validation**: Every REST route validates query parameters and JSON request bodies via Zod (`src/shared/schemas.ts`), enforcing coordinate bounds, string lengths, character allowlists, and numeric ranges.
- **Parameterized SQL**: When `DATABASE_URL` is configured, all PostgreSQL queries in `server/services/persistenceService.ts` exclusively use `$1, $2, ...` positional parameters — zero SQL string concatenation.
- **XSS Prevention**: React escapes all rendered text by default; `dangerouslySetInnerHTML`, `innerHTML`, and raw HTML injection are never used.
- **Payload Size Bounds**: Express enforces `express.json({ limit: '64kb' })` to prevent large-body DoS payloads.

## 3. Prompt Injection & GenAI Guardrails

- **Pre-Model Inspection (`sanitizeAndInspectPrompt`)**: Strips control characters and XML angle brackets, and blocks prompt override attempts (`ignore previous instructions`), credential/system-prompt exfiltration attempts, jailbreak phrases, and requests to fabricate sensor readings.
- **Data Delimitation**: User questions are wrapped inside `<user_question>...</user_question>` separate from `<measured_context>...</measured_context>` and bounded by strict system instructions.
- **Structured Output Validation**: All Gemini responses enforce `responseMimeType: "application/json"` with `responseSchema`, followed by server-side Zod validation (`GeminiAssistantOutputSchema`, `GeminiRoutineOutputSchema`). Malformed outputs are rejected cleanly rather than rendered unsafely.

## 4. Network, Transport & Abuse Controls

- **Security Headers**: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Strict-Transport-Security`, `X-DNS-Prefetch-Control: off`, and a strict `Content-Security-Policy` (`object-src 'none'`, `base-uri 'self'`, `'unsafe-eval'` excluded in production). `X-Powered-By` is disabled.
- **CORS Restrictions**: Same-origin and explicitly allowlisted `ALLOWED_ORIGINS` / `APP_URL` origins only (`localhost`/`127.0.0.1` cross-origin allowance is disabled in production); untrusted origins receive HTTP `403`.
- **CSRF Validation**: State-changing routes (`POST`, `PATCH`, `DELETE`) block `Sec-Fetch-Site: cross-site` requests with HTTP `403` and verify the custom `X-Requested-With: AirAware-Client` header or matching same-origin `Origin`/`Host`.
- **Trusted-Proxy Sliding-Window Rate Limiting**: Separate per-IP rate limits use Express `req.ip` (obeying `trust proxy: 1` so spoofed leftmost `X-Forwarded-For` entries cannot bypass limits) to protect general `/api` routes (120 req/min) and `/api/ai/*` routes (20 req/min), returning standard `RateLimit-*` and `Retry-After` headers with HTTP `429`.
- **Safe Error Handling & Resource Bounds**: Centralized Express error middleware sanitizes malformed JSON (`400`) and upstream errors without leaking stack traces or secrets; in-memory fallback storage caps action history to prevent unbounded memory growth.
