import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';
import * as jwt from 'jsonwebtoken';

export interface JwtPayload {
  sub: string;
  email?: string;
  tenantId?: string;
  roles?: string[];
  iat?: number;
  exp?: number;
}

@Injectable()
export class WsJwtGuard implements CanActivate {
  private readonly logger = new Logger(WsJwtGuard.name);

  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const client: Socket = context.switchToWs().getClient();
    const token = this.extractToken(client);

    if (!token) {
      this.logger.warn('WebSocket connection rejected: No token provided');
      throw new WsException('Authentication required');
    }

    try {
      const secret = this.configService.get<string>('jwt.secret');
      const payload = jwt.verify(token, secret!) as JwtPayload;

      // Attach user data to socket
      client.data.userId = payload.sub;
      client.data.tenantId = payload.tenantId;
      client.data.roles = payload.roles || [];

      return true;
    } catch (error) {
      this.logger.warn(
        `WebSocket connection rejected: Invalid token - ${(error as Error).message}`,
      );
      throw new WsException('Invalid token');
    }
  }

  private extractToken(client: Socket): string | null {
    // Try Authorization header
    const auth = client.handshake.headers.authorization;
    if (auth?.startsWith('Bearer ')) {
      return auth.slice(7);
    }

    // Try query parameter
    const queryToken = client.handshake.query.token;
    if (typeof queryToken === 'string') {
      return queryToken;
    }

    // Try auth object
    if (client.handshake.auth?.token) {
      return client.handshake.auth.token;
    }

    return null;
  }
}
