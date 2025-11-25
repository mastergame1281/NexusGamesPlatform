import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GscSignatureUtil } from '../aggregator/gsc/gsc-signature.util';
import { GSC_ACTIONS } from '../aggregator/gsc/gsc.config';

@Injectable()
export class GscCallbackAuthGuard implements CanActivate {
  private readonly logger = new Logger(GscCallbackAuthGuard.name);

  constructor(private configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const { operator_code, sign, request_time } = request.body;

    // Debug: Log raw request body
    this.logger.debug(`[RAW CALLBACK REQUEST] Path: ${request.path}, Body: ${JSON.stringify(request.body)}`);
    this.logger.debug(`[RAW CALLBACK HEADERS] ${JSON.stringify(request.headers)}`);


    // 1. Verify operator_code matches config
    const expectedOperatorCode = this.configService.get<string>('GSC_OPERATOR_CODE');
    if (operator_code !== expectedOperatorCode) {
      this.logger.warn(`Invalid operator code: ${operator_code}`);
      throw new UnauthorizedException('Invalid operator code');
    }

    // 2. Verify request_time is within acceptable window (5 minutes)
    // TEMPORARILY DISABLED FOR DEBUGGING - GSC sending old timestamps
    // if (!GscSignatureUtil.isRequestTimeValid(request_time, 5)) {
    //   this.logger.warn(`Request time expired: ${request_time}`);
    //   throw new UnauthorizedException('Request time expired');
    // }
    this.logger.debug(`Timestamp validation DISABLED - request_time: ${request_time}`);

    // 3. Verify IP is in whitelist
    const clientIp = this.getClientIp(request);
    if (!this.isIpWhitelisted(clientIp)) {
      this.logger.warn(`IP not whitelisted: ${clientIp}`);
      throw new UnauthorizedException('IP not whitelisted');
    }

    // 4. Verify signature
    const action = this.getActionFromPath(request.path);
    const secretKey = this.configService.get<string>('GSC_SECRET_KEY') || '';

    const isValid = GscSignatureUtil.verifyCallbackSignature(
      operator_code,
      secretKey,
      action,
      request_time,
      sign
    );

    if (!isValid) {
      this.logger.warn(`Invalid signature for action: ${action}`);
      throw new UnauthorizedException('Invalid signature');
    }

    return true;
  }

  private getActionFromPath(path: string): string {
    if (path.includes('/balance')) return GSC_ACTIONS.BALANCE;
    if (path.includes('/withdraw')) return GSC_ACTIONS.WITHDRAW;
    if (path.includes('/deposit')) return GSC_ACTIONS.DEPOSIT;
    if (path.includes('/pushbetdata')) return GSC_ACTIONS.PUSH_BET_DATA;

    throw new UnauthorizedException('Unknown action');
  }

  private getClientIp(request: any): string {
    return (
      request.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      request.headers['x-real-ip'] ||
      request.connection?.remoteAddress ||
      request.socket?.remoteAddress ||
      ''
    );
  }

  private isIpWhitelisted(clientIp: string): boolean {
    const whitelistStr = this.configService.get<string>('GSC_IP_WHITELIST', '');

    // If no whitelist configured, allow all (for development)
    if (!whitelistStr) {
      this.logger.warn('No IP whitelist configured, allowing all IPs');
      return true;
    }

    const whitelist = whitelistStr.split(',').map(ip => ip.trim());
    return whitelist.includes(clientIp);
  }
}
