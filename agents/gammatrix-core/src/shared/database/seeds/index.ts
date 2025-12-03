import { DataSource } from 'typeorm';

// Bonus seeds removed - now managed by bonus-engine microservice

export async function runSeeds(dataSource: DataSource) {
  console.log('🌱 Running database seeds...');

  try {
    // Add new seeds here as needed
    // Bonus data is now seeded by bonus-engine microservice
    console.log('✅ All seeds completed successfully');
  } catch (error) {
    console.error('❌ Seed failed:', error);
    throw error;
  }
}
