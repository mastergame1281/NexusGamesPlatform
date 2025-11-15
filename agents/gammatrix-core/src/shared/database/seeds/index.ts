import { DataSource } from 'typeorm';
import { seedBonusData } from './bonus.seed';

export async function runSeeds(dataSource: DataSource) {
  console.log('🌱 Running database seeds...');

  try {
    await seedBonusData(dataSource);
    console.log('✅ All seeds completed successfully');
  } catch (error) {
    console.error('❌ Seed failed:', error);
    throw error;
  }
}
