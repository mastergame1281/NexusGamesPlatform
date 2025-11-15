import { Router, Request, Response } from 'express';
import { requireRoles } from '../middleware/auth';
import { ServiceRegistry } from '../services/service-registry';
import { RedisClient } from '../services/redis';
import axios from 'axios';
import { config } from '../config';

export const adminRouter = Router();

// Apply admin role requirement to all routes
adminRouter.use(requireRoles('admin'));

const serviceRegistry = new ServiceRegistry();
const redisClient = new RedisClient();

/**
 * Get all registered services
 */
adminRouter.get('/services', async (req: Request, res: Response) => {
  try {
    const response = await axios.get(`${config.kong.adminUrl}/services`);
    res.json(response.data);
  } catch (error: any) {
    res.status(500).json({
      error: 'Failed to fetch services',
      message: error.message,
    });
  }
});

/**
 * Get all routes
 */
adminRouter.get('/routes', async (req: Request, res: Response) => {
  try {
    const response = await axios.get(`${config.kong.adminUrl}/routes`);
    res.json(response.data);
  } catch (error: any) {
    res.status(500).json({
      error: 'Failed to fetch routes',
      message: error.message,
    });
  }
});

/**
 * Get Kong Gateway status
 */
adminRouter.get('/kong/status', async (req: Request, res: Response) => {
  try {
    const response = await axios.get(`${config.kong.adminUrl}/status`);
    res.json(response.data);
  } catch (error: any) {
    res.status(500).json({
      error: 'Failed to fetch Kong status',
      message: error.message,
    });
  }
});

/**
 * Get all plugins
 */
adminRouter.get('/plugins', async (req: Request, res: Response) => {
  try {
    const response = await axios.get(`${config.kong.adminUrl}/plugins`);
    res.json(response.data);
  } catch (error: any) {
    res.status(500).json({
      error: 'Failed to fetch plugins',
      message: error.message,
    });
  }
});

/**
 * Create a new service in Kong
 */
adminRouter.post('/services', async (req: Request, res: Response) => {
  try {
    const response = await axios.post(`${config.kong.adminUrl}/services`, req.body);
    res.json(response.data);
  } catch (error: any) {
    res.status(500).json({
      error: 'Failed to create service',
      message: error.message,
    });
  }
});

/**
 * Create a new route in Kong
 */
adminRouter.post('/routes', async (req: Request, res: Response) => {
  try {
    const response = await axios.post(`${config.kong.adminUrl}/routes`, req.body);
    res.json(response.data);
  } catch (error: any) {
    res.status(500).json({
      error: 'Failed to create route',
      message: error.message,
    });
  }
});

/**
 * Enable a plugin
 */
adminRouter.post('/plugins', async (req: Request, res: Response) => {
  try {
    const response = await axios.post(`${config.kong.adminUrl}/plugins`, req.body);
    res.json(response.data);
  } catch (error: any) {
    res.status(500).json({
      error: 'Failed to enable plugin',
      message: error.message,
    });
  }
});

/**
 * Flush Redis cache
 */
adminRouter.post('/cache/flush', async (req: Request, res: Response) => {
  try {
    const client = redisClient.getClient();
    await client.flushdb();
    res.json({ message: 'Cache flushed successfully' });
  } catch (error: any) {
    res.status(500).json({
      error: 'Failed to flush cache',
      message: error.message,
    });
  }
});

export default adminRouter;
