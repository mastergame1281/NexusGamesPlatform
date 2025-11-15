export const typeDefs = `#graphql
  type GameEvent {
    eventId: String!
    eventType: String!
    timestamp: Float!
    playerId: String!
    sessionId: String!
    gameId: String!
    partnerId: String!
    currency: String!
    betAmount: Float
    winAmount: Float
    balance: Float!
    metadata: JSON
  }

  type TransactionEvent {
    transactionId: String!
    transactionType: String!
    timestamp: Float!
    playerId: String!
    partnerId: String!
    currency: String!
    amount: Float!
    balanceBefore: Float!
    balanceAfter: Float!
    status: String!
    referenceId: String
    metadata: JSON
  }

  type MetricEvent {
    metricId: String!
    metricName: String!
    timestamp: Float!
    value: Float!
    aggregationType: String!
    windowType: String!
    windowSizeMs: Float!
    dimensions: JSON!
    tags: [String!]!
  }

  type Query {
    health: String!
  }

  type Mutation {
    publishGameEvent(input: GameEventInput!): Boolean!
    publishTransaction(input: TransactionInput!): Boolean!
  }

  type Subscription {
    gameEvents(playerId: String, gameId: String): GameEvent!
    transactions(playerId: String): TransactionEvent!
    metrics(metricName: String): MetricEvent!
  }

  input GameEventInput {
    eventType: String!
    playerId: String!
    sessionId: String!
    gameId: String!
    partnerId: String!
    currency: String!
    betAmount: Float
    winAmount: Float
    balance: Float!
    metadata: JSON
  }

  input TransactionInput {
    transactionId: String!
    transactionType: String!
    playerId: String!
    partnerId: String!
    currency: String!
    amount: Float!
    balanceBefore: Float!
    balanceAfter: Float!
    status: String!
    referenceId: String
    metadata: JSON
  }

  scalar JSON
`;

export const resolvers = {
  Query: {
    health: () => 'OK',
  },

  Mutation: {
    publishGameEvent: async (_: any, { input }: any, { eventProducer }: any) => {
      await eventProducer.publishGameEvent(input);
      return true;
    },

    publishTransaction: async (_: any, { input }: any, { eventProducer }: any) => {
      await eventProducer.publishTransaction(input);
      return true;
    },
  },

  Subscription: {
    gameEvents: {
      subscribe: (_: any, args: any, { pubsub }: any) => {
        return pubsub.asyncIterator(['GAME_EVENT']);
      },
    },

    transactions: {
      subscribe: (_: any, args: any, { pubsub }: any) => {
        return pubsub.asyncIterator(['TRANSACTION']);
      },
    },

    metrics: {
      subscribe: (_: any, args: any, { pubsub }: any) => {
        return pubsub.asyncIterator(['METRIC']);
      },
    },
  },
};
