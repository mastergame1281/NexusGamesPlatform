import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { Repository } from 'typeorm';
import { GamstopService } from './gamstop.service';
import { GamstopCheck } from '../entities/gamstop-check.entity';
import { Player } from '../../player/entities/player.entity';
import { AuditService } from '../../audit/audit.service';
import { AuditAction } from '../../audit/entities/audit-log.entity';
import { GamstopMockProvider } from '../providers/gamstop-mock.provider';
import { GamstopApiProvider } from '../providers/gamstop-api.provider';
import {
  GamstopCheckReason,
  GamstopExclusionStatus,
} from '../types/gamstop.types';

describe('GamstopService', () => {
  let service: GamstopService;
  let gamstopCheckRepo: Repository<GamstopCheck>;
  let playerRepo: Repository<Player>;
  let auditService: AuditService;
  let mockProvider: GamstopMockProvider;

  const mockPlayer = {
    id: 'player-123',
    tenantId: 'tenant-123',
    firstName: 'John',
    lastName: 'Doe',
    dateOfBirth: new Date('1990-01-01'),
    email: 'john.doe@example.com',
    postalCode: 'SW1A 1AA',
    country: 'GB',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GamstopService,
        {
          provide: getRepositoryToken(GamstopCheck),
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
          },
        },
        {
          provide: AuditService,
          useValue: {
            log: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: any) => {
              const config = {
                GAMSTOP_USE_MOCK: true,
                GAMSTOP_ENABLED_TENANTS: '',
              };
              return config[key] ?? defaultValue;
            }),
          },
        },
        {
          provide: HttpService,
          useValue: {
            post: jest.fn(),
            get: jest.fn(),
          },
        },
        GamstopMockProvider,
        GamstopApiProvider,
      ],
    }).compile();

    service = module.get<GamstopService>(GamstopService);
    gamstopCheckRepo = module.get<Repository<GamstopCheck>>(
      getRepositoryToken(GamstopCheck),
    );
    playerRepo = module.get<Repository<Player>>(getRepositoryToken(Player));
    auditService = module.get<AuditService>(AuditService);
    mockProvider = module.get<GamstopMockProvider>(GamstopMockProvider);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('checkPlayer', () => {
    it('should perform GAMSTOP check for UK player', async () => {
      // Arrange
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as any);
      jest.spyOn(gamstopCheckRepo, 'create').mockReturnValue({
        checkId: 'check-123',
      } as any);
      jest.spyOn(gamstopCheckRepo, 'save').mockResolvedValue({
        id: 'gamstop-check-id',
        checkId: 'check-123',
      } as any);

      // Act
      const result = await service.checkPlayer(
        mockPlayer.id,
        mockPlayer.tenantId,
        GamstopCheckReason.REGISTRATION,
      );

      // Assert
      expect(result).toBeDefined();
      expect(result.isExcluded).toBe(false);
      expect(result.status).toBe(GamstopExclusionStatus.NOT_EXCLUDED);
      expect(result.checkId).toBeDefined();
      expect(playerRepo.findOne).toHaveBeenCalledWith({
        where: { id: mockPlayer.id, tenantId: mockPlayer.tenantId },
      });
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should detect excluded player', async () => {
      // Arrange
      const excludedPlayer = {
        ...mockPlayer,
        email: 'excluded.player@test.com',
      };
      jest
        .spyOn(playerRepo, 'findOne')
        .mockResolvedValue(excludedPlayer as any);
      jest.spyOn(gamstopCheckRepo, 'create').mockReturnValue({
        checkId: 'check-123',
      } as any);
      jest.spyOn(gamstopCheckRepo, 'save').mockResolvedValue({
        id: 'gamstop-check-id',
        checkId: 'check-123',
      } as any);

      // Act
      const result = await service.checkPlayer(
        excludedPlayer.id,
        excludedPlayer.tenantId,
        GamstopCheckReason.REGISTRATION,
      );

      // Assert
      expect(result.isExcluded).toBe(true);
      expect(result.status).toBe(GamstopExclusionStatus.EXCLUDED);
      expect(result.exclusionEndDate).toBeDefined();
    });

    it('should skip check for non-UK players', async () => {
      // Arrange
      const nonUkPlayer = {
        ...mockPlayer,
        country: 'US',
      };
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(nonUkPlayer as any);

      // Act
      const result = await service.checkPlayer(
        nonUkPlayer.id,
        nonUkPlayer.tenantId,
        GamstopCheckReason.REGISTRATION,
      );

      // Assert
      expect(result.isExcluded).toBe(false);
      expect(result.checkId).toContain('skipped-country');
      expect(gamstopCheckRepo.save).not.toHaveBeenCalled();
    });

    it('should throw error if player not found', async () => {
      // Arrange
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(null);

      // Act & Assert
      await expect(
        service.checkPlayer(
          'non-existent-player',
          'tenant-123',
          GamstopCheckReason.REGISTRATION,
        ),
      ).rejects.toThrow('Player non-existent-player not found');
    });
  });

  describe('getPlayerCheckHistory', () => {
    it('should return check history for player', async () => {
      // Arrange
      const mockChecks = [
        {
          id: 'check-1',
          playerId: mockPlayer.id,
          tenantId: mockPlayer.tenantId,
          reason: GamstopCheckReason.REGISTRATION,
          status: GamstopExclusionStatus.NOT_EXCLUDED,
          isExcluded: false,
          createdAt: new Date(),
        },
        {
          id: 'check-2',
          playerId: mockPlayer.id,
          tenantId: mockPlayer.tenantId,
          reason: GamstopCheckReason.LOGIN,
          status: GamstopExclusionStatus.NOT_EXCLUDED,
          isExcluded: false,
          createdAt: new Date(),
        },
      ];
      jest.spyOn(gamstopCheckRepo, 'find').mockResolvedValue(mockChecks as any);

      // Act
      const result = await service.getPlayerCheckHistory(
        mockPlayer.id,
        mockPlayer.tenantId,
        10,
      );

      // Assert
      expect(result).toHaveLength(2);
      expect(gamstopCheckRepo.find).toHaveBeenCalledWith({
        where: { playerId: mockPlayer.id, tenantId: mockPlayer.tenantId },
        order: { createdAt: 'DESC' },
        take: 10,
      });
    });
  });

  describe('getLatestCheck', () => {
    it('should return latest check for player', async () => {
      // Arrange
      const mockCheck = {
        id: 'check-1',
        playerId: mockPlayer.id,
        tenantId: mockPlayer.tenantId,
        reason: GamstopCheckReason.REGISTRATION,
        status: GamstopExclusionStatus.NOT_EXCLUDED,
        isExcluded: false,
        createdAt: new Date(),
      };
      jest.spyOn(gamstopCheckRepo, 'findOne').mockResolvedValue(mockCheck as any);

      // Act
      const result = await service.getLatestCheck(
        mockPlayer.id,
        mockPlayer.tenantId,
      );

      // Assert
      expect(result).toBeDefined();
      expect(result).not.toBeNull();
      expect(result!.id).toBe('check-1');
      expect(gamstopCheckRepo.findOne).toHaveBeenCalledWith({
        where: { playerId: mockPlayer.id, tenantId: mockPlayer.tenantId },
        order: { createdAt: 'DESC' },
      });
    });

    it('should return null if no checks exist', async () => {
      // Arrange
      jest.spyOn(gamstopCheckRepo, 'findOne').mockResolvedValue(null);

      // Act
      const result = await service.getLatestCheck(
        mockPlayer.id,
        mockPlayer.tenantId,
      );

      // Assert
      expect(result).toBeNull();
    });
  });

  describe('healthCheck', () => {
    it('should return true for healthy GAMSTOP provider', async () => {
      // Act
      const result = await service.healthCheck();

      // Assert
      expect(result).toBe(true);
    });
  });

  describe('isEnabledForTenant', () => {
    it('should return true when no specific tenants configured', async () => {
      // Act
      const result = await service.isEnabledForTenant('any-tenant');

      // Assert
      expect(result).toBe(true);
    });
  });

  describe('fail-closed behavior', () => {
    it('should block player (isExcluded=true) when GAMSTOP API fails with fail-closed mode', async () => {
      // Arrange
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as any);
      jest
        .spyOn(mockProvider, 'checkExclusion')
        .mockRejectedValue(new Error('GAMSTOP API unavailable'));
      jest.spyOn(gamstopCheckRepo, 'create').mockReturnValue({
        checkId: 'error-check-123',
      } as any);
      jest.spyOn(gamstopCheckRepo, 'save').mockResolvedValue({
        id: 'gamstop-check-error-id',
        checkId: 'error-check-123',
      } as any);

      // Act
      const result = await service.checkPlayer(
        mockPlayer.id,
        mockPlayer.tenantId,
        GamstopCheckReason.REGISTRATION,
      );

      // Assert
      expect(result).toBeDefined();
      expect(result.isExcluded).toBe(true); // CRITICAL: Fail-closed = block player
      expect(result.status).toBe(GamstopExclusionStatus.ERROR);
      expect(result.errorMessage).toBe('GAMSTOP API unavailable');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'GAMSTOP_CHECK_PERFORMED',
          metadata: expect.objectContaining({
            failMode: 'closed',
            failClosedApplied: true,
            errorMessage: 'GAMSTOP API unavailable',
          }),
        }),
      );
    });

    it('should allow player (isExcluded=false) when GAMSTOP API fails with fail-open mode', async () => {
      // Arrange - reconfigure service with fail-open mode
      const configServiceMock = {
        get: jest.fn((key: string, defaultValue?: any) => {
          const config = {
            GAMSTOP_USE_MOCK: true,
            GAMSTOP_ENABLED_TENANTS: '',
            GAMSTOP_FAIL_MODE: 'open', // Override to fail-open
          };
          return config[key] ?? defaultValue;
        }),
      };

      const mockProviderForFailOpen = {
        checkExclusion: jest
          .fn()
          .mockRejectedValue(new Error('GAMSTOP API unavailable')),
        healthCheck: jest.fn().mockResolvedValue(true),
      };

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          GamstopService,
          {
            provide: getRepositoryToken(GamstopCheck),
            useValue: gamstopCheckRepo,
          },
          {
            provide: getRepositoryToken(Player),
            useValue: playerRepo,
          },
          {
            provide: AuditService,
            useValue: auditService,
          },
          {
            provide: ConfigService,
            useValue: configServiceMock,
          },
          {
            provide: HttpService,
            useValue: {
              post: jest.fn(),
              get: jest.fn(),
            },
          },
          {
            provide: GamstopMockProvider,
            useValue: mockProviderForFailOpen,
          },
          GamstopApiProvider,
        ],
      }).compile();

      const failOpenService = module.get<GamstopService>(GamstopService);

      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as any);
      jest.spyOn(gamstopCheckRepo, 'create').mockReturnValue({
        checkId: 'error-check-456',
      } as any);
      jest.spyOn(gamstopCheckRepo, 'save').mockResolvedValue({
        id: 'gamstop-check-error-id',
        checkId: 'error-check-456',
      } as any);

      // Act
      const result = await failOpenService.checkPlayer(
        mockPlayer.id,
        mockPlayer.tenantId,
        GamstopCheckReason.DEPOSIT,
      );

      // Assert
      expect(result).toBeDefined();
      expect(result.isExcluded).toBe(false); // Fail-open = allow player
      expect(result.status).toBe(GamstopExclusionStatus.ERROR);
      expect(result.errorMessage).toBe('GAMSTOP API unavailable');
    });

    it('should use tenant-specific fail mode when configured', async () => {
      // Arrange - tenant-specific override
      const configServiceMock = {
        get: jest.fn((key: string, defaultValue?: any) => {
          const config = {
            GAMSTOP_USE_MOCK: true,
            GAMSTOP_ENABLED_TENANTS: '',
            GAMSTOP_FAIL_MODE: 'closed', // Global default
            'GAMSTOP_FAIL_MODE_TENANT-123': 'open', // Tenant-specific override
          };
          return config[key] ?? defaultValue;
        }),
      };

      const mockProviderForTenant = {
        checkExclusion: jest
          .fn()
          .mockRejectedValue(new Error('GAMSTOP API unavailable')),
        healthCheck: jest.fn().mockResolvedValue(true),
      };

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          GamstopService,
          {
            provide: getRepositoryToken(GamstopCheck),
            useValue: gamstopCheckRepo,
          },
          {
            provide: getRepositoryToken(Player),
            useValue: playerRepo,
          },
          {
            provide: AuditService,
            useValue: auditService,
          },
          {
            provide: ConfigService,
            useValue: configServiceMock,
          },
          {
            provide: HttpService,
            useValue: {
              post: jest.fn(),
              get: jest.fn(),
            },
          },
          {
            provide: GamstopMockProvider,
            useValue: mockProviderForTenant,
          },
          GamstopApiProvider,
        ],
      }).compile();

      const tenantService = module.get<GamstopService>(GamstopService);

      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as any);
      jest.spyOn(gamstopCheckRepo, 'create').mockReturnValue({
        checkId: 'error-check-789',
      } as any);
      jest.spyOn(gamstopCheckRepo, 'save').mockResolvedValue({
        id: 'gamstop-check-error-id',
        checkId: 'error-check-789',
      } as any);

      // Act
      const result = await tenantService.checkPlayer(
        mockPlayer.id,
        mockPlayer.tenantId,
        GamstopCheckReason.LOGIN,
      );

      // Assert
      expect(result.isExcluded).toBe(false); // Tenant override: fail-open
      expect(result.status).toBe(GamstopExclusionStatus.ERROR);
    });
  });

  describe('logConfigurationChange', () => {
    it('should log configuration change to audit trail', async () => {
      // Act
      await service.logConfigurationChange(
        'tenant-123',
        'GAMSTOP_FAIL_MODE',
        'closed',
        'open',
        'admin-456',
        '192.168.1.1',
        'Mozilla/5.0',
      );

      // Assert
      expect(auditService.log).toHaveBeenCalledWith({
        tenantId: 'tenant-123',
        action: 'GAMSTOP_CONFIG_UPDATED',
        entityType: 'GamstopConfig',
        entityId: 'tenant-123-GAMSTOP_FAIL_MODE',
        adminId: 'admin-456',
        oldValues: { GAMSTOP_FAIL_MODE: 'closed' },
        newValues: { GAMSTOP_FAIL_MODE: 'open' },
        metadata: {
          configKey: 'GAMSTOP_FAIL_MODE',
          previousValue: 'closed',
          newValue: 'open',
          changedBy: 'admin-456',
        },
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
      });
    });
  });
});
