import { Module } from '@nestjs/common';
import { InternalController } from './internal.controller';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';
import { TokenModule } from '../token/token.module';
import { IdentityModule } from '../identity/identity.module';

@Module({
  imports: [TokenModule, IdentityModule],
  controllers: [InternalController],
  providers: [InternalApiKeyGuard],
})
export class InternalModule {}
