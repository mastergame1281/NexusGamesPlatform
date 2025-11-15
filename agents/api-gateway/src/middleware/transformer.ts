import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

export interface TransformRule {
  type: 'add' | 'remove' | 'rename' | 'replace';
  target: 'header' | 'body' | 'query';
  key: string;
  value?: any;
  newKey?: string;
  condition?: (req: Request) => boolean;
}

/**
 * Request Transformer Middleware
 * Transform incoming requests before forwarding to downstream services
 */
export class RequestTransformer {
  private rules: TransformRule[] = [];

  addRule(rule: TransformRule): this {
    this.rules.push(rule);
    return this;
  }

  middleware() {
    return (req: Request, res: Response, next: NextFunction): void => {
      try {
        for (const rule of this.rules) {
          // Check condition if exists
          if (rule.condition && !rule.condition(req)) {
            continue;
          }

          this.applyRule(req, rule);
        }
        next();
      } catch (error) {
        logger.error('Request transformation error', error);
        next(error);
      }
    };
  }

  private applyRule(req: Request, rule: TransformRule): void {
    switch (rule.target) {
      case 'header':
        this.transformHeaders(req, rule);
        break;
      case 'body':
        this.transformBody(req, rule);
        break;
      case 'query':
        this.transformQuery(req, rule);
        break;
    }
  }

  private transformHeaders(req: Request, rule: TransformRule): void {
    switch (rule.type) {
      case 'add':
        if (rule.value !== undefined) {
          req.headers[rule.key.toLowerCase()] = rule.value;
        }
        break;
      case 'remove':
        delete req.headers[rule.key.toLowerCase()];
        break;
      case 'rename':
        if (rule.newKey) {
          const value = req.headers[rule.key.toLowerCase()];
          delete req.headers[rule.key.toLowerCase()];
          req.headers[rule.newKey.toLowerCase()] = value;
        }
        break;
      case 'replace':
        if (rule.value !== undefined) {
          req.headers[rule.key.toLowerCase()] = rule.value;
        }
        break;
    }
  }

  private transformBody(req: Request, rule: TransformRule): void {
    if (!req.body || typeof req.body !== 'object') {
      return;
    }

    switch (rule.type) {
      case 'add':
        if (rule.value !== undefined) {
          req.body[rule.key] = rule.value;
        }
        break;
      case 'remove':
        delete req.body[rule.key];
        break;
      case 'rename':
        if (rule.newKey) {
          req.body[rule.newKey] = req.body[rule.key];
          delete req.body[rule.key];
        }
        break;
      case 'replace':
        if (rule.value !== undefined) {
          req.body[rule.key] = rule.value;
        }
        break;
    }
  }

  private transformQuery(req: Request, rule: TransformRule): void {
    switch (rule.type) {
      case 'add':
        if (rule.value !== undefined) {
          req.query[rule.key] = rule.value;
        }
        break;
      case 'remove':
        delete req.query[rule.key];
        break;
      case 'rename':
        if (rule.newKey) {
          req.query[rule.newKey] = req.query[rule.key];
          delete req.query[rule.key];
        }
        break;
      case 'replace':
        if (rule.value !== undefined) {
          req.query[rule.key] = rule.value;
        }
        break;
    }
  }
}

/**
 * Response Transformer Middleware
 * Transform outgoing responses before sending to client
 */
export class ResponseTransformer {
  private rules: TransformRule[] = [];

  addRule(rule: TransformRule): this {
    this.rules.push(rule);
    return this;
  }

  middleware() {
    return (req: Request, res: Response, next: NextFunction): void => {
      const originalJson = res.json.bind(res);
      const originalSend = res.send.bind(res);

      // Override res.json
      res.json = (body: any): Response => {
        const transformedBody = this.transformResponseBody(body, req);
        this.transformResponseHeaders(res, req);
        return originalJson(transformedBody);
      };

      // Override res.send
      res.send = (body: any): Response => {
        this.transformResponseHeaders(res, req);

        // Try to parse and transform JSON responses
        if (typeof body === 'string') {
          try {
            const parsed = JSON.parse(body);
            const transformed = this.transformResponseBody(parsed, req);
            return originalSend(JSON.stringify(transformed));
          } catch {
            // Not JSON, send as-is
            return originalSend(body);
          }
        }

        return originalSend(body);
      };

      next();
    };
  }

  private transformResponseBody(body: any, req: Request): any {
    if (!body || typeof body !== 'object') {
      return body;
    }

    let transformed = { ...body };

    for (const rule of this.rules) {
      if (rule.target !== 'body') continue;
      if (rule.condition && !rule.condition(req)) continue;

      switch (rule.type) {
        case 'add':
          if (rule.value !== undefined) {
            transformed[rule.key] = rule.value;
          }
          break;
        case 'remove':
          delete transformed[rule.key];
          break;
        case 'rename':
          if (rule.newKey) {
            transformed[rule.newKey] = transformed[rule.key];
            delete transformed[rule.key];
          }
          break;
        case 'replace':
          if (rule.value !== undefined) {
            transformed[rule.key] = rule.value;
          }
          break;
      }
    }

    return transformed;
  }

  private transformResponseHeaders(res: Response, req: Request): void {
    for (const rule of this.rules) {
      if (rule.target !== 'header') continue;
      if (rule.condition && !rule.condition(req)) continue;

      switch (rule.type) {
        case 'add':
          if (rule.value !== undefined) {
            res.setHeader(rule.key, rule.value);
          }
          break;
        case 'remove':
          res.removeHeader(rule.key);
          break;
        case 'replace':
          if (rule.value !== undefined) {
            res.setHeader(rule.key, rule.value);
          }
          break;
      }
    }
  }
}

/**
 * Pre-configured transformers for common use cases
 */

// Add standard gateway headers
export const addGatewayHeaders = new RequestTransformer()
  .addRule({
    type: 'add',
    target: 'header',
    key: 'X-Gateway',
    value: 'Nexus-API-Gateway',
  })
  .addRule({
    type: 'add',
    target: 'header',
    key: 'X-Gateway-Version',
    value: '1.0.0',
  });

// Add timestamp to responses
export const addResponseTimestamp = new ResponseTransformer()
  .addRule({
    type: 'add',
    target: 'body',
    key: '_metadata',
    value: { timestamp: new Date().toISOString() },
  });

// Remove sensitive headers from proxied requests
export const removeSensitiveHeaders = new RequestTransformer()
  .addRule({
    type: 'remove',
    target: 'header',
    key: 'cookie',
  })
  .addRule({
    type: 'remove',
    target: 'header',
    key: 'set-cookie',
  });
