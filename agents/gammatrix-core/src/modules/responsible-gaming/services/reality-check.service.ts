import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { PlayerSession } from '../entities/player-session.entity';
import { RealityCheck, RealityCheckStatus } from '../entities/reality-check.entity';
import { Player } from '../../player/entities/player.entity';
import { AuditService } from '../../audit/audit.service';
import { AuditAction } from '../../audit/entities/audit-log.entity';
import { KafkaService, KafkaTopics } from '../../../shared/kafka/kafka.service';
import { RealityCheckDataDto } from '../dto/reality-check.dto';

/**
 * Reality Check Service
 * Implements GLI-19 §2.7 Reality Check Requirements
 *
 * Features:
 * - Session tracking with real-time stats
 * - Configurable intervals (15, 30, 60 minutes)
 * - Player acknowledgment tracking
 * - Complete audit trail
 * - Kafka notifications for frontend display
 */
@Injectable()
export class RealityCheckService {
  private readonly logger = new Logger(RealityCheckService.name);
  private readonly DEFAULT_INTERVAL_MINUTES = 30;
  private readonly MIN_INTERVAL_MINUTES = 15;

  constructor(
    @InjectRepository(PlayerSession)
    private readonly sessionRepo: Repository<PlayerSession>,
    @InjectRepository(RealityCheck)
    private readonly realityCheckRepo: Repository<RealityCheck>,
    @InjectRepository(Player)
    private readonly playerRepo: Repository<Player>,
    private readonly auditService: AuditService,
    private readonly kafkaService: KafkaService,
  ) {}

  /**
   * Start a new gaming session for a player
   */
  async startSession(
    playerId: string,
    tenantId: string,
    ipAddress?: string,
    userAgent?: string,
    metadata?: Record<string, any>,
  ): Promise<PlayerSession> {
    this.logger.log(`Starting new session for player ${playerId}`);

    // End any existing active sessions
    await this.endActiveSessionsForPlayer(playerId, tenantId);

    // Create new session
    const session = this.sessionRepo.create({
      sessionId: `ps-${uuidv4()}`,
      playerId,
      tenantId,
      startTime: new Date(),
      isActive: true,
      totalWagered: 0,
      totalWon: 0,
      netResult: 0,
      wagerCount: 0,
      realityChecksShown: 0,
      lastRealityCheck: null,
      ipAddress,
      userAgent,
      metadata,
    });

    const savedSession = await this.sessionRepo.save(session);

    // Publish session started event
    await this.kafkaService.publish(
      KafkaTopics.SESSION_STARTED,
      {
        sessionId: savedSession.sessionId,
        playerId,
        tenantId,
        startTime: savedSession.startTime,
      },
      savedSession.sessionId,
    );

    // Audit log
    await this.auditService.log({
      tenantId,
      action: AuditAction.SYSTEM_ACTION,
      entityType: 'PlayerSession',
      entityId: savedSession.sessionId,
      playerId,
      metadata: {
        action: 'SESSION_STARTED',
        sessionId: savedSession.sessionId,
      },
      ipAddress,
      userAgent,
    });

    this.logger.log(`Session ${savedSession.sessionId} started for player ${playerId}`);
    return savedSession;
  }

  /**
   * End active sessions for a player
   */
  private async endActiveSessionsForPlayer(
    playerId: string,
    tenantId: string,
  ): Promise<void> {
    const activeSessions = await this.sessionRepo.find({
      where: { playerId, tenantId, isActive: true },
    });

    for (const session of activeSessions) {
      session.isActive = false;
      session.endTime = new Date();
      await this.sessionRepo.save(session);

      await this.kafkaService.publish(
        KafkaTopics.SESSION_ENDED,
        {
          sessionId: session.sessionId,
          playerId,
          tenantId,
          endTime: session.endTime,
          duration: Math.floor(
            (session.endTime.getTime() - session.startTime.getTime()) / 1000,
          ),
          totalWagered: session.totalWagered,
          totalWon: session.totalWon,
          netResult: session.netResult,
        },
        session.sessionId,
      );
    }
  }

