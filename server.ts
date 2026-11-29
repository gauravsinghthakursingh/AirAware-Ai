import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApp } from './server/app.ts';
import { safeLog } from './server/config/security.ts';
import { persistenceService } from './server/services/persistenceService.ts';

async function startServer() {
  const app = createApp();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const assetsDir = path.join(distDir, 'assets');
    if (fs.existsSync(assetsDir)) {
      app.use(
        '/assets',
        express.static(assetsDir, {
          maxAge: '365d',
          immutable: true,
          etag: true,
        })
      );
    }
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          maxAge: '1h',
          etag: true,
          index: false,
        })
      );
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const server = app.listen(port, '0.0.0.0', () => {
    safeLog('info', `AirAware AI server listening on http://0.0.0.0:${port}`, {
      mode: isProd ? 'production' : 'development',
    });
  });

  const shutdown = (signal: string) => {
    safeLog('info', `Received ${signal}; closing AirAware AI server gracefully`);
    server.close(async () => {
      await persistenceService.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  safeLog('error', 'Failed to boot AirAware AI server', {
    error: err instanceof Error ? err.message : 'unknown',
  });
  process.exit(1);
});
