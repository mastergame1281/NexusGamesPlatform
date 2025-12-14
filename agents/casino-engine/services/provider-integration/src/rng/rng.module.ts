import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RngService } from './rng.service';
import { RngController } from './rng.controller';
import { RngAuditLog } from './entities/rng-audit.entity';

/**
 * GLI-19 §3 Compliant RNG Module
 * Provides cryptographically secure random number generation
 * with comprehensive audit trail
 */
@Module({
  imports: [TypeOrmModule.forFeature([RngAuditLog])],
  controllers: [RngController],
  providers: [RngService],
  exports: [RngService],
})
export class RngModule {}
