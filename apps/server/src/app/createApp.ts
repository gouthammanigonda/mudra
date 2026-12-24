import express, { type Router } from 'express';
import { randomUUID } from 'node:crypto';

export function createApp(
  checkReady: () => Promise<void>,
  identityRouter?: Router,
  runtimeConfigReadRouter?: Router,
  runtimeConfigAdminRouter?: Router,
  documentUploadRouter?: Router,
  documentFileRouters?: readonly Router[],
) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Request-Id', randomUUID());
    next();
  });
  app.get('/api/v1/health/live', (_req, res) => {
    res.json({ status: 'OK' });
  });
  app.get('/api/v1/health/ready', async (_req, res) => {
    try {
      await checkReady();
      res.json({ status: 'OK' });
    } catch {
      res.status(503).json({
        error: {
          code: 'TEMPORARY_UNAVAILABLE',
          message: 'Service unavailable',
          requestId: String(res.getHeader('X-Request-Id')),
        },
      });
    }
  });
  // Explicit injection only; the production entry point does not yet enable auth routes.
  if (identityRouter) app.use(['/api/auth', '/api/v1/me'], identityRouter);
  // Controlled injection only. No existing startup entry point mounts configuration routes.
  if (runtimeConfigReadRouter) app.use('/api/v1/config/limits', runtimeConfigReadRouter);
  if (runtimeConfigAdminRouter)
    app.use(
      ['/api/v1/admin/config/limits', '/api/v1/admin/config/history'],
      runtimeConfigAdminRouter,
    );
  // Explicit controlled injection only; no startup path enables document uploads.
  if (documentUploadRouter) app.use(documentUploadRouter);
  if (documentFileRouters) {
    for (const router of documentFileRouters) app.use(router);
  }
  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'RESOURCE_UNAVAILABLE',
        message: 'Resource unavailable',
        requestId: String(res.getHeader('X-Request-Id')),
      },
    });
  });
  return app;
}