  /**
   * End a specific session
   */
  async endSession(
    sessionId: string,
    playerId: string,
    tenantId: string,
  ): Promise<PlayerSession> {
    const session = await this.sessionRepo.findOne({
      where: { sessionId, playerId, tenantId },
    });

    if (!session) {
      throw new NotFoundException(`Session ${sessionId} not found`);
    }

    if (!session.isActive) {
      this.logger.warn(`Session ${sessionId} is already ended`);
      return session;
    }

    session.isActive = false;
    session.endTime = new Date();
    const savedSession = await this.sessionRepo.save(session);

    // Publish session ended event
    const duration = savedSession.endTime
      ? Math.floor((savedSession.endTime.getTime() - savedSession.startTime.getTime()) / 1000)
      : 0;

    await this.kafkaService.publish(
      KafkaTopics.SESSION_ENDED,
      {
        sessionId: savedSession.sessionId,
        playerId,
        tenantId,
        endTime: savedSession.endTime,
        duration,
        totalWagered: savedSession.totalWagered,
        totalWon: savedSession.totalWon,
        netResult: savedSession.netResult,
      },
      savedSession.sessionId,
    );

    // Audit log
    await this.auditService.log({
      tenantId,
      action: AuditAction.SYSTEM_ACTION,
      entityType: 'PlayerSession',
      entityId: savedSession.sessionId,
      playerId,
      metadata: {
        action: 'SESSION_ENDED',
        sessionId: savedSession.sessionId,
        duration: Math.floor(duration / 60),
      },
    });

    this.logger.log(`Session ${sessionId} ended for player ${playerId}`);
    return savedSession;
  }

  /**
   * Get current session reality check data
   */
  async getRealityCheckData(
    playerId: string,
    tenantId: string,
  ): Promise<RealityCheckDataDto> {
    const session = await this.getActiveSession(playerId, tenantId);

    if (!session) {
      throw new NotFoundException(
        `No active session found for player ${playerId}`,
      );
    }

    const player = await this.playerRepo.findOne({
      where: { id: playerId, tenantId },
    });

    const intervalMinutes =
      (player?.metadata?.realityCheckInterval as number) ||
      this.DEFAULT_INTERVAL_MINUTES;

    const now = new Date();
    const durationMs = now.getTime() - session.startTime.getTime();
    const durationMinutes = Math.floor(durationMs / 60000);
    const sessionDuration = this.formatDuration(durationMs);

    const shouldShowCheck = await this.shouldShowCheck(playerId);

    return {
      sessionId: session.sessionId,
      startTime: session.startTime,
      sessionDurationMinutes: durationMinutes,
      sessionDuration,
      totalWagered: Number(session.totalWagered).toFixed(2),
      totalWon: Number(session.totalWon).toFixed(2),
      netResult: Number(session.netResult).toFixed(2),
      wagerCount: session.wagerCount,
      realityChecksShown: session.realityChecksShown,
      lastRealityCheck: session.lastRealityCheck,
      shouldShowCheck,
      intervalMinutes,
    };
  }

  /**
   * Set player reality check interval preference
   */
  async setInterval(
    playerId: string,
    tenantId: string,
    intervalMinutes: number,
  ): Promise<void> {
    if (intervalMinutes < this.MIN_INTERVAL_MINUTES) {
      throw new Error(
        `Interval must be at least ${this.MIN_INTERVAL_MINUTES} minutes`,
      );
    }

    const player = await this.playerRepo.findOne({
      where: { id: playerId, tenantId },
    });

    if (!player) {
      throw new NotFoundException(`Player ${playerId} not found`);
    }

    const oldInterval =
      (player.metadata?.realityCheckInterval as number) ||
      this.DEFAULT_INTERVAL_MINUTES;

    player.metadata = {
      ...player.metadata,
      realityCheckInterval: intervalMinutes,
    };

    await this.playerRepo.save(player);

    // Audit log
    await this.auditService.log({
      tenantId,
      action: AuditAction.PLAYER_UPDATED,
      entityType: 'Player',
      entityId: playerId,
      playerId,
      oldValues: { realityCheckInterval: oldInterval },
      newValues: { realityCheckInterval: intervalMinutes },
      metadata: {
        action: 'REALITY_CHECK_INTERVAL_UPDATED',
        oldInterval,
        newInterval: intervalMinutes,
      },
    });

    this.logger.log(
      `Reality check interval set to ${intervalMinutes} minutes for player ${playerId}`,
    );
  }

