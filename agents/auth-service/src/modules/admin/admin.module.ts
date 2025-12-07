import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { IdentityModule } from '../identity/identity.module';
import { TokenModule } from '../token/token.module';

@Module({
  imports: [IdentityModule, TokenModule],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
