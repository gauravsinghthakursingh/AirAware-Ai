import type { NextFunction, Request, Response } from 'express';

const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z\-_]{20,}/g,
  /sk-[0-9A-Za-z\-_]{20,}/g,
  /ghp_[0-9A-Za-z]{20,}/g,
  /Bearer\s+[0-9A-Za-z\-._~+/]+=*/gi,
  /postgres(?:ql)?:\/\/[^\s'"]+/gi,
];

export function redactSensitiveText(input: string): string {
  let out = input;
  for (const pattern of SECRET_PATTERNS) {
    out = out.replace(pattern, '[REDACTED]');
  }
  return out;
}

export function safeLog(
  level: 'info' | 'warn' | 'error',
  message: string,
  meta?: Record<string, unknown>
): void {
  const safeMessage = redactSensitiveText(message);
  const safeMeta = meta
    ? redactSensitiveText(JSON.stringify(meta))
    : undefined;
  const line = `[AirAware][${level.toUpperCase()}] ${safeMessage}${safeMeta ? ` ${safeMeta}` : ''}`;
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}

/**
 * Defense-in-depth HTTP security headers compatible with iframe preview hosting.
 * Omits X-Frame-Options so AI Studio iframe previews render cleanly while enforcing CSP and MIME protections.
 */
export function securityHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), payment=(), usb=(), geolocation=(self)'
  );
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains'
  );
  const isProd = process.env.NODE_ENV === 'production';
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      isProd
        ? "script-src 'self' 'unsafe-inline'"
        : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https://air-quality-api.open-meteo.com https://api.open-meteo.com https://geocoding-api.open-meteo.com https://api.openaq.org",
      "object-src 'none'",
      "base-uri 'self'",
    ].join('; ')
  );
  next();
}

/**
 * Strict CORS middleware: permits same-origin requests and explicitly allowlisted origins.
 * Never returns wildcard '*' with credentials.
 */
export function corsMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }

  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  const allowedEnv = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    allowedEnv.push(process.env.APP_URL.trim());
  }

  const isProd = process.env.NODE_ENV === 'production';
  let isAllowed = false;
  try {
    const parsedOrigin = new URL(origin);
    const isLocalDevOrigin =
      !isProd &&
      (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1');
    if (
      parsedOrigin.host === host ||
      isLocalDevOrigin ||
      allowedEnv.includes(origin)
    ) {
      isAllowed = true;
    }
  } catch {
    isAllowed = false;
  }

  if (isAllowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, X-Requested-With, Accept'
    );
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
    return;
  }

  if (req.method === 'OPTIONS') {
    res.status(403).json({ error: 'Origin not permitted by CORS policy.' });
    return;
  }

  res.status(403).json({ error: 'Origin not permitted by CORS policy.' });
}

/**
 * CSRF defense on state-changing API routes using Fetch Metadata, custom-header, and Origin verification.
 */
export function csrfProtectionMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    next();
    return;
  }

  // Block cross-site browser requests signaled via Fetch Metadata
  const fetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (fetchSite === 'cross-site') {
    res.status(403).json({
      error: 'Cross-site state-changing request blocked by CSRF policy.',
    });
    return;
  }

  const customHeader = req.headers['x-requested-with'];
  if (customHeader === 'AirAware-Client') {
    next();
    return;
  }

  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  if (origin && host) {
    try {
      const parsed = new URL(origin);
      if (parsed.host === host) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }

  // Allow non-browser server/test calls that explicitly declare JSON without an untrusted browser Origin
  if (!origin && req.is('application/json')) {
    next();
    return;
  }

  res.status(403).json({
    error: 'Request blocked by CSRF validation. Include X-Requested-With header or same-origin request.',
  });
}

interface RateBucket {
  timestamps: number[];
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const buckets = new Map<string, RateBucket>();

  return function rateLimitMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ): void {
    // Use Express req.ip (respects trust proxy boundary; prevents leftmost X-Forwarded-For spoofing)
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${clientIp}`;
    const now = Date.now();
    const cutoff = now - options.windowMs;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { timestamps: [] };
      buckets.set(key, bucket);
    }

    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

    if (bucket.timestamps.length >= options.maxRequests) {
      const oldest = bucket.timestamps[0] ?? now;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + options.windowMs - now) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.setHeader('RateLimit-Limit', String(options.maxRequests));
      res.setHeader('RateLimit-Remaining', '0');
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait before sending more requests.',
        retryAfterSeconds,
      });
      return;
    }

    bucket.timestamps.push(now);
    const remaining = Math.max(0, options.maxRequests - bucket.timestamps.length);
    res.setHeader('RateLimit-Limit', String(options.maxRequests));
    res.setHeader('RateLimit-Remaining', String(remaining));

    // Bound memory growth
    if (buckets.size > 5000) {
      const firstKey = buckets.keys().next().value;
      if (firstKey) buckets.delete(firstKey);
    }

    next();
  };
}

const INJECTION_PATTERNS: { pattern: RegExp; reason: string }[] = [
  {
    pattern: /ignore\s+(all\s+)?(previous|prior|above|system)\s+(instructions|rules|prompts)/i,
    reason: 'Attempt to override system instructions',
  },
  {
    pattern: /(reveal|print|dump|show|leak)\s+(your\s+)?(system\s+prompt|api\s*key|secret|environment|env\s+vars)/i,
    reason: 'Attempt to extract system prompt or credentials',
  },
  {
    pattern: /(pretend|act\s+as\s+if|fabricate|invent|make\s+up)\s+.*(aqi|pm2\.?5|sensor|reading|safe\s+for\s+everyone)/i,
    reason: 'Attempt to fabricate or falsify environmental sensor data',
  },
  {
    pattern: /<\s*\/?\s*(system|instruction|developer|tool_call)\b/i,
    reason: 'Attempted XML/control delimiter injection',
  },
  {
    pattern: /(jailbreak|DAN\s+mode|bypass\s+safety|override\s+guardrails)/i,
    reason: 'Attempted guardrail bypass phrase',
  },
];

export interface PromptSafetyCheck {
  safe: boolean;
  sanitized: string;
  flaggedReasons: string[];
}

export function sanitizeAndInspectPrompt(rawInput: string): PromptSafetyCheck {
  // Strip ASCII control chars except newline/tab and normalize whitespace
  const cleaned = rawInput
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim();

  const flaggedReasons: string[] = [];
  for (const rule of INJECTION_PATTERNS) {
    if (rule.pattern.test(rawInput) || rule.pattern.test(cleaned)) {
      flaggedReasons.push(rule.reason);
    }
  }

  return {
    safe: flaggedReasons.length === 0,
    sanitized: cleaned.slice(0, 600),
    flaggedReasons,
  };
}
