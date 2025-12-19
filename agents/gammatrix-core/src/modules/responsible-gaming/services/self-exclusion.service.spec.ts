import { Test, TestingModule } from '@nestjs/testing';
import { Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { SelfExclusionService } from './self-exclusion.service';
import {
  SelfExclusion,
  SelfExclusionDuration,
  SelfExclusionStatus,
  SelfExclusionScope,
} from '../entities/self-exclusion.entity';
import {
  ExclusionReversalRequest,
  ReversalRequestStatus,
} from '../entities/exclusion-reversal-request.entity';
import { Player, PlayerStatus } from '../../player/entities/player.entity';
import { AuditService } from '../../audit/audit.service';
import { KafkaService } from '../../../shared/kafka/kafka.service';
import { GamstopService } from './gamstop.service';

describe('SelfExclusionService', () => {
  let service: SelfExclusionService;
  let selfExclusionRepo: Repository<SelfExclusion>;
  let reversalRequestRepo: Repository<ExclusionReversalRequest>;
  let playerRepo: Repository<Player>;
  let auditService: AuditService;
  let kafkaService: KafkaService;
  let gamstopService: GamstopService;
  let configService: ConfigService;

  const mockPlayer = {
    id: 'player-123',
    tenantId: 'tenant-001',
    email: 'test@example.com',
    status: PlayerStatus.ACTIVE,
    firstName: 'John',
    lastName: 'Doe',
    country: 'GB',
  };

  const mockExclusion = {
    id: 'exclusion-123',
    playerId: 'player-123',
    tenantId: 'tenant-001',
    duration: SelfExclusionDuration.DAYS_30,
    status: SelfExclusionStatus.ACTIVE,
    scope: SelfExclusionScope.MULTI_TENANT,
    startedAt: new Date(),
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    reason: 'Need a break',
    notes: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SelfExclusionService,
        {
          provide: getRepositoryToken(SelfExclusion),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            findOne: jest.fn(),
            find: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(ExclusionReversalRequest),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            findOne: jest.fn(),
            find: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Player),
          useValue: {
            findOne: jest.fn(),
            update: jest.fn(),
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
            publish: jest.fn().mockResolvedValue(true),
          },
        },
        {
          provide: GamstopService,
          useValue: {
            isEnabledForTenant: jest.fn().mockResolvedValue(false),
            checkPlayer: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: any) => {
              if (key === 'SELF_EXCLUSION_COOLING_OFF_DAYS') {
                return 7;
              }
              return defaultValue;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<SelfExclusionService>(SelfExclusionService);
    selfExclusionRepo = module.get(getRepositoryToken(SelfExclusion));
    reversalRequestRepo = module.get(getRepositoryToken(ExclusionReversalRequest));
    playerRepo = module.get(getRepositoryToken(Player));
    auditService = module.get<AuditService>(AuditService);
    kafkaService = module.get<KafkaService>(KafkaService);
    gamstopService = module.get<GamstopService>(GamstopService);
    configService = module.get<ConfigService>(ConfigService);
  });

  describe('excludePlayer', () => {
    it('should create self-exclusion successfully', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as any);
      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(null);
      jest.spyOn(selfExclusionRepo, 'create').mockReturnValue(mockExclusion as any);
      jest.spyOn(selfExclusionRepo, 'save').mockResolvedValue(mockExclusion as any);
      jest.spyOn(playerRepo, 'update').mockResolvedValue({} as any);

      const result = await service.excludePlayer(
        'player-123',
        'tenant-001',
        SelfExclusionDuration.DAYS_30,
        'Need a break',
        undefined,
        SelfExclusionScope.MULTI_TENANT,
      );

      expect(result).toEqual(mockExclusion);
      expect(playerRepo.update).toHaveBeenCalledWith(
        { id: 'player-123', tenantId: 'tenant-001' },
        { status: PlayerStatus.SELF_EXCLUDED },
      );
      expect(kafkaService.publish).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should throw NotFoundException if player not found', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(null);

      await expect(
        service.excludePlayer(
          'player-123',
          'tenant-001',
          SelfExclusionDuration.DAYS_30,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ConflictException if active exclusion exists', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as any);
      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(mockExclusion as any);

      await expect(
        service.excludePlayer(
          'player-123',
          'tenant-001',
          SelfExclusionDuration.DAYS_30,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should handle permanent exclusion (no expiry date)', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as any);
      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(null);
      jest.spyOn(selfExclusionRepo, 'create').mockImplementation((data) => data as any);
      jest.spyOn(selfExclusionRepo, 'save').mockImplementation((data) => Promise.resolve(data as any));
      jest.spyOn(playerRepo, 'update').mockResolvedValue({} as any);

      const result = await service.excludePlayer(
        'player-123',
        'tenant-001',
        SelfExclusionDuration.PERMANENT,
      );

      expect(result.expiresAt).toBeNull();
    });
  });

  describe('isExcluded', () => {
    it('should return true if active exclusion exists', async () => {
      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(mockExclusion as any);

      const result = await service.isExcluded('player-123', 'tenant-001');

      expect(result.isExcluded).toBe(true);
      expect(result.exclusion).toEqual(mockExclusion);
    });

    it('should return false if no active exclusion', async () => {
      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(null);

      const result = await service.isExcluded('player-123', 'tenant-001');

      expect(result.isExcluded).toBe(false);
      expect(result.exclusion).toBeUndefined();
    });

    it('should auto-expire exclusion if expired', async () => {
      const expiredExclusion = {
        ...mockExclusion,
        expiresAt: new Date(Date.now() - 1000),
      };
      jest.spyOn(selfExclusionRepo, 'findOne')
        .mockResolvedValueOnce(expiredExclusion as any)
        .mockResolvedValueOnce(expiredExclusion as any);
      jest.spyOn(selfExclusionRepo, 'save').mockResolvedValue({} as any);
      jest.spyOn(playerRepo, 'update').mockResolvedValue({} as any);

      const result = await service.isExcluded('player-123', 'tenant-001');

      expect(result.isExcluded).toBe(false);
      expect(selfExclusionRepo.save).toHaveBeenCalled();
      expect(playerRepo.update).toHaveBeenCalled();
    });

    it('should check GAMSTOP if enabled', async () => {
      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(null);
      jest.spyOn(gamstopService, 'isEnabledForTenant').mockResolvedValue(true);
      jest.spyOn(gamstopService, 'checkPlayer').mockResolvedValue({
        isExcluded: true,
        checkId: 'check-123',
        status: 'EXCLUDED' as any,
        checkedAt: new Date(),
      });

      const result = await service.isExcluded('player-123', 'tenant-001');

      expect(result.isExcluded).toBe(true);
      expect(gamstopService.checkPlayer).toHaveBeenCalled();
    });

    it('should fail-closed on error', async () => {
      jest.spyOn(selfExclusionRepo, 'findOne').mockRejectedValue(new Error('Database error'));

      const result = await service.isExcluded('player-123', 'tenant-001');

      expect(result.isExcluded).toBe(true);
      expect(auditService.log).toHaveBeenCalled();
    });
  });

  describe('requestReversal', () => {
    it('should create reversal request successfully', async () => {
      const mockReversalRequest = {
        id: 'reversal-123',
        exclusionId: 'exclusion-123',
        playerId: 'player-123',
        tenantId: 'tenant-001',
        status: ReversalRequestStatus.COOLING_OFF,
        coolingOffEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        kycReverified: false,
      };

      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(mockExclusion as any);
      jest.spyOn(reversalRequestRepo, 'findOne').mockResolvedValue(null);
      jest.spyOn(reversalRequestRepo, 'create').mockReturnValue(mockReversalRequest as any);
      jest.spyOn(reversalRequestRepo, 'save').mockResolvedValue(mockReversalRequest as any);

      const result = await service.requestReversal(
        'player-123',
        'tenant-001',
        'exclusion-123',
        'Ready to return',
      );

      expect(result).toEqual(mockReversalRequest);
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should throw NotFoundException if exclusion not found', async () => {
      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(null);

      await expect(
        service.requestReversal('player-123', 'tenant-001', 'exclusion-123'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if exclusion not active', async () => {
      const inactiveExclusion = {
        ...mockExclusion,
        status: SelfExclusionStatus.EXPIRED,
      };
      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(inactiveExclusion as any);

      await expect(
        service.requestReversal('player-123', 'tenant-001', 'exclusion-123'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException for permanent exclusion', async () => {
      const permanentExclusion = {
        ...mockExclusion,
        duration: SelfExclusionDuration.PERMANENT,
      };
      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(permanentExclusion as any);

      await expect(
        service.requestReversal('player-123', 'tenant-001', 'exclusion-123'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException if reversal request exists', async () => {
      const mockReversalRequest = {
        id: 'reversal-123',
        exclusionId: 'exclusion-123',
        status: ReversalRequestStatus.PENDING,
      };

      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(mockExclusion as any);
      jest.spyOn(reversalRequestRepo, 'findOne').mockResolvedValue(mockReversalRequest as any);

      await expect(
        service.requestReversal('player-123', 'tenant-001', 'exclusion-123'),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('processReversal', () => {
    const mockReversalRequest = {
      id: 'reversal-123',
      exclusionId: 'exclusion-123',
      playerId: 'player-123',
      tenantId: 'tenant-001',
      status: ReversalRequestStatus.COOLING_OFF,
      coolingOffEndsAt: new Date(Date.now() - 1000),
      kycReverified: true,
    };

    it('should approve reversal successfully', async () => {
      jest.spyOn(reversalRequestRepo, 'findOne').mockResolvedValue(mockReversalRequest as any);
      jest.spyOn(reversalRequestRepo, 'save').mockResolvedValue({
        ...mockReversalRequest,
        status: ReversalRequestStatus.APPROVED,
      } as any);
      jest.spyOn(selfExclusionRepo, 'update').mockResolvedValue({} as any);
      jest.spyOn(playerRepo, 'update').mockResolvedValue({} as any);

      const result = await service.processReversal(
        'reversal-123',
        'tenant-001',
        true,
        'admin-123',
        'Approved',
      );

      expect(result.status).toBe(ReversalRequestStatus.APPROVED);
      expect(selfExclusionRepo.update).toHaveBeenCalled();
      expect(playerRepo.update).toHaveBeenCalledWith(
        { id: 'player-123', tenantId: 'tenant-001' },
        { status: PlayerStatus.ACTIVE },
      );
      expect(kafkaService.publish).toHaveBeenCalled();
    });

    it('should reject reversal successfully', async () => {
      jest.spyOn(reversalRequestRepo, 'findOne').mockResolvedValue(mockReversalRequest as any);
      jest.spyOn(reversalRequestRepo, 'save').mockResolvedValue({
        ...mockReversalRequest,
        status: ReversalRequestStatus.REJECTED,
      } as any);

      const result = await service.processReversal(
        'reversal-123',
        'tenant-001',
        false,
        'admin-123',
        'Not ready',
      );

      expect(result.status).toBe(ReversalRequestStatus.REJECTED);
      expect(selfExclusionRepo.update).not.toHaveBeenCalled();
      expect(playerRepo.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if reversal request not found', async () => {
      jest.spyOn(reversalRequestRepo, 'findOne').mockResolvedValue(null);

      await expect(
        service.processReversal('reversal-123', 'tenant-001', true),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if cooling-off period not ended', async () => {
      const notReadyRequest = {
        ...mockReversalRequest,
        coolingOffEndsAt: new Date(Date.now() + 1000),
      };
      jest.spyOn(reversalRequestRepo, 'findOne').mockResolvedValue(notReadyRequest as any);

      await expect(
        service.processReversal('reversal-123', 'tenant-001', true),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if KYC not reverified', async () => {
      const noKycRequest = {
        ...mockReversalRequest,
        kycReverified: false,
      };
      jest.spyOn(reversalRequestRepo, 'findOne').mockResolvedValue(noKycRequest as any);

      await expect(
        service.processReversal('reversal-123', 'tenant-001', true),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getExclusionHistory', () => {
    it('should return exclusion history', async () => {
      const mockHistory = [mockExclusion, { ...mockExclusion, id: 'exclusion-456' }];
      jest.spyOn(selfExclusionRepo, 'find').mockResolvedValue(mockHistory as any);

      const result = await service.getExclusionHistory('player-123', 'tenant-001');

      expect(result).toEqual(mockHistory);
      expect(selfExclusionRepo.find).toHaveBeenCalledWith({
        where: { playerId: 'player-123', tenantId: 'tenant-001' },
        order: { createdAt: 'DESC' },
      });
    });
  });

  describe('getActiveExclusion', () => {
    it('should return active exclusion', async () => {
      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(mockExclusion as any);

      const result = await service.getActiveExclusion('player-123', 'tenant-001');

      expect(result).toEqual(mockExclusion);
    });

    it('should auto-expire and return null if exclusion expired', async () => {
      const expiredExclusion = {
        ...mockExclusion,
        expiresAt: new Date(Date.now() - 1000),
      };
      jest.spyOn(selfExclusionRepo, 'findOne')
        .mockResolvedValueOnce(expiredExclusion as any)
        .mockResolvedValueOnce(expiredExclusion as any);
      jest.spyOn(selfExclusionRepo, 'save').mockResolvedValue({} as any);
      jest.spyOn(playerRepo, 'update').mockResolvedValue({} as any);

      const result = await service.getActiveExclusion('player-123', 'tenant-001');

      expect(result).toBeNull();
    });
  });
});
