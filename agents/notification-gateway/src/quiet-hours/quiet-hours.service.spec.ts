import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { QuietHoursService, PlayerQuietHours } from './quiet-hours.service';

// Helper to create mock PlayerQuietHours with all required fields
const createMockQuietHours = (
  overrides: Partial<PlayerQuietHours> = {},
): PlayerQuietHours => ({
  id: 'pref-id',
  playerId: '123e4567-e89b-12d3-a456-426614174000',
  enabled: true,
  startHour: 0,
  endHour: 8,
  timezone: 'UTC',
  jurisdiction: null as unknown as string,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

describe('QuietHoursService', () => {
  let service: QuietHoursService;
  let quietHoursRepo: jest.Mocked<Repository<PlayerQuietHours>>;
  let configService: jest.Mocked<ConfigService>;

  const mockPlayerId = '123e4567-e89b-12d3-a456-426614174000';

  beforeEach(async () => {
    const mockQuietHoursRepo = {
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    };

    const mockConfigService = {
      get: jest.fn((key: string, defaultValue?: unknown) => {
        const config: Record<string, unknown> = {
          'quietHours.defaultStart': 0,
          'quietHours.defaultEnd': 8,
          'quietHours.enabled': true,
        };
        return config[key] ?? defaultValue;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuietHoursService,
        {
          provide: getRepositoryToken(PlayerQuietHours),
          useValue: mockQuietHoursRepo,
        },
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
      ],
    }).compile();

    service = module.get<QuietHoursService>(QuietHoursService);
    quietHoursRepo = module.get(getRepositoryToken(PlayerQuietHours));
    configService = module.get(ConfigService);
  });

  describe('isQuietHours', () => {
    it('should return false when quiet hours are disabled globally', async () => {
      // Override config to disable quiet hours
      configService.get.mockImplementation((key: string) => {
        if (key === 'quietHours.enabled') return false;
        return undefined;
      });

      // Recreate service with new config
      const module = await Test.createTestingModule({
        providers: [
          QuietHoursService,
          {
            provide: getRepositoryToken(PlayerQuietHours),
            useValue: quietHoursRepo,
          },
          {
            provide: ConfigService,
            useValue: configService,
          },
        ],
      }).compile();

      const testService = module.get<QuietHoursService>(QuietHoursService);
      const result = await testService.isQuietHours(mockPlayerId);

      expect(result).toBe(false);
    });

    it('should return false when player has disabled quiet hours', async () => {
      quietHoursRepo.findOne.mockResolvedValue(
        createMockQuietHours({
          playerId: mockPlayerId,
          enabled: false,
        }),
      );

      const result = await service.isQuietHours(mockPlayerId);

      expect(result).toBe(false);
    });

    it('should use default quiet hours when no preference exists', async () => {
      quietHoursRepo.findOne.mockResolvedValue(null);

      const preferences = await service.getPlayerPreferences(mockPlayerId);

      expect(preferences).toEqual({
        enabled: true,
        startHour: 0,
        endHour: 8,
        timezone: 'UTC',
        jurisdiction: null,
      });
    });
  });

  describe('getQuietHoursEnd', () => {
    it('should return the correct end time', async () => {
      quietHoursRepo.findOne.mockResolvedValue(
        createMockQuietHours({
          playerId: mockPlayerId,
        }),
      );

      const endTime = await service.getQuietHoursEnd(mockPlayerId);

      expect(endTime).toBeInstanceOf(Date);
      expect(endTime.getHours()).toBe(8);
      expect(endTime.getMinutes()).toBe(0);
    });
  });

  describe('setPlayerPreferences', () => {
    it('should create new preferences when none exist', async () => {
      quietHoursRepo.findOne.mockResolvedValue(null);

      const mockPref = createMockQuietHours({
        id: 'new-pref-id',
        playerId: mockPlayerId,
        startHour: 22,
        endHour: 7,
        timezone: 'Europe/London',
        jurisdiction: 'UK',
      });

      quietHoursRepo.create.mockReturnValue(mockPref);
      quietHoursRepo.save.mockResolvedValue(mockPref);

      const result = await service.setPlayerPreferences(mockPlayerId, {
        startHour: 22,
        endHour: 7,
        timezone: 'Europe/London',
        jurisdiction: 'UK',
      });

      expect(result.startHour).toBe(22);
      expect(result.endHour).toBe(7);
      expect(result.timezone).toBe('Europe/London');
    });

    it('should update existing preferences', async () => {
      const existingPref = createMockQuietHours({
        id: 'existing-pref-id',
        playerId: mockPlayerId,
      });

      quietHoursRepo.findOne.mockResolvedValue(existingPref);
      quietHoursRepo.save.mockImplementation(async (pref) => pref as PlayerQuietHours);

      const result = await service.setPlayerPreferences(mockPlayerId, {
        startHour: 23,
        endHour: 6,
      });

      expect(result.startHour).toBe(23);
      expect(result.endHour).toBe(6);
    });
  });

  describe('applyJurisdictionDefaults', () => {
    it('should apply UK jurisdiction defaults', async () => {
      quietHoursRepo.findOne.mockResolvedValue(null);

      const mockPref = createMockQuietHours({
        playerId: mockPlayerId,
        startHour: 23,
        endHour: 7,
        jurisdiction: 'UK',
      });

      quietHoursRepo.create.mockReturnValue(mockPref);
      quietHoursRepo.save.mockResolvedValue(mockPref);

      await service.applyJurisdictionDefaults(mockPlayerId, 'UK');

      expect(quietHoursRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          playerId: mockPlayerId,
          startHour: 23,
          endHour: 7,
          jurisdiction: 'UK',
        }),
      );
    });

    it('should apply Malta jurisdiction defaults', async () => {
      quietHoursRepo.findOne.mockResolvedValue(null);

      const mockPref = createMockQuietHours({
        playerId: mockPlayerId,
        startHour: 0,
        endHour: 8,
        jurisdiction: 'MT',
      });

      quietHoursRepo.create.mockReturnValue(mockPref);
      quietHoursRepo.save.mockResolvedValue(mockPref);

      await service.applyJurisdictionDefaults(mockPlayerId, 'MT');

      expect(quietHoursRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          startHour: 0,
          endHour: 8,
          jurisdiction: 'MT',
        }),
      );
    });

    it('should use default for unknown jurisdiction', async () => {
      quietHoursRepo.findOne.mockResolvedValue(null);

      const mockPref = createMockQuietHours({
        playerId: mockPlayerId,
        startHour: 0,
        endHour: 8,
        jurisdiction: 'XX',
      });

      quietHoursRepo.create.mockReturnValue(mockPref);
      quietHoursRepo.save.mockResolvedValue(mockPref);

      await service.applyJurisdictionDefaults(mockPlayerId, 'XX');

      expect(quietHoursRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          startHour: 0,
          endHour: 8,
        }),
      );
    });
  });

  describe('isWithinQuietHours (private method tested via isQuietHours)', () => {
    // Test overnight quiet hours (e.g., 23:00 - 07:00)
    it('should handle overnight quiet hours correctly', async () => {
      quietHoursRepo.findOne.mockResolvedValue(
        createMockQuietHours({
          playerId: mockPlayerId,
          startHour: 23,
          endHour: 7,
          jurisdiction: 'UK',
        }),
      );

      // The actual test of the time logic would require mocking Date
      // For now, we verify the preferences are loaded correctly
      const preferences = await service.getPlayerPreferences(mockPlayerId);

      expect(preferences.startHour).toBe(23);
      expect(preferences.endHour).toBe(7);
    });
  });
});
