import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createHealthRouters } from './routes/health.routes.js';
import { createReadingRouter } from './routes/reading.routes.js';
import { createReportRouter } from './routes/report.routes.js';

/**
 * Builds and configures the Express application instance.
 * @param {object} [options]
 * @param {() => Promise<{ configured: boolean, connected: boolean, message?: string }>} [options.dbHealthCheck]
 * @param {string} [options.corsOrigin]
 * @param {object} [options.authOptions]
 * @returns {import('express').Express}
 */
export function createApp({
  dbHealthCheck,
  corsOrigin = env.corsOrigin,
  authOptions,
  readingOptions,
  reportOptions,
} = {}) {
  const app = express();
  const allowedOrigins = corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    helmet({
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    })
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        const corsError = new Error('Origin not allowed by CORS');
        corsError.statusCode = 403;
        return callback(corsError);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '100kb' }));

  app.get('/', (_req, res) => {
    res.status(200).json({
      name: 'GluSync API',
      tagline: 'Stay in sync with your health.',
      version: '1.0.0',
    });
  });

  const { livenessRouter, apiHealthRouter } = createHealthRouters({ dbHealthCheck });
  app.use('/health', livenessRouter);
  app.use('/api/health', apiHealthRouter);
  app.use('/api/auth', createAuthRouter(authOptions));
  app.use('/api/readings', createReadingRouter(readingOptions));
  app.use('/api/reports', createReportRouter(reportOptions));

  app.use((req, res) => {
    res.status(404).json({
      error: 'Not Found',
      path: req.originalUrl,
    });
  });

  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.too.large' || err?.status === 413) {
      return res.status(413).json({
        error: 'Payload Too Large',
      });
    }

    if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err?.status === 400)) {
      return res.status(400).json({
        error: 'Invalid JSON payload',
      });
    }

    const statusCode = err?.statusCode || err?.status || 500;
    const message = statusCode >= 500 ? 'Internal Server Error' : err.message;
    const extra =
      statusCode < 500 && err?.details && typeof err.details === 'object' ? err.details : {};

    return res.status(statusCode).json({
      success: false,
      error: message,
      message,
      ...extra,
    });
  });

  return app;
}
