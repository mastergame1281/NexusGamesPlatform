import { Router, Request, Response } from 'express';
import axios from 'axios';
import { logger } from '../utils/logger';

export const authProxyRouter = Router();

/**
 * Proxy all auth requests directly to auth-service
 * Handles /v1/auth/* routes
 */
authProxyRouter.all('/v1/auth/*', async (req: Request, res: Response) => {
  try {
    const path = req.url; // Full path including /v1/auth/*
    const authServiceUrl = process.env.AUTH_SERVICE_URL || 'http://auth-service-nexusgames-service.applications.svc.cluster.local:3000';
    const targetUrl = `${authServiceUrl}/api${path}`;

    logger.info('Proxying auth request', {
      method: req.method,
      path,
      targetUrl,
      requestId: (req as any).requestId,
    });

    // Forward request to auth service
    const response = await axios({
      method: req.method,
      url: targetUrl,
      headers: {
        ...req.headers,
        'x-forwarded-for': req.ip,
        'x-request-id': (req as any).requestId,
        host: undefined, // Remove host header to avoid conflicts
      },
      data: req.body,
      params: req.query,
      timeout: 30000,
      validateStatus: () => true, // Don't throw on any status
    });

    // Forward response
    res.status(response.status).json(response.data);
  } catch (error: any) {
    logger.error('Auth proxy error', {
      error: error.message,
      path: req.url,
      requestId: (req as any).requestId,
    });

    res.status(502).json({
      error: 'Bad Gateway',
      message: 'Failed to proxy request to auth service',
    });
  }
});

export default authProxyRouter;
