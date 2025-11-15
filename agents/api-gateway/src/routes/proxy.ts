import { Router, Request, Response } from 'express';
import axios from 'axios';
import { ServiceRegistry } from '../services/service-registry';
import { logger } from '../utils/logger';
import { createSpan } from '../monitoring/tracing';

export const proxyRouter = Router();
const serviceRegistry = new ServiceRegistry();

/**
 * Generic proxy route for forwarding requests to downstream services
 */
proxyRouter.all('/:serviceName/*', async (req: Request, res: Response) => {
  const span = createSpan('proxy_request');
  span.setTag('service.name', req.params.serviceName);
  span.setTag('http.method', req.method);
  span.setTag('http.url', req.url);

  try {
    const { serviceName } = req.params;
    const path = req.params[0];

    // Get service from registry
    const service = await serviceRegistry.getService(serviceName);

    if (!service) {
      span.setTag('error', true);
      span.log({ event: 'service_not_found', serviceName });
      res.status(404).json({
        error: 'Service Not Found',
        message: `Service '${serviceName}' not found in registry`,
      });
      span.finish();
      return;
    }

    // Build target URL
    const targetUrl = `http://${service.address}:${service.port}/${path}`;
    span.setTag('target.url', targetUrl);

    logger.info('Proxying request', {
      serviceName,
      targetUrl,
      method: req.method,
      requestId: req.requestId,
    });

    // Forward request to downstream service
    const response = await axios({
      method: req.method,
      url: targetUrl,
      headers: {
        ...req.headers,
        'x-forwarded-for': req.ip,
        'x-request-id': req.requestId,
      },
      data: req.body,
      params: req.query,
      timeout: 30000,
      validateStatus: () => true, // Don't throw on any status
    });

    // Forward response
    res.status(response.status).json(response.data);

    span.setTag('http.status_code', response.status);
    span.finish();
  } catch (error: any) {
    logger.error('Proxy error', {
      error: error.message,
      serviceName: req.params.serviceName,
      requestId: req.requestId,
    });

    span.setTag('error', true);
    span.log({ event: 'error', message: error.message });

    res.status(502).json({
      error: 'Bad Gateway',
      message: 'Failed to proxy request to downstream service',
    });

    span.finish();
  }
});

export default proxyRouter;
