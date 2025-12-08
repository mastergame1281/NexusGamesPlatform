import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from './redis.service';
import { v4 as uuidv4 } from 'uuid';

export interface SessionData {
  sessionId: string;
  userId: string;
  tenantId: string;
  userAgent?: string;
  ipAddress?: string;
  createdAt: Date;
  lastActivityAt: Date;
  expiresAt: Date;
}

export interface RefreshTokenData {
  sessionId: string;
  userId: string;
  tenantId: string;
  expiresAt: Date;
}

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);
  private readonly sessionPrefix = 'session:';
  private readonly userSessionsPrefix = 'user:sessions:';
  private readonly tenantSessionsPrefix = 'tenant:sessions:';
  private readonly refreshTokenPrefix = 'refresh:';

  constructor(
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Create a new session
   */
  async createSession(
    userId: string,
    tenantId: string,
    userAgent?: string,
    ipAddress?: string,
  ): Promise<SessionData> {
    const sessionId = uuidv4();
    const ttl = this.configService.get<number>('REDIS_SESSION_TTL', 604800); // 7 days

    const sessionData: SessionData = {
      sessionId,
      userId,
      tenantId,
      userAgent,
      ipAddress,
      createdAt: new Date(),
      lastActivityAt: new Date(),
      expiresAt: new Date(Date.now() + ttl * 1000),
    };

    // Store session
    await this.redisService.set(
      `${this.sessionPrefix}${sessionId}`,
      JSON.stringify(sessionData),
      ttl,
    );

    // Add to user sessions set
    await this.redisService.sadd(`${this.userSessionsPrefix}${userId}`, sessionId);
    await this.redisService.expire(`${this.userSessionsPrefix}${userId}`, ttl);

    // Add to tenant sessions set
    await this.redisService.sadd(`${this.tenantSessionsPrefix}${tenantId}`, sessionId);
    await this.redisService.expire(`${this.tenantSessionsPrefix}${tenantId}`, ttl);

    // Check concurrent session limit
    await this.enforceConcurrentSessionLimit(userId);

    this.logger.log(`Session created for user ${userId}: ${sessionId}`);

    return sessionData;
  }

  /**
   * Get session by ID
   */
  async getSession(sessionId: string): Promise<SessionData | null> {
    const sessionJson = await this.redisService.get(`${this.sessionPrefix}${sessionId}`);
    if (!sessionJson) {
      return null;
    }
    const session = JSON.parse(sessionJson);
    // Convert date strings back to Date objects
    session.createdAt = new Date(session.createdAt);
    session.lastActivityAt = new Date(session.lastActivityAt);
    session.expiresAt = new Date(session.expiresAt);
    return session;
  }

  /**
   * Update session activity
   */
  async updateSessionActivity(sessionId: string): Promise<void> {
    const session = await this.getSession(sessionId);
    if (!session) {
      return;
    }

    session.lastActivityAt = new Date();

    const ttl = this.configService.get<number>('REDIS_SESSION_TTL', 604800);
    await this.redisService.set(
      `${this.sessionPrefix}${sessionId}`,
      JSON.stringify(session),
      ttl,
    );
  }

  /**
   * Terminate session
   */
  async terminateSession(sessionId: string): Promise<void> {
    const session = await this.getSession(sessionId);
    if (!session) {
      return;
    }

    // Remove from Redis
    await this.redisService.del(`${this.sessionPrefix}${sessionId}`);

    // Remove from user sessions set
    await this.redisService.srem(`${this.userSessionsPrefix}${session.userId}`, sessionId);

    // Remove from tenant sessions set
    await this.redisService.srem(
      `${this.tenantSessionsPrefix}${session.tenantId}`,
      sessionId,
    );

    this.logger.log(`Session terminated: ${sessionId}`);
  }

  /**
   * Get all sessions for a user
   */
  async getUserSessions(userId: string): Promise<SessionData[]> {
    const sessionIds = await this.redisService.smembers(`${this.userSessionsPrefix}${userId}`);
    const sessions: SessionData[] = [];

    for (const sessionId of sessionIds) {
      const session = await this.getSession(sessionId);
      if (session) {
        sessions.push(session);
      }
    }

    return sessions;
  }

  /**
   * Terminate all sessions for a user
   */
  async terminateAllUserSessions(userId: string): Promise<void> {
    const sessionIds = await this.redisService.smembers(`${this.userSessionsPrefix}${userId}`);

    for (const sessionId of sessionIds) {
      await this.terminateSession(sessionId);
    }

    this.logger.log(`All sessions terminated for user ${userId}`);
  }

  /**
   * Enforce concurrent session limit
   */
  private async enforceConcurrentSessionLimit(userId: string): Promise<void> {
    const maxSessions = this.configService.get<number>('MAX_CONCURRENT_SESSIONS', 5);
    const sessionIds = await this.redisService.smembers(`${this.userSessionsPrefix}${userId}`);

    if (sessionIds.length <= maxSessions) {
      return;
    }

    // Get all sessions and sort by creation time
    const sessions: SessionData[] = [];
    for (const sessionId of sessionIds) {
      const session = await this.getSession(sessionId);
      if (session) {
        sessions.push(session);
      }
    }

    // Sort by creation time (oldest first)
    sessions.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    // Terminate oldest sessions
    const sessionsToTerminate = sessions.length - maxSessions;
    for (let i = 0; i < sessionsToTerminate; i++) {
      await this.terminateSession(sessions[i].sessionId);
    }

    this.logger.log(
      `Terminated ${sessionsToTerminate} oldest sessions for user ${userId} (limit: ${maxSessions})`,
    );
  }

  /**
   * Store refresh token
   */
  async storeRefreshToken(
    tokenHash: string,
    userId: string,
    tenantId: string,
    ttl: number,
  ): Promise<void> {
    const data: RefreshTokenData = {
      sessionId: uuidv4(),
      userId,
      tenantId,
      expiresAt: new Date(Date.now() + ttl * 1000),
    };

    await this.redisService.set(
      `${this.refreshTokenPrefix}${tokenHash}`,
      JSON.stringify(data),
      ttl,
    );
  }

  /**
   * Get refresh token data
   */
  async getRefreshToken(tokenHash: string): Promise<RefreshTokenData | null> {
    const tokenJson = await this.redisService.get(`${this.refreshTokenPrefix}${tokenHash}`);
    if (!tokenJson) {
      return null;
    }
    return JSON.parse(tokenJson);
  }

  /**
   * Delete refresh token
   */
  async deleteRefreshToken(tokenHash: string): Promise<void> {
    await this.redisService.del(`${this.refreshTokenPrefix}${tokenHash}`);
  }
}
