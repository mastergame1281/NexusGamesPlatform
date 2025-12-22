import { Router } from 'express';
import { proxyRouter } from './proxy';
import { adminRouter } from './admin';
import { docsRouter } from './docs';
import { authProxyRouter } from './auth-proxy';

export const router = Router();

// Auth routes (proxy to auth-service) - must be before generic proxy
router.use(authProxyRouter);

// Admin routes (internal use)
router.use('/admin', adminRouter);

// Proxy routes (forward to downstream services)
router.use('/proxy', proxyRouter);

// API version
router.get('/version', (req, res) => {
  res.json({
    version: '1.0.0',
    name: 'Nexus Games API Gateway',
    timestamp: new Date().toISOString(),
  });
});

export { docsRouter };
export default router;
