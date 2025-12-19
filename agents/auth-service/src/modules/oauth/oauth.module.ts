import { Module, DynamicModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { OauthService } from './oauth.service';
import { OauthController } from './oauth.controller';
import { GoogleStrategy } from './strategies/google.strategy';
import { FacebookStrategy } from './strategies/facebook.strategy';
import { SamlStrategy } from './strategies/saml.strategy';
import { TokenModule } from '../token/token.module';

@Module({})
export class OauthModule {
  static forRoot(): DynamicModule {
    return {
      module: OauthModule,
      imports: [ConfigModule, TokenModule],
      controllers: [OauthController],
      providers: [
        OauthService,
        {
          provide: GoogleStrategy,
          useFactory: (configService: ConfigService) => {
            const clientId = configService.get<string>('GOOGLE_CLIENT_ID');
            if (clientId) {
              return new GoogleStrategy(configService);
            }
            return null;
          },
          inject: [ConfigService],
        },
        {
          provide: FacebookStrategy,
          useFactory: (configService: ConfigService) => {
            const appId = configService.get<string>('FACEBOOK_APP_ID');
            if (appId) {
              return new FacebookStrategy(configService);
            }
            return null;
          },
          inject: [ConfigService],
        },
        {
          provide: SamlStrategy,
          useFactory: (configService: ConfigService) => {
            const entryPoint = configService.get<string>('SAML_ENTRY_POINT');
            if (entryPoint) {
              return new SamlStrategy(configService);
            }
            return null;
          },
          inject: [ConfigService],
        },
      ],
      exports: [OauthService],
    };
  }
}
