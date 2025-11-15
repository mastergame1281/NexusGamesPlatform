/**
 * Load testing script for DataHub
 */

const API_URL = 'http://localhost:3000';

interface LoadTestConfig {
  eventsPerSecond: number;
  durationSeconds: number;
  batchSize: number;
}

class LoadTester {
  private config: LoadTestConfig;
  private totalSent = 0;
  private totalErrors = 0;
  private startTime = 0;

  constructor(config: LoadTestConfig) {
    this.config = config;
  }

  async run() {
    console.log('Starting load test...');
    console.log(`Target: ${this.config.eventsPerSecond} events/second`);
    console.log(`Duration: ${this.config.durationSeconds} seconds`);
    console.log(`Batch size: ${this.config.batchSize}\n`);

    this.startTime = Date.now();
    const interval = 1000 / (this.config.eventsPerSecond / this.config.batchSize);

    const timer = setInterval(async () => {
      const elapsed = (Date.now() - this.startTime) / 1000;

      if (elapsed >= this.config.durationSeconds) {
        clearInterval(timer);
        this.printResults();
        return;
      }

      await this.sendBatch();
    }, interval);

    // Print stats every second
    setInterval(() => this.printStats(), 1000);
  }

  private async sendBatch() {
    const events = Array.from({ length: this.config.batchSize }, () =>
      this.generateEvent()
    );

    try {
      const response = await fetch(`${API_URL}/api/events/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events }),
      });

      if (response.ok) {
        this.totalSent += this.config.batchSize;
      } else {
        this.totalErrors++;
      }
    } catch (error) {
      this.totalErrors++;
    }
  }

  private generateEvent() {
    const gameIds = ['slots-fortune', 'slots-mega', 'roulette-royal', 'blackjack-pro'];
    const currencies = ['USD', 'EUR', 'GBP'];

    return {
      topic: 'game-events',
      key: `player-${Math.floor(Math.random() * 1000)}`,
      data: {
        eventType: 'BET_PLACED',
        playerId: `player-${Math.floor(Math.random() * 1000)}`,
        sessionId: `session-${Date.now()}-${Math.random()}`,
        gameId: gameIds[Math.floor(Math.random() * gameIds.length)],
        partnerId: `partner-${Math.floor(Math.random() * 10) + 1}`,
        currency: currencies[Math.floor(Math.random() * currencies.length)],
        betAmount: Math.floor(Math.random() * 10000) + 100,
        balance: Math.floor(Math.random() * 100000),
        metadata: {},
      },
    };
  }

  private printStats() {
    const elapsed = (Date.now() - this.startTime) / 1000;
    const rate = Math.floor(this.totalSent / elapsed);
    const errorRate = ((this.totalErrors / (this.totalSent + this.totalErrors)) * 100).toFixed(2);

    process.stdout.write(
      `\rSent: ${this.totalSent} | Rate: ${rate}/s | Errors: ${this.totalErrors} (${errorRate}%) | Elapsed: ${elapsed.toFixed(1)}s`
    );
  }

  private printResults() {
    const duration = (Date.now() - this.startTime) / 1000;
    const avgRate = Math.floor(this.totalSent / duration);

    console.log('\n\n=== Load Test Results ===');
    console.log(`Total events sent: ${this.totalSent}`);
    console.log(`Total errors: ${this.totalErrors}`);
    console.log(`Duration: ${duration.toFixed(2)}s`);
    console.log(`Average rate: ${avgRate} events/second`);
    console.log(`Success rate: ${((this.totalSent / (this.totalSent + this.totalErrors)) * 100).toFixed(2)}%`);
  }
}

// Configuration
const config: LoadTestConfig = {
  eventsPerSecond: 1000,
  durationSeconds: 60,
  batchSize: 100,
};

// Run test
const tester = new LoadTester(config);
tester.run();
