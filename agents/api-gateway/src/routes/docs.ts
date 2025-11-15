import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yamljs';
import path from 'path';
import { logger } from '../utils/logger';

export const docsRouter = Router();

try {
  // Load OpenAPI specification
  const openApiPath = path.join(__dirname, '../../docs/openapi.yml');
  const swaggerDocument = YAML.load(openApiPath);

  // Swagger UI options
  const swaggerOptions = {
    customCss: `
      .swagger-ui .topbar { display: none; }
      .swagger-ui .info .title { color: #4A5568; }
      .swagger-ui .info { margin: 30px 0; }
    `,
    customSiteTitle: 'Nexus Games API Gateway - Documentation',
    customfavIcon: '/favicon.ico',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      filter: true,
      syntaxHighlight: {
        activate: true,
        theme: 'monokai',
      },
    },
  };

  // Serve Swagger UI
  docsRouter.use('/swagger', swaggerUi.serve);
  docsRouter.get('/swagger', swaggerUi.setup(swaggerDocument, swaggerOptions));

  // Serve raw OpenAPI spec
  docsRouter.get('/openapi.json', (req, res) => {
    res.json(swaggerDocument);
  });

  docsRouter.get('/openapi.yml', (req, res) => {
    res.type('text/yaml');
    res.sendFile(openApiPath);
  });

  // Documentation landing page
  docsRouter.get('/', (req, res) => {
    res.send(`
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Nexus Games API Gateway - Documentation</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
          }
          .container {
            background: white;
            border-radius: 12px;
            box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            max-width: 900px;
            width: 100%;
            padding: 60px;
          }
          h1 {
            color: #2D3748;
            font-size: 2.5rem;
            margin-bottom: 10px;
          }
          .subtitle {
            color: #718096;
            font-size: 1.1rem;
            margin-bottom: 40px;
          }
          .grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
            gap: 20px;
            margin-top: 40px;
          }
          .card {
            background: #F7FAFC;
            border: 2px solid #E2E8F0;
            border-radius: 8px;
            padding: 24px;
            text-decoration: none;
            color: inherit;
            transition: all 0.3s ease;
          }
          .card:hover {
            border-color: #667eea;
            transform: translateY(-4px);
            box-shadow: 0 10px 30px rgba(102, 126, 234, 0.2);
          }
          .card-title {
            font-size: 1.25rem;
            font-weight: 600;
            color: #2D3748;
            margin-bottom: 8px;
          }
          .card-desc {
            color: #718096;
            font-size: 0.9rem;
            line-height: 1.5;
          }
          .badge {
            display: inline-block;
            background: #667eea;
            color: white;
            padding: 4px 12px;
            border-radius: 12px;
            font-size: 0.75rem;
            font-weight: 600;
            margin-top: 12px;
          }
          .info-section {
            background: #EDF2F7;
            padding: 20px;
            border-radius: 8px;
            margin: 30px 0;
          }
          .info-section h3 {
            color: #2D3748;
            margin-bottom: 12px;
          }
          .info-section ul {
            list-style: none;
            padding-left: 0;
          }
          .info-section li {
            color: #4A5568;
            padding: 8px 0;
            border-bottom: 1px solid #CBD5E0;
          }
          .info-section li:last-child {
            border-bottom: none;
          }
          code {
            background: #2D3748;
            color: #68D391;
            padding: 2px 6px;
            border-radius: 4px;
            font-family: 'Courier New', monospace;
            font-size: 0.85rem;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>🚀 Nexus Games API Gateway</h1>
          <p class="subtitle">Enterprise API Gateway & Management Platform</p>

          <div class="info-section">
            <h3>📋 Quick Links</h3>
            <ul>
              <li><strong>Base URL:</strong> <code>${req.protocol}://${req.get('host')}</code></li>
              <li><strong>API Version:</strong> <code>v1.0.0</code></li>
              <li><strong>Environment:</strong> <code>${process.env.NODE_ENV || 'development'}</code></li>
            </ul>
          </div>

          <div class="grid">
            <a href="/docs/swagger" class="card">
              <div class="card-title">📖 Interactive API Docs</div>
              <div class="card-desc">
                Explore and test all API endpoints with Swagger UI
              </div>
              <span class="badge">Swagger UI</span>
            </a>

            <a href="/docs/openapi.json" class="card">
              <div class="card-title">📄 OpenAPI Spec (JSON)</div>
              <div class="card-desc">
                Download the OpenAPI 3.0 specification in JSON format
              </div>
              <span class="badge">OpenAPI 3.0</span>
            </a>

            <a href="/docs/openapi.yml" class="card">
              <div class="card-title">📝 OpenAPI Spec (YAML)</div>
              <div class="card-desc">
                Download the OpenAPI 3.0 specification in YAML format
              </div>
              <span class="badge">YAML</span>
            </a>

            <a href="/health" class="card">
              <div class="card-title">💚 Health Check</div>
              <div class="card-desc">
                Check the gateway health and availability status
              </div>
              <span class="badge">System</span>
            </a>

            <a href="/metrics" class="card">
              <div class="card-title">📊 Metrics</div>
              <div class="card-desc">
                View Prometheus metrics for monitoring
              </div>
              <span class="badge">Monitoring</span>
            </a>

            <a href="http://localhost:16686" target="_blank" class="card">
              <div class="card-title">🔍 Jaeger Tracing</div>
              <div class="card-desc">
                View distributed tracing and request flows
              </div>
              <span class="badge">External</span>
            </a>
          </div>

          <div class="info-section" style="margin-top: 40px;">
            <h3>🔐 Authentication</h3>
            <p style="color: #4A5568; margin-top: 10px;">
              All API endpoints require authentication. Include your JWT token in the Authorization header:
            </p>
            <p style="margin-top: 10px;">
              <code>Authorization: Bearer YOUR_JWT_TOKEN</code>
            </p>
          </div>
        </div>
      </body>
      </html>
    `);
  });

  logger.info('Documentation routes initialized');
} catch (error) {
  logger.error('Failed to load OpenAPI documentation', error);

  docsRouter.get('/', (req, res) => {
    res.status(500).json({
      error: 'Documentation not available',
      message: 'Failed to load OpenAPI specification',
    });
  });
}

export default docsRouter;
