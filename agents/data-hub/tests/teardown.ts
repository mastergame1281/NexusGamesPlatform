import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export default async () => {
  console.log('Stopping Kafka cluster...');

  try {
    // Stop docker-compose services
    await execAsync('docker-compose down', {
      cwd: process.cwd(),
    });

    console.log('Kafka cluster stopped');
  } catch (error) {
    console.error('Failed to stop Kafka cluster:', error);
  }
};
