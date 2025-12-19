import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundException } from '@nestjs/common';
import { RealityCheckService } from './reality-check.service';
import { PlayerSession } from '../entities/player-session.entity';
import { RealityCheck, RealityCheckStatus } from '../entities/reality-check.entity';
import { Player } from '../../player/entities/player.entity';
import { AuditService } from '../../audit/audit.service';
import { KafkaService } from '../../../shared/kafka/kafka.service';

describe('RealityCheckService', () => {
  let service: RealityCheckService;
  let sessionRepo: Repository<PlayerSession>;
  let realityCheckRepo: Repository<RealityCheck>;
  let playerRepo: Repository<Player>;
  let auditService: AuditService;
  let kafkaService: KafkaService;

  const mockPlayerId = 'player-123';
  const mockTenantId = 'tenant-abc';
  const mockSessionId = 'ps-session-123';
  const mockCheckId = 'rc-check-123';

  const mockPlayerSession: Partial<PlayerSession> = {
    id: '1',
    sessionId: mockSessionId,
    playerId: mockPlayerId,
    tenantId: mockTenantId,
    startTime: new Date(Date.now() - 35 * 60000), // 35 minutes ago
    endTime: null,
    isActive: true,
    totalWagered: 100,
    totalWon: 80,
    netResult: -20,
    wagerCount: 10,
    realityChecksShown: 1,
    lastRealityCheck: new Date(Date.now() - 31 * 60000), // 31 minutes ago
    ipAddress: '127.0.0.1',
    userAgent: 'test-agent',
    metadata: {},
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockPlayer: Partial<Player> = {
    id: mockPlayerId,
    tenantId: mockTenantId,
    metadata: { realityCheckInterval: 30 },
  } as any;

  const mockRealityCheck: Partial<RealityCheck> = {
    id: '1',
    checkId: mockCheckId,
    playerId: mockPlayerId,
    tenantId: mockTenantId,
    sessionId: mockSessionId,
    status: RealityCheckStatus.PENDING,
    intervalMinutes: 30,
    sessionDurationMinutes: 30,
    totalWagered: 100,
    totalWon: 80,
    netResult: -20,
    wagerCount: 10,
    displayedData: {
      sessionDuration: '00:30:00',
      totalWagered: '100.00',
      totalWon: '80.00',
      netResult: '-20.00',
      wagerCount: 10,
    },
    acknowledgedAt: null,
    timeToAcknowledgeSeconds: null,
    ipAddress: '127.0.0.1',
    userAgent: 'test-agent',
    metadata: {},
    createdAt: new Date(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RealityCheckService,
        {
          provide: getRepositoryToken(PlayerSession),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(RealityCheck),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Player),
          useValue: {
            findOne: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            log: jest.fn(),
          },
        },
        {
          provide: KafkaService,
          useValue: {
            publish: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<RealityCheckService>(RealityCheckService);
    sessionRepo = module.get<Repository<PlayerSession>>(
      getRepositoryToken(PlayerSession),
    );
    realityCheckRepo = module.get<Repository<RealityCheck>>(
      getRepositoryToken(RealityCheck),
    );
    playerRepo = module.get<Repository<Player>>(getRepositoryToken(Player));
    auditService = module.get<AuditService>(AuditService);
    kafkaService = module.get<KafkaService>(KafkaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('startSession', () => {
    it('should create a new session', async () => {
      jest.spyOn(sessionRepo, 'find').mockResolvedValue([]);
      jest.spyOn(sessionRepo, 'create').mockReturnValue(mockPlayerSession as PlayerSession);
      jest.spyOn(sessionRepo, 'save').mockResolvedValue(mockPlayerSession as PlayerSession);
      jest.spyOn(kafkaService, 'publish').mockResolvedValue(true);
      jest.spyOn(auditService, 'log').mockResolvedValue({} as any);

      const result = await service.startSession(
        mockPlayerId,
        mockTenantId,
        '127.0.0.1',
        'test-agent',
      );

      expect(result).toBeDefined();
      expect(sessionRepo.create).toHaveBeenCalled();
      expect(sessionRepo.save).toHaveBeenCalled();
      expect(kafkaService.publish).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should end existing active sessions before creating new one', async () => {
      const existingSession = { ...mockPlayerSession, sessionId: 'old-session' };
      jest.spyOn(sessionRepo, 'find').mockResolvedValue([existingSession as PlayerSession]);
      jest.spyOn(sessionRepo, 'create').mockReturnValue(mockPlayerSession as PlayerSession);
      jest.spyOn(sessionRepo, 'save').mockResolvedValue(mockPlayerSession as PlayerSession);
      jest.spyOn(kafkaService, 'publish').mockResolvedValue(true);
      jest.spyOn(auditService, 'log').mockResolvedValue({} as any);

      await service.startSession(mockPlayerId, mockTenantId);

      expect(sessionRepo.save).toHaveBeenCalledTimes(2); // Once for ending, once for creating
    });
  });

  describe('endSession', () => {
    it('should end an active session', async () => {
      const activeSession = { ...mockPlayerSession, isActive: true };
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(activeSession as PlayerSession);
      jest.spyOn(sessionRepo, 'save').mockResolvedValue({
        ...activeSession,
        isActive: false,
        endTime: new Date(),
      } as PlayerSession);
      jest.spyOn(kafkaService, 'publish').mockResolvedValue(true);
      jest.spyOn(auditService, 'log').mockResolvedValue({} as any);

      const result = await service.endSession(mockSessionId, mockPlayerId, mockTenantId);

      expect(result).toBeDefined();
      expect(result.isActive).toBe(false);
      expect(kafkaService.publish).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should throw NotFoundException if session not found', async () => {
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(null);

      await expect(
        service.endSession(mockSessionId, mockPlayerId, mockTenantId),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getRealityCheckData', () => {
    it('should return reality check data for active session', async () => {
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(mockPlayerSession as PlayerSession);
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as Player);

      const result = await service.getRealityCheckData(mockPlayerId, mockTenantId);

      expect(result).toBeDefined();
      expect(result.sessionId).toBe(mockSessionId);
      expect(result.totalWagered).toBeDefined();
      expect(result.totalWon).toBeDefined();
      expect(result.netResult).toBeDefined();
      expect(result.sessionDuration).toMatch(/\d{2}:\d{2}:\d{2}/);
    });

    it('should throw NotFoundException if no active session', async () => {
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(null);

      await expect(
        service.getRealityCheckData(mockPlayerId, mockTenantId),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('setInterval', () => {
    it('should set player reality check interval', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as Player);
      jest.spyOn(playerRepo, 'save').mockResolvedValue(mockPlayer as Player);
      const updatedPlayer = { ...mockPlayer, metadata: { realityCheckInterval: 60 } };
      jest.spyOn(auditService, 'log').mockResolvedValue({} as any);

      await service.setInterval(mockPlayerId, mockTenantId, 60);

      expect(playerRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should throw error if interval is less than minimum', async () => {
      await expect(
        service.setInterval(mockPlayerId, mockTenantId, 10),
      ).rejects.toThrow('Interval must be at least 15 minutes');
    });

    it('should throw NotFoundException if player not found', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(null);

      await expect(
        service.setInterval(mockPlayerId, mockTenantId, 30),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('shouldShowCheck', () => {
    it('should return false if no active session', async () => {
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(null);

      const result = await service.shouldShowCheck(mockPlayerId);

      expect(result).toBe(false);
    });

    it('should return true if interval has passed since last check', async () => {
      const session = {
        ...mockPlayerSession,
        lastRealityCheck: new Date(Date.now() - 31 * 60000), // 31 minutes ago
      };
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(session as PlayerSession);
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as Player);

      const result = await service.shouldShowCheck(mockPlayerId);

      expect(result).toBe(true);
    });

    it('should return false if interval has not passed', async () => {
      const session = {
        ...mockPlayerSession,
        lastRealityCheck: new Date(Date.now() - 25 * 60000), // 25 minutes ago
      };
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(session as PlayerSession);
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as Player);

      const result = await service.shouldShowCheck(mockPlayerId);

      expect(result).toBe(false);
    });

    it('should check time since session start if no previous check', async () => {
      const session = {
        ...mockPlayerSession,
        startTime: new Date(Date.now() - 35 * 60000), // 35 minutes ago
        lastRealityCheck: null,
      };
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(session as PlayerSession);
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as Player);

      const result = await service.shouldShowCheck(mockPlayerId);

      expect(result).toBe(true);
    });
  });

  describe('acknowledgeCheck', () => {
    it('should acknowledge a pending reality check', async () => {
      jest.spyOn(realityCheckRepo, 'findOne').mockResolvedValue(mockRealityCheck as RealityCheck);
      jest.spyOn(realityCheckRepo, 'save').mockResolvedValue({
        ...mockRealityCheck,
        status: RealityCheckStatus.ACKNOWLEDGED,
        acknowledgedAt: new Date(),
      } as RealityCheck);
      jest.spyOn(auditService, 'log').mockResolvedValue({} as any);

      const result = await service.acknowledgeCheck(
        mockPlayerId,
        mockTenantId,
        mockCheckId,
        true,
      );

      expect(result).toBeDefined();
      expect(result.status).toBe(RealityCheckStatus.ACKNOWLEDGED);
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should end session if player dismisses check', async () => {
      const session = { ...mockPlayerSession, isActive: true };
      jest.spyOn(realityCheckRepo, 'findOne').mockResolvedValue(mockRealityCheck as RealityCheck);
      jest.spyOn(realityCheckRepo, 'save').mockImplementation((check) => Promise.resolve(check as RealityCheck));
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(session as PlayerSession);
      jest.spyOn(sessionRepo, 'save').mockResolvedValue({
        ...session,
        isActive: false,
      } as PlayerSession);
      jest.spyOn(kafkaService, 'publish').mockResolvedValue(true);
      jest.spyOn(auditService, 'log').mockResolvedValue({} as any);

      const result = await service.acknowledgeCheck(
        mockPlayerId,
        mockTenantId,
        mockCheckId,
        false,
      );

      expect(result.status).toBe(RealityCheckStatus.DISMISSED);
      expect(sessionRepo.save).toHaveBeenCalled();
    });

    it('should throw NotFoundException if check not found', async () => {
      jest.spyOn(realityCheckRepo, 'findOne').mockResolvedValue(null);

      await expect(
        service.acknowledgeCheck(mockPlayerId, mockTenantId, mockCheckId),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('createRealityCheck', () => {
    it('should create a new reality check', async () => {
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(mockPlayerSession as PlayerSession);
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as Player);
      jest.spyOn(realityCheckRepo, 'create').mockReturnValue(mockRealityCheck as RealityCheck);
      jest.spyOn(realityCheckRepo, 'save').mockResolvedValue(mockRealityCheck as RealityCheck);
      jest.spyOn(sessionRepo, 'save').mockResolvedValue(mockPlayerSession as PlayerSession);
      jest.spyOn(kafkaService, 'publish').mockResolvedValue(true);
      jest.spyOn(auditService, 'log').mockResolvedValue({} as any);

      const result = await service.createRealityCheck(
        mockPlayerId,
        mockTenantId,
        '127.0.0.1',
        'test-agent',
      );

      expect(result).toBeDefined();
      expect(realityCheckRepo.create).toHaveBeenCalled();
      expect(realityCheckRepo.save).toHaveBeenCalled();
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.reality-check.created',
        expect.any(Object),
        expect.any(String),
      );
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should throw NotFoundException if no active session', async () => {
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(null);

      await expect(
        service.createRealityCheck(mockPlayerId, mockTenantId),
      ).rejects.toThrow(NotFoundException);
    });

    it('should update session reality check count', async () => {
      const session = { ...mockPlayerSession, realityChecksShown: 0 };
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(session as PlayerSession);
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as Player);
      jest.spyOn(realityCheckRepo, 'create').mockReturnValue(mockRealityCheck as RealityCheck);
      jest.spyOn(realityCheckRepo, 'save').mockResolvedValue(mockRealityCheck as RealityCheck);
      jest.spyOn(sessionRepo, 'save').mockResolvedValue(mockPlayerSession as PlayerSession);
      jest.spyOn(kafkaService, 'publish').mockResolvedValue(true);
      jest.spyOn(auditService, 'log').mockResolvedValue({} as any);

      await service.createRealityCheck(mockPlayerId, mockTenantId);

      expect(sessionRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          realityChecksShown: 1,
          lastRealityCheck: expect.any(Date),
        }),
      );
    });
  });

  describe('updateSessionStats', () => {
    it('should update session statistics after wager', async () => {
      const session = { ...mockPlayerSession };
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(session as PlayerSession);
      jest.spyOn(sessionRepo, 'save').mockResolvedValue(mockPlayerSession as PlayerSession);

      await service.updateSessionStats(mockPlayerId, mockTenantId, 50, 30);

      expect(sessionRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          totalWagered: 150,
          totalWon: 110,
          netResult: -40,
          wagerCount: 11,
        }),
      );
    });

    it('should not throw if no active session', async () => {
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(null);

      await expect(
        service.updateSessionStats(mockPlayerId, mockTenantId, 50, 30),
      ).resolves.not.toThrow();
    });
  });

  describe('getPlayerCheckHistory', () => {
    it('should return player reality check history', async () => {
      const checks = [mockRealityCheck, mockRealityCheck];
      jest.spyOn(realityCheckRepo, 'find').mockResolvedValue(checks as RealityCheck[]);

      const result = await service.getPlayerCheckHistory(mockPlayerId, mockTenantId);

      expect(result).toBeDefined();
      expect(result).toHaveLength(2);
      expect(realityCheckRepo.find).toHaveBeenCalledWith({
        where: { playerId: mockPlayerId, tenantId: mockTenantId },
        order: { createdAt: 'DESC' },
        take: 20,
      });
    });
  });

  describe('getPlayerSessionHistory', () => {
    it('should return player session history', async () => {
      const sessions = [mockPlayerSession, mockPlayerSession];
      jest.spyOn(sessionRepo, 'find').mockResolvedValue(sessions as PlayerSession[]);

      const result = await service.getPlayerSessionHistory(mockPlayerId, mockTenantId);

      expect(result).toBeDefined();
      expect(result).toHaveLength(2);
      expect(sessionRepo.find).toHaveBeenCalledWith({
        where: { playerId: mockPlayerId, tenantId: mockTenantId },
        order: { startTime: 'DESC' },
        take: 20,
      });
    });
  });

  describe('getPlayerInterval', () => {
    it('should return player interval preference', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as Player);

      const result = await service.getPlayerInterval(mockPlayerId, mockTenantId);

      expect(result).toBe(30);
    });

    it('should return default interval if not set', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue({
        ...mockPlayer,
        metadata: {},
      } as Player);

      const result = await service.getPlayerInterval(mockPlayerId, mockTenantId);

      expect(result).toBe(30); // Default
    });
  });

  describe('getActiveSession', () => {
    it('should return active session', async () => {
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(mockPlayerSession as PlayerSession);

      const result = await service.getActiveSession(mockPlayerId, mockTenantId);

      expect(result).toBeDefined();
      expect(result?.sessionId).toBe(mockSessionId);
    });

    it('should return null if no active session', async () => {
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(null);

      const result = await service.getActiveSession(mockPlayerId, mockTenantId);

      expect(result).toBeNull();
    });
  });
});
