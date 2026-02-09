import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ServiceAuthGuard } from './service-auth.guard';
import { ServiceOrJwtAuthGuard } from '../../../common/guards/service-or-jwt-auth.guard';

/**
 * Shared module for guards that need JwtService
 * Import this module wherever ServiceAuthGuard or ServiceOrJwtAuthGuard is used
 */
@Module({
  imports: [
    ConfigModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get('JWT_SECRET'),
        signOptions: {
          expiresIn: config.get('JWT_EXPIRES_IN', '15m'),
        },
      }),
    }),
  ],
  providers: [ServiceAuthGuard, ServiceOrJwtAuthGuard],
  exports: [ServiceAuthGuard, ServiceOrJwtAuthGuard, JwtModule],
})
export class GuardModule {}
