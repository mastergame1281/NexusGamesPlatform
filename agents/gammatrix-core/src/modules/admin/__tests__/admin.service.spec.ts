import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdminService } from '../admin.service';
import { Player, PlayerStatus } from '../../player/entities/player.entity';
import { Wallet, WalletStatus, WalletType } from '../../wallet/entities/wallet.entity';
import { Transaction, TransactionType, TransactionStatus } from '../../transaction/entities/transaction.entity';
import { Admin } from '../../auth/entities/admin.entity';
import { AuditLog } from '../../audit/entities/audit-log.entity';
import { WalletService } from '../../wallet/wallet.service';
import { NotFoundException } from '@nestjs/common';

describe('AdminService', () => {
  let service: AdminService;
  let playerRepo: jest.Mocked<Repository<Player>>;
  let walletRepo: jest.Mocked<Repository<Wallet>>;
  let transactionRepo: jest.Mocked<Repository<Transaction>>;
  let walletService: jest.Mocked<WalletService>;

  const mockWallet = {
    id: 'wallet-123',
    playerId: 'player-123',
    currency: 'USD',
    walletType: WalletType.REAL_MONEY,
    balance: 1000,
    availableBalance: 1000,
    reservedBalance: 0,
    status: WalletStatus.ACTIVE,
    lastTransactionAt: new Date(),
    metadata: {},
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Wallet;

  const mockPlayer: Partial<Player> = {
    id: 'player-123',
    email: 'test@example.com',
    username: 'testuser',
    firstName: 'John',
    lastName: 'Doe',
    status: PlayerStatus.ACTIVE,
    createdAt: new Date(),
  };

  beforeEach(async () => {
    const mockPlayerRepo = {
      findAndCount: jest.fn(),
      count: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue({
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[mockPlayer], 1]),
      }),
    };

    const mockWalletRepo = {
      findOne: jest.fn(),
      findAndCount: jest.fn(),
    };

    const mockTransactionRepo = {
      createQueryBuilder: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        clone: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(100),
        getRawOne: jest.fn().mockResolvedValue({ count: '10', total: '1000', average: '100' }),
        innerJoin: jest.fn().mockReturnThis(),
      }),
    };

    const mockWalletService = {
      credit: jest.fn().mockResolvedValue(mockWallet),
      debit: jest.fn().mockResolvedValue(mockWallet),
    };

    const mockAdminRepo = {
      findOne: jest.fn(),
      findAndCount: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue({
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      }),
    };

    const mockAuditLogRepo = {
      find: jest.fn(),
      findAndCount: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue({
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminService,
        { provide: getRepositoryToken(Player), useValue: mockPlayerRepo },
        { provide: getRepositoryToken(Wallet), useValue: mockWalletRepo },
        { provide: getRepositoryToken(Transaction), useValue: mockTransactionRepo },
        { provide: getRepositoryToken(Admin), useValue: mockAdminRepo },
        { provide: getRepositoryToken(AuditLog), useValue: mockAuditLogRepo },
        { provide: WalletService, useValue: mockWalletService },
      ],
    }).compile();

    service = module.get<AdminService>(AdminService);
    playerRepo = module.get(getRepositoryToken(Player));
    walletRepo = module.get(getRepositoryToken(Wallet));
    transactionRepo = module.get(getRepositoryToken(Transaction));
    walletService = module.get(WalletService);
  });

  describe('getWallets', () => {
    it('should return paginated wallets', async () => {
      const wallets = [mockWallet];
      walletRepo.findAndCount.mockResolvedValue([wallets, 1]);

      const result = await service.getWallets({ limit: 10, offset: 0 });

      expect(result.data).toEqual(wallets);
      expect(result.total).toBe(1);
    });

    it('should filter by playerId', async () => {
      walletRepo.findAndCount.mockResolvedValue([[mockWallet], 1]);

      await service.getWallets({ playerId: 'player-123' });

      expect(walletRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ playerId: 'player-123' }),
        })
      );
    });
  });

  describe('adjustWallet', () => {
    it('should credit wallet for positive amount', async () => {
      walletRepo.findOne.mockResolvedValue(mockWallet);

      const result = await service.adjustWallet('wallet-123', {
        amount: 100,
        type: TransactionType.DEPOSIT,
        reason: 'Manual correction',
        adminId: 'admin-1',
      });

      expect(walletService.credit).toHaveBeenCalledWith(
        'wallet-123',
        100,
        TransactionType.DEPOSIT,
        expect.objectContaining({
          adjustmentReason: 'Manual correction',
          adjustedBy: 'admin-1',
        })
      );
      expect(result.success).toBe(true);
    });

    it('should debit wallet for negative amount', async () => {
      walletRepo.findOne.mockResolvedValue(mockWallet);

      const result = await service.adjustWallet('wallet-123', {
        amount: -100,
        type: TransactionType.ADJUSTMENT,
        reason: 'Chargeback',
        adminId: 'admin-1',
      });

      expect(walletService.debit).toHaveBeenCalledWith(
        'wallet-123',
        100,
        TransactionType.ADJUSTMENT,
        expect.anything()
      );
      expect(result.success).toBe(true);
    });

    it('should throw NotFoundException for invalid wallet', async () => {
      walletRepo.findOne.mockResolvedValue(null);

      await expect(
        service.adjustWallet('invalid', {
          amount: 100,
          type: TransactionType.DEPOSIT,
          reason: 'Test',
        })
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('searchPlayers', () => {
    it('should return paginated players', async () => {
      const result = await service.searchPlayers({ limit: 10, offset: 0 });

      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it('should filter by email', async () => {
      await service.searchPlayers({ email: 'test@example.com' });

      const queryBuilder = playerRepo.createQueryBuilder();
      expect(queryBuilder.andWhere).toHaveBeenCalled();
    });
  });

  describe('getDailySettlement', () => {
    it('should return daily settlement report', async () => {
      playerRepo.count.mockResolvedValue(5);

      const result = await service.getDailySettlement({
        date: '2025-11-27',
        currency: 'USD',
      });

      expect(result.date).toBe('2025-11-27');
      expect(result.currency).toBe('USD');
      expect(result.summary).toBeDefined();
      expect(result.deposits).toBeDefined();
      expect(result.withdrawals).toBeDefined();
      expect(result.gaming).toBeDefined();
      expect(result.players).toBeDefined();
    });
  });
});
