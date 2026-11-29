import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { calculateEnvironmentalImpact } from '../src/shared/impactCalculator.ts';
import {
  AssistantRequestSchema,
  ChallengeJoinSchema,
  CoordinatesQuerySchema,
  CreateActionSchema,
  ImpactSimulationInputSchema,
  LocationQuerySchema,
  RoutineRequestSchema,
  ToggleActionSchema,
} from '../src/shared/schemas.ts';
import {
  corsMiddleware,
  createRateLimiter,
  csrfProtectionMiddleware,
  safeLog,
  securityHeadersMiddleware,
} from './config/security.ts';
import {
  getAirQualityData,
  getCommunityStations,
  PRESET_LOCATIONS,
  searchLocations,
} from './services/airQualityService.ts';
import { apiCache } from './services/cache.ts';
import {
  generateAirQualityAdvice,
  generateDailyRoutine,
} from './services/geminiService.ts';
import { persistenceService } from './services/persistenceService.ts';

export interface CreateAppOptions {
  apiRateLimitMax?: number;
  aiRateLimitMax?: number;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set(
    'trust proxy',
    process.env.NODE_ENV === 'production' || process.env.TRUST_PROXY === 'true' ? 1 : false
  );

  // Global security headers & strict body size limit
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '64kb' }));

  // Apply CORS, CSRF, and rate limiting strictly to /api routes
  const generalLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: options.apiRateLimitMax ?? 120,
    keyPrefix: 'api',
  });
  const aiLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: options.aiRateLimitMax ?? 20,
    keyPrefix: 'ai',
  });

  app.use('/api', corsMiddleware, generalLimiter, csrfProtectionMiddleware);

  const ResourceIdSchema = z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,64}$/, 'Invalid resource identifier.');

  // Health & operational capabilities endpoint (never exposes secrets)
  app.get('/api/health', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    await persistenceService.init();
    const geminiConfigured = Boolean(
      process.env.GEMINI_API_KEY &&
        process.env.GEMINI_API_KEY.trim() !== '' &&
        process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    res.json({
      status: 'ok',
      service: 'AirAware AI',
      timestamp: new Date().toISOString(),
      capabilities: {
        geminiConfigured,
        openAqKeyConfigured: Boolean(process.env.OPENAQ_API_KEY?.trim()),
        storageMode: persistenceService.getStorageMode(),
      },
      cache: apiCache.stats(),
    });
  });

  // Curated preset cities for instant access
  app.get('/api/locations/presets', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({ presets: PRESET_LOCATIONS });
  });

  // Debounced location search via Open-Meteo Geocoding API
  app.get('/api/locations/search', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = LocationQuerySchema.safeParse({ q: req.query.q });
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid location search query.',
        });
        return;
      }
      const data = await searchLocations(parsed.data.q);
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  // Real-time & forecast Air Quality + Weather measurements
  app.get('/api/air-quality', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = CoordinatesQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Valid latitude (-90 to 90) and longitude (-180 to 180) are required.',
          details: parsed.error.issues.map((i) => i.message),
        });
        return;
      }

      const location = {
        id: `${parsed.data.lat.toFixed(3)},${parsed.data.lon.toFixed(3)}`,
        name: parsed.data.name || `${parsed.data.lat.toFixed(2)}, ${parsed.data.lon.toFixed(2)}`,
        country: parsed.data.country || '',
        countryCode: '',
        latitude: parsed.data.lat,
        longitude: parsed.data.lon,
        timezone: parsed.data.timezone || 'UTC',
      };

      const { payload, cached } = await getAirQualityData(location);
      res.setHeader('X-Cache', cached ? 'HIT' : 'MISS');
      res.setHeader(
        'Cache-Control',
        payload.isSimulatedFallback
          ? 'no-store'
          : 'public, max-age=120, stale-while-revalidate=300'
      );
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  // Community Air Quality Monitoring Stations (OpenAQ v3 + Open-Meteo Regional Grid)
  app.get('/api/stations', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = CoordinatesQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Valid latitude and longitude are required to query nearby monitoring stations.',
        });
        return;
      }

      const { payload, cached } = await getCommunityStations(
        parsed.data.lat,
        parsed.data.lon,
        parsed.data.name || 'Selected Location'
      );
      res.setHeader('X-Cache', cached ? 'HIT' : 'MISS');
      res.setHeader(
        'Cache-Control',
        payload.isSimulatedFallback
          ? 'no-store'
          : 'public, max-age=180, stale-while-revalidate=300'
      );
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  // Server-side Google Gemini AI Assistant
  app.post('/api/ai/assist', aiLimiter, async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const parsed = AssistantRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid assistant request payload.',
          details: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        });
        return;
      }

      const advice = await generateAirQualityAdvice(parsed.data);
      res.json(advice);
    } catch (err) {
      next(err);
    }
  });

  // Server-side Google Gemini AI Daily Routine Planner
  app.post('/api/ai/routine', aiLimiter, async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const parsed = RoutineRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid daily routine request payload.',
        });
        return;
      }

      const routine = await generateDailyRoutine(parsed.data);
      res.json(routine);
    } catch (err) {
      next(err);
    }
  });

  // Transparent Environmental Impact Simulator calculation endpoint
  app.post('/api/simulator/calculate', (req: Request, res: Response) => {
    const parsed = ImpactSimulationInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid simulation parameters. Please ensure all numeric inputs are within valid non-negative bounds.',
        details: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }

    const result = calculateEnvironmentalImpact(parsed.data);
    res.json(result);
  });

  // Environmental Impact Reports & Daily Action Tracker
  app.get('/api/reports', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const summary = await persistenceService.getReportSummary();
      res.json(summary);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/reports/actions', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = CreateActionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid action payload.',
        });
        return;
      }
      const created = await persistenceService.createAction(parsed.data);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/reports/actions/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idParsed = ResourceIdSchema.safeParse(req.params.id);
      if (!idParsed.success) {
        res.status(400).json({ error: 'Invalid action identifier.' });
        return;
      }
      const parsed = ToggleActionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid toggle payload.' });
        return;
      }
      const updated = await persistenceService.toggleAction(
        idParsed.data,
        parsed.data.completed
      );
      if (!updated) {
        res.status(404).json({ error: 'Action item not found.' });
        return;
      }
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/reports/actions/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idParsed = ResourceIdSchema.safeParse(req.params.id);
      if (!idParsed.success) {
        res.status(400).json({ error: 'Invalid action identifier.' });
        return;
      }
      const deleted = await persistenceService.deleteAction(idParsed.data);
      if (!deleted) {
        res.status(404).json({ error: 'Action item not found.' });
        return;
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/reports/challenges/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idParsed = ResourceIdSchema.safeParse(req.params.id);
      if (!idParsed.success) {
        res.status(400).json({ error: 'Invalid challenge identifier.' });
        return;
      }
      const parsed = ChallengeJoinSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid challenge update payload.' });
        return;
      }
      const updated = await persistenceService.updateChallenge(
        idParsed.data,
        parsed.data.joined,
        parsed.data.progressDays
      );
      if (!updated) {
        res.status(404).json({ error: 'Community challenge not found.' });
        return;
      }
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/reports/log-simulation', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = ImpactSimulationInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid simulation parameters for logging.' });
        return;
      }
      const calc = calculateEnvironmentalImpact(parsed.data);
      const created = await persistenceService.logSimulationToActions(
        calc.weekly.co2AvoidedKg,
        calc.weekly.distanceAvoidedKm
      );
      res.status(201).json({ action: created, calculation: calc });
    } catch (err) {
      next(err);
    }
  });

  // Safe 404 handler for unknown API routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Centralized safe error handler (never leaks stack traces or secrets)
  app.use((err: Error & { statusCode?: number; status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && (err.status === 400 || err.type === 'entity.parse.failed')) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    const statusCode = err.statusCode || err.status || 500;
    const msg = err.message || '';
    safeLog('error', 'API route error', {
      statusCode,
      message: msg,
    });

    if (statusCode === 400 || statusCode === 403 || statusCode === 404 || statusCode === 429 || statusCode === 503) {
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || statusCode === 403) {
        res.status(502).json({
          error:
            'Google Gemini API key error. Please check your API key in Settings > Secrets.',
        });
        return;
      }
      if (msg.includes('NOT_FOUND') || statusCode === 404) {
        res.status(502).json({
          error:
            'Configured Gemini model was not found or is unavailable for this API key.',
        });
        return;
      }
      if (statusCode === 503 && (msg.includes('UNAVAILABLE') || msg.includes('high demand'))) {
        res.status(503).json({
          error:
            'Google Gemini is temporarily experiencing high demand. Please wait a few seconds and try again.',
        });
        return;
      }
      res.status(statusCode).json({ error: msg });
      return;
    }

    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
      res.status(502).json({
        error:
          'Google Gemini API key error. Please check your API key in Settings > Secrets.',
      });
      return;
    }

    if (msg.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({
        error:
          'Gemini API rate limit or quota reached. Please wait a moment and try again.',
      });
      return;
    }

    if (msg.includes('schema validation') || msg.includes('malformed JSON')) {
      res.status(502).json({
        error:
          'AI response did not pass structured JSON safety validation. Please retry your question.',
      });
      return;
    }

    res.status(500).json({
      error: 'An unexpected server error occurred while processing your request. Please try again.',
    });
  });

  return app;
}