  /**
   * Check if a reality check should be shown
   */
  async shouldShowCheck(playerId: string): Promise<boolean> {
    const session = await this.getActiveSession(playerId, null);

    if (!session) {
      return false;
    }

    const player = await this.playerRepo.findOne({
      where: { id: playerId, tenantId: session.tenantId },
    });

    const intervalMinutes =
      (player?.metadata?.realityCheckInterval as number) ||
      this.DEFAULT_INTERVAL_MINUTES;

    // Check if enough time has passed since last check
    if (session.lastRealityCheck) {
      const minutesSinceLastCheck = Math.floor(
        (Date.now() - session.lastRealityCheck.getTime()) / 60000,
      );
      return minutesSinceLastCheck >= intervalMinutes;
    }

    // Check if enough time has passed since session start
    const minutesSinceStart = Math.floor(
      (Date.now() - session.startTime.getTime()) / 60000,
    );
    return minutesSinceStart >= intervalMinutes;
  }

  /**
   * Acknowledge a reality check
   */
  async acknowledgeCheck(
    playerId: string,
    tenantId: string,
    checkId: string,
    continueSession = true,
  ): Promise<RealityCheck> {
    const check = await this.realityCheckRepo.findOne({
      where: { checkId, playerId, tenantId },
    });

    if (!check) {
      throw new NotFoundException(`Reality check ${checkId} not found`);
    }

    if (check.status !== RealityCheckStatus.PENDING) {
      this.logger.warn(
        `Reality check ${checkId} already ${check.status.toLowerCase()}`,
      );
      return check;
    }

    const acknowledgedAt = new Date();
    const timeToAcknowledgeSeconds = Math.floor(
      (acknowledgedAt.getTime() - check.createdAt.getTime()) / 1000,
    );

    check.status = continueSession
      ? RealityCheckStatus.ACKNOWLEDGED
      : RealityCheckStatus.DISMISSED;
    check.acknowledgedAt = acknowledgedAt;
    check.timeToAcknowledgeSeconds = timeToAcknowledgeSeconds;

    const savedCheck = await this.realityCheckRepo.save(check);

    // Audit log
    await this.auditService.log({
      tenantId,
      action: AuditAction.SYSTEM_ACTION,
      entityType: 'RealityCheck',
      entityId: checkId,
      playerId,
      metadata: {
        action: 'REALITY_CHECK_ACKNOWLEDGED',
        checkId,
        status: check.status,
        continueSession,
        timeToAcknowledgeSeconds,
      },
    });

    // If player dismissed, end the session
    if (!continueSession) {
      const session = await this.sessionRepo.findOne({
        where: { sessionId: check.sessionId, playerId, tenantId },
      });

      if (session && session.isActive) {
        await this.endSession(session.sessionId, playerId, tenantId);
      }
    }

    this.logger.log(
      `Reality check ${checkId} acknowledged by player ${playerId} (continue: ${continueSession})`,
    );

    return savedCheck;
  }

