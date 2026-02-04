import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { IdentityService } from './identity.service';
import { IdentityController } from './identity.controller';
import { TokenModule } from '../token/token.module';
import { SessionModule } from '../session/session.module';
import { RbacModule } from '../rbac/rbac.module';
import { User } from './entities/user.entity';
import { EmailOtp } from './entities/email-otp.entity';
import { UserRepository } from './repositories/user.repository';
import { EmailOtpRepository } from './repositories/email-otp.repository';
import { KnockEmailService } from './services/knock-email.service';
import { EmailVerificationService } from './services/email-verification.service';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([User, EmailOtp]),
    HttpModule.register({
      timeout: 10000,
      maxRedirects: 3,
    }),
    TokenModule,
    SessionModule,
    forwardRef(() => RbacModule),
  ],
  controllers: [IdentityController],
  providers: [IdentityService, UserRepository, EmailOtpRepository, KnockEmailService, EmailVerificationService],
  exports: [IdentityService, UserRepository, EmailOtpRepository, EmailVerificationService],
})
export class IdentityModule {}
