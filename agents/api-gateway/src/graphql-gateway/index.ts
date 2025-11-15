import { ApolloServer } from '@apollo/server';
import { startStandaloneServer } from '@apollo/server/standalone';
import { ApolloGateway, IntrospectAndCompose } from '@apollo/gateway';
import { config } from '../config';
import { logger } from '../utils/logger';

/**
 * GraphQL Federation Gateway
 * Stitches together multiple GraphQL services into a unified API
 */
export class GraphQLGatewayServer {
  private server: ApolloServer | null = null;

  async initialize(): Promise<void> {
    try {
      // Configure federated services
      const gateway = new ApolloGateway({
        supergraphSdl: new IntrospectAndCompose({
          subgraphs: [
            {
              name: 'analytics',
              url: config.services.analytics,
            },
            {
              name: 'casino',
              url: config.services.casino,
            },
            {
              name: 'bonus',
              url: config.services.bonus,
            },
            {
              name: 'money',
              url: config.services.money,
            },
          ],
          // Poll for schema updates every 10 seconds
          pollIntervalInMs: 10000,
        }),
      });

      this.server = new ApolloServer({
        gateway,
        introspection: config.graphql.introspection,
        plugins: [
          {
            async requestDidStart() {
              return {
                async didEncounterErrors(requestContext) {
                  logger.error('GraphQL errors', {
                    errors: requestContext.errors,
                    query: requestContext.request.query,
                    variables: requestContext.request.variables,
                  });
                },
                async willSendResponse(requestContext) {
                  logger.info('GraphQL response', {
                    operationName: requestContext.request.operationName,
                  });
                },
              };
            },
          },
        ],
      });

      logger.info('GraphQL Federation Gateway initialized');
    } catch (error) {
      logger.error('Failed to initialize GraphQL Gateway', error);
      throw error;
    }
  }

  async start(): Promise<void> {
    if (!this.server) {
      await this.initialize();
    }

    const { url } = await startStandaloneServer(this.server!, {
      listen: { port: config.graphql.port },
      context: async ({ req }) => {
        // Extract auth token and user info
        const token = req.headers.authorization?.replace('Bearer ', '');

        return {
          token,
          headers: req.headers,
        };
      },
    });

    logger.info(`🚀 GraphQL Gateway ready at ${url}`);
  }

  async stop(): Promise<void> {
    if (this.server) {
      await this.server.stop();
      logger.info('GraphQL Gateway stopped');
    }
  }
}

// Start the gateway if this file is run directly
if (require.main === module) {
  const gateway = new GraphQLGatewayServer();
  gateway.start().catch((error) => {
    logger.error('Failed to start GraphQL Gateway', error);
    process.exit(1);
  });
}

export default GraphQLGatewayServer;
