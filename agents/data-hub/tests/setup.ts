import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export default async () => {
  console.log('Starting Kafka cluster for tests...');

  try {
    // Start docker-compose services
    await execAsync('docker-compose up -d', {
      cwd: process.cwd(),
    });

    // Wait for Kafka to be ready
    console.log('Waiting for Kafka cluster to be ready...');
    await new Promise(resolve => setTimeout(resolve, 30000));

    console.log('Kafka cluster is ready');
  } catch (error) {
    console.error('Failed to start Kafka cluster:', error);
    throw error;
  }
};