  /**
   * Create a reality check notification
   * This should be called when shouldShowCheck returns true
   */
  async createRealityCheck(
    playerId: string,
    tenantId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<RealityCheck> {
    const session = await this.getActiveSession(playerId, tenantId);

    if (!session) {
      throw new NotFoundException(
        `No active session found for player ${playerId}`,
      );
    }

    const player = await this.playerRepo.findOne({
      where: { id: playerId, tenantId },
    });

    const intervalMinutes =
      (player?.metadata?.realityCheckInterval as number) ||
      this.DEFAULT_INTERVAL_MINUTES;

    const now = new Date();
    const durationMs = now.getTime() - session.startTime.getTime();
    const durationMinutes = Math.floor(durationMs / 60000);
    const sessionDuration = this.formatDuration(durationMs);

    const check = this.realityCheckRepo.create({
      checkId: `rc-${uuidv4()}`,
      playerId,
      tenantId,
      sessionId: session.sessionId,
      status: RealityCheckStatus.PENDING,
      intervalMinutes,
      sessionDurationMinutes: durationMinutes,
      totalWagered: Number(session.totalWagered),
      totalWon: Number(session.totalWon),
      netResult: Number(session.netResult),
      wagerCount: session.wagerCount,
      displayedData: {
        sessionDuration,
        totalWagered: Number(session.totalWagered).toFixed(2),
        totalWon: Number(session.totalWon).toFixed(2),
        netResult: Number(session.netResult).toFixed(2),
        wagerCount: session.wagerCount,
      },
      ipAddress,
      userAgent,
    });

    const savedCheck = await this.realityCheckRepo.save(check);

    // Update session
    session.realityChecksShown += 1;
    session.lastRealityCheck = now;
    await this.sessionRepo.save(session);

    // Publish Kafka event for frontend notification
    await this.kafkaService.publish(
      'gammatrix.reality-check.created',
      {
        checkId: savedCheck.checkId,
        playerId,
        tenantId,
        sessionId: session.sessionId,
        displayedData: savedCheck.displayedData,
        intervalMinutes,
      },
      savedCheck.checkId,
    );

    // Audit log
    await this.auditService.log({
      tenantId,
      action: AuditAction.SYSTEM_ACTION,
      entityType: 'RealityCheck',
      entityId: savedCheck.checkId,
      playerId,
      metadata: {
        action: 'REALITY_CHECK_CREATED',
        checkId: savedCheck.checkId,
        sessionId: session.sessionId,
        intervalMinutes,
        sessionDurationMinutes: durationMinutes,
      },
      ipAddress,
      userAgent,
    });

    this.logger.log(
      `Reality check ${savedCheck.checkId} created for player ${playerId} (session: ${session.sessionId})`,
    );

    return savedCheck;
  }

  /**
   * Update session stats after a wager
   * This should be called by the betting service after each bet
   */
  async updateSessionStats(
    playerId: string,
    tenantId: string,
    wagerAmount: number,
    winAmount: number,
  ): Promise<void> {
    const session = await this.getActiveSession(playerId, tenantId);

    if (!session) {
      this.logger.warn(
        `No active session for player ${playerId} - cannot update stats`,
      );
      return;
    }

    session.totalWagered = Number(session.totalWagered) + wagerAmount;
    session.totalWon = Number(session.totalWon) + winAmount;
    session.netResult = Number(session.totalWon) - Number(session.totalWagered);
    session.wagerCount += 1;

    await this.sessionRepo.save(session);
  }

  /**
   * Get active session for a player
   */
  async getActiveSession(
    playerId: string,
    tenantId: string | null,
  ): Promise<PlayerSession | null> {
    const where: any = { playerId, isActive: true };
    if (tenantId) {
      where.tenantId = tenantId;
    }

    return this.sessionRepo.findOne({ where });
  }

  /**
   * Get reality check history for a player
   */
  async getPlayerCheckHistory(
    playerId: string,
    tenantId: string,
    limit = 20,
  ): Promise<RealityCheck[]> {
    return this.realityCheckRepo.find({
      where: { playerId, tenantId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  /**
   * Get player session history
   */
  async getPlayerSessionHistory(
    playerId: string,
    tenantId: string,
    limit = 20,
  ): Promise<PlayerSession[]> {
    return this.sessionRepo.find({
      where: { playerId, tenantId },
      order: { startTime: 'DESC' },
      take: limit,
    });
  }

  /**
   * Format duration in milliseconds to HH:MM:SS
   */
  private formatDuration(durationMs: number): string {
    const totalSeconds = Math.floor(durationMs / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }

  /**
   * Get player reality check interval preference
   */
  async getPlayerInterval(
    playerId: string,
    tenantId: string,
  ): Promise<number> {
    const player = await this.playerRepo.findOne({
      where: { id: playerId, tenantId },
    });

    return (
      (player?.metadata?.realityCheckInterval as number) ||
      this.DEFAULT_INTERVAL_MINUTES
    );
  }
}
