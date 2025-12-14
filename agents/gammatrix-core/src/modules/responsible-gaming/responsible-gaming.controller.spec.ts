import { Test, TestingModule } from '@nestjs/testing';
import { ResponsibleGamingController } from './responsible-gaming.controller';
import { ActivityStatementService } from './services/activity-statement.service';
import { ActivityStatementDto } from './dto/activity-statement.dto';
import { PlayerAccessGuard } from '../../common/guards/player-access.guard';

describe('ResponsibleGamingController', () => {
  let controller: ResponsibleGamingController;
  let activityStatementService: ActivityStatementService;

  const mockActivityStatement: ActivityStatementDto = {
    playerId: 'player-123',
    tenantId: 'tenant-456',
    period: {
      from: '2024-01-01',
      to: '2024-01-31',
    },
    generatedAt: new Date('2024-02-01'),
    summary: {
      totalDeposits: 100,
      totalWithdrawals: 50,
      totalWagered: 200,
      totalWon: 180,
      netPosition: 30,
      totalSessionTime: 120,
    },
    deposits: [],
    withdrawals: [],
    gamingActivity: [],
    bonuses: [],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ResponsibleGamingController],
      providers: [
        {
          provide: ActivityStatementService,
          useValue: {
            generateActivityStatement: jest.fn().mockResolvedValue(mockActivityStatement),
          },
        },
        {
          provide: PlayerAccessGuard,
          useValue: {
            canActivate: jest.fn().mockReturnValue(true),
          },
        },
      ],
    })
      .overrideGuard(PlayerAccessGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<ResponsibleGamingController>(ResponsibleGamingController);
    activityStatementService = module.get<ActivityStatementService>(ActivityStatementService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getActivityStatement', () => {
    it('should generate activity statement for player', async () => {
      const mockRequest = {
        headers: {
          'x-forwarded-for': '192.168.1.1',
          'user-agent': 'Mozilla/5.0',
        },
        ip: '127.0.0.1',
      } as any;

      const mockUser = {
        sub: 'player-123',
        tenantId: 'tenant-456',
        type: 'player',
      };

      const result = await controller.getActivityStatement(
        'player-123',
        { from: '2024-01-01', to: '2024-01-31' },
        'tenant-456',
        mockUser,
        mockRequest,
      );

      expect(result).toEqual(mockActivityStatement);
      expect(activityStatementService.generateActivityStatement).toHaveBeenCalledWith(
        'player-123',
        'tenant-456',
        { from: '2024-01-01', to: '2024-01-31' },
        '192.168.1.1',
        'Mozilla/5.0',
      );
    });

    it('should use player tenantId when tenantId scope is null', async () => {
      const mockRequest = {
        headers: {},
        ip: '127.0.0.1',
      } as any;

      const mockUser = {
        sub: 'player-123',
        tenantId: 'player-tenant-123',
        type: 'player',
      };

      await controller.getActivityStatement(
        'player-123',
        { from: '2024-01-01', to: '2024-01-31' },
        null, // tenantId is null (player accessing their own data)
        mockUser,
        mockRequest,
      );

      expect(activityStatementService.generateActivityStatement).toHaveBeenCalledWith(
        'player-123',
        'player-tenant-123', // Should use player's tenantId
        { from: '2024-01-01', to: '2024-01-31' },
        '127.0.0.1',
        undefined,
      );
    });
  });
});
