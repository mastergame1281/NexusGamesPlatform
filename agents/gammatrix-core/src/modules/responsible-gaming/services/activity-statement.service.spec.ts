import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ActivityStatementService } from './activity-statement.service';
import { Transaction, TransactionType, TransactionStatus } from '../../transaction/entities/transaction.entity';
import { GameRound, GameRoundStatus, GameType } from '../../betting/entities/game-round.entity';
import { Session } from '../../session/entities/session.entity';
import { Player } from '../../player/entities/player.entity';
import { Wallet, WalletType } from '../../wallet/entities/wallet.entity';
import { AuditService } from '../../audit/audit.service';
import { AuditAction } from '../../audit/entities/audit-log.entity';

describe('ActivityStatementService', () => {
  let service: ActivityStatementService;
  let transactionRepo: Repository<Transaction>;
  let gameRoundRepo: Repository<GameRound>;
  let sessionRepo: Repository<Session>;
  let playerRepo: Repository<Player>;
  let walletRepo: Repository<Wallet>;
  let auditService: AuditService;

  const mockPlayerId = 'player-123';
  const mockTenantId = 'tenant-456';
  const mockWalletId = 'wallet-789';

  const mockPlayer = {
    id: mockPlayerId,
    tenantId: mockTenantId,
    email: 'test@example.com',
    username: 'testplayer',
  } as Player;

  const mockWallet = {
    id: mockWalletId,
    playerId: mockPlayerId,
    walletType: WalletType.REAL_MONEY,
    currency: 'USD',
  } as Wallet;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ActivityStatementService,
        {
          provide: getRepositoryToken(Transaction),
          useValue: {
            find: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(GameRound),
          useValue: {
            find: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Session),
          useValue: {
            createQueryBuilder: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Player),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Wallet),
          useValue: {
            find: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            log: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<ActivityStatementService>(ActivityStatementService);
    transactionRepo = module.get<Repository<Transaction>>(getRepositoryToken(Transaction));
    gameRoundRepo = module.get<Repository<GameRound>>(getRepositoryToken(GameRound));
    sessionRepo = module.get<Repository<Session>>(getRepositoryToken(Session));
    playerRepo = module.get<Repository<Player>>(getRepositoryToken(Player));
    walletRepo = module.get<Repository<Wallet>>(getRepositoryToken(Wallet));
    auditService = module.get<AuditService>(AuditService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('generateActivityStatement', () => {
    it('should throw NotFoundException if player does not exist', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(null);

      await expect(
        service.generateActivityStatement(
          mockPlayerId,
          mockTenantId,
          {
            from: '2024-01-01',
            to: '2024-01-31',
          },
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if player does not belong to tenant', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue({
        ...mockPlayer,
        tenantId: 'different-tenant',
      } as Player);

      await expect(
        service.generateActivityStatement(
          mockPlayerId,
          mockTenantId,
          {
            from: '2024-01-01',
            to: '2024-01-31',
          },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if date range exceeds 12 months', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer);
      jest.spyOn(walletRepo, 'find').mockResolvedValue([mockWallet]);

      await expect(
        service.generateActivityStatement(
          mockPlayerId,
          mockTenantId,
          {
            from: '2023-01-01',
            to: '2024-01-02', // Over 12 months
          },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if start date is after end date', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer);
      jest.spyOn(walletRepo, 'find').mockResolvedValue([mockWallet]);

      await expect(
        service.generateActivityStatement(
          mockPlayerId,
          mockTenantId,
          {
            from: '2024-01-31',
            to: '2024-01-01',
          },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should generate empty statement if player has no wallets', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer);
      jest.spyOn(walletRepo, 'find').mockResolvedValue([]);

      const result = await service.generateActivityStatement(
        mockPlayerId,
        mockTenantId,
        {
          from: '2024-01-01',
          to: '2024-01-31',
        },
      );

      expect(result.playerId).toBe(mockPlayerId);
      expect(result.tenantId).toBe(mockTenantId);
      expect(result.summary.totalDeposits).toBe(0);
      expect(result.summary.totalWithdrawals).toBe(0);
      expect(result.deposits).toHaveLength(0);
      expect(result.withdrawals).toHaveLength(0);
    });

    it('should generate activity statement with deposits and withdrawals', async () => {
      const mockDeposits: Transaction[] = [
        {
          id: 'txn-1',
          walletId: mockWalletId,
          type: TransactionType.DEPOSIT,
          amount: 100,
          currency: 'USD',
          status: TransactionStatus.COMPLETED,
          createdAt: new Date('2024-01-15'),
        } as Transaction,
      ];

      const mockWithdrawals: Transaction[] = [
        {
          id: 'txn-2',
          walletId: mockWalletId,
          type: TransactionType.WITHDRAWAL,
          amount: 50,
          currency: 'USD',
          status: TransactionStatus.COMPLETED,
          createdAt: new Date('2024-01-20'),
        } as Transaction,
      ];

      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer);
      jest.spyOn(walletRepo, 'find').mockResolvedValue([mockWallet]);
      jest.spyOn(transactionRepo, 'find')
        .mockResolvedValueOnce(mockDeposits) // First call for deposits
        .mockResolvedValueOnce(mockWithdrawals) // Second call for withdrawals
        .mockResolvedValueOnce([]); // Third call for bonuses
      jest.spyOn(gameRoundRepo, 'find').mockResolvedValue([]);

      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      jest.spyOn(sessionRepo, 'createQueryBuilder').mockReturnValue(mockQueryBuilder as any);

      const result = await service.generateActivityStatement(
        mockPlayerId,
        mockTenantId,
        {
          from: '2024-01-01',
          to: '2024-01-31',
        },
      );

      expect(result.summary.totalDeposits).toBe(100);
      expect(result.summary.totalWithdrawals).toBe(50);
      expect(result.deposits).toHaveLength(1);
      expect(result.withdrawals).toHaveLength(1);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AuditAction.ACTIVITY_STATEMENT_GENERATED,
          playerId: mockPlayerId,
          tenantId: mockTenantId,
        }),
      );
    });

    it('should calculate net position correctly', async () => {
      const mockDeposits: Transaction[] = [
        {
          id: 'txn-1',
          walletId: mockWalletId,
          type: TransactionType.DEPOSIT,
          amount: 100,
          currency: 'USD',
          status: TransactionStatus.COMPLETED,
          createdAt: new Date('2024-01-15'),
        } as Transaction,
      ];

      const mockGameRounds: GameRound[] = [
        {
          id: 'game-1',
          playerId: mockPlayerId,
          gameCode: 'SLOT001',
          gameName: 'Test Slot',
          gameType: GameType.SLOT,
          provider: 'TEST',
          totalBetAmount: 10,
          totalWinAmount: 20,
          netResult: 10,
          currency: 'USD',
          status: GameRoundStatus.SETTLED,
          settledAt: new Date('2024-01-16'),
          createdAt: new Date('2024-01-16'),
        } as GameRound,
      ];

      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer);
      jest.spyOn(walletRepo, 'find').mockResolvedValue([mockWallet]);
      jest.spyOn(transactionRepo, 'find')
        .mockResolvedValueOnce(mockDeposits)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);
      jest.spyOn(gameRoundRepo, 'find').mockResolvedValue(mockGameRounds);

      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      jest.spyOn(sessionRepo, 'createQueryBuilder').mockReturnValue(mockQueryBuilder as any);

      const result = await service.generateActivityStatement(
        mockPlayerId,
        mockTenantId,
        {
          from: '2024-01-01',
          to: '2024-01-31',
        },
      );

      // Net position = deposits - withdrawals + won - wagered
      // = 100 - 0 + 20 - 10 = 110
      expect(result.summary.netPosition).toBe(110);
      expect(result.summary.totalWagered).toBe(10);
      expect(result.summary.totalWon).toBe(20);
    });
  });
});
