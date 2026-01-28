import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { WalletService } from '../wallet.service';
import { Wallet, WalletType, WalletStatus } from '../entities/wallet.entity';
import { TransactionService } from '../../transaction/transaction.service';
import { TransactionType, TransactionStatus } from '../../transaction/entities/transaction.entity';
import { KafkaService } from '../../../shared/kafka/kafka.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('WalletService', () => {
  let service: WalletService;
  let walletRepo: jest.Mocked<Repository<Wallet>>;
  let transactionService: jest.Mocked<TransactionService>;
  let kafkaService: jest.Mocked<KafkaService>;
  let dataSource: jest.Mocked<DataSource>;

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

  beforeEach(async () => {
    const mockWalletRepo = {
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    };

    const mockTransactionService = {
      create: jest.fn(),
    };

    const mockKafkaService = {
      publish: jest.fn().mockResolvedValue(true),
    };

    const mockDataSource = {
      transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WalletService,
        { provide: getRepositoryToken(Wallet), useValue: mockWalletRepo },
        { provide: TransactionService, useValue: mockTransactionService },
        { provide: KafkaService, useValue: mockKafkaService },
        { provide: DataSource, useValue: mockDataSource },
      ],
    }).compile();

    service = module.get<WalletService>(WalletService);
    walletRepo = module.get(getRepositoryToken(Wallet));
    transactionService = module.get(TransactionService);
    kafkaService = module.get(KafkaService);
    dataSource = module.get(DataSource);
  });

  describe('findOne', () => {
    it('should return wallet when found', async () => {
      walletRepo.findOne.mockResolvedValue(mockWallet);

      const result = await service.findOne('wallet-123');

      expect(result).toEqual(mockWallet);
      expect(walletRepo.findOne).toHaveBeenCalledWith({ where: { id: 'wallet-123' } });
    });

    it('should throw NotFoundException when wallet not found', async () => {
      walletRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne('not-found')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByPlayer', () => {
    it('should return all wallets for a player', async () => {
      const wallets = [mockWallet, { ...mockWallet, id: 'wallet-456', currency: 'EUR' }];
      walletRepo.find.mockResolvedValue(wallets);

      const result = await service.findByPlayer('player-123');

      expect(result).toEqual(wallets);
      expect(walletRepo.find).toHaveBeenCalledWith({ where: { playerId: 'player-123' } });
    });
  });

  describe('findByPlayerAndCurrency', () => {
    it('should return wallet for player and currency', async () => {
      walletRepo.findOne.mockResolvedValue(mockWallet);

      const result = await service.findByPlayerAndCurrency('player-123', 'USD');

      expect(result).toEqual(mockWallet);
    });

    it('should throw NotFoundException when wallet not found', async () => {
      walletRepo.findOne.mockResolvedValue(null);

      await expect(
        service.findByPlayerAndCurrency('player-123', 'EUR')
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('createWallet', () => {
    it('should create a new wallet', async () => {
      walletRepo.findOne.mockResolvedValue(null);
      walletRepo.create.mockReturnValue(mockWallet);
      walletRepo.save.mockResolvedValue(mockWallet);

      const result = await service.createWallet('player-123', 'USD', WalletType.REAL_MONEY);

      expect(result).toEqual(mockWallet);
      expect(walletRepo.create).toHaveBeenCalledWith({
        playerId: 'player-123',
        currency: 'USD',
        walletType: WalletType.REAL_MONEY,
        balance: 0,
        availableBalance: 0,
        reservedBalance: 0,
      });
    });

    it('should throw BadRequestException if wallet already exists', async () => {
      walletRepo.findOne.mockResolvedValue(mockWallet);

      await expect(
        service.createWallet('player-123', 'USD', WalletType.REAL_MONEY)
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('credit', () => {
    it('should credit wallet and publish Kafka event', async () => {
      const updatedWallet = { ...mockWallet, balance: 1100, availableBalance: 1100 };

      (dataSource.transaction as jest.Mock).mockImplementation(async (cb: any) => {
        const manager = {
          findOne: jest.fn().mockResolvedValue({ ...mockWallet }),
          save: jest.fn().mockResolvedValue(updatedWallet),
        };
        return cb(manager);
      });

      transactionService.create.mockResolvedValue({} as any);

      const result = await service.credit('wallet-123', 100, TransactionType.DEPOSIT);

      expect(result.balance).toBe(1100);
      expect(transactionService.create).toHaveBeenCalled();
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.wallet.credited',
        expect.objectContaining({
          walletId: 'wallet-123',
          amount: 100,
        }),
        'player-123'
      );
    });
  });

  describe('debit', () => {
    it('should debit wallet and publish Kafka event', async () => {
      const updatedWallet = { ...mockWallet, balance: 900, availableBalance: 900 };

      (dataSource.transaction as jest.Mock).mockImplementation(async (cb: any) => {
        const manager = {
          findOne: jest.fn().mockResolvedValue({ ...mockWallet }),
          save: jest.fn().mockResolvedValue(updatedWallet),
        };
        return cb(manager);
      });

      transactionService.create.mockResolvedValue({} as any);

      const result = await service.debit('wallet-123', 100, TransactionType.WITHDRAWAL);

      expect(result.balance).toBe(900);
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.wallet.debited',
        expect.objectContaining({
          walletId: 'wallet-123',
          amount: 100,
        }),
        'player-123'
      );
    });

    it('should throw BadRequestException for insufficient balance', async () => {
      const lowBalanceWallet = { ...mockWallet, availableBalance: 50 };

      (dataSource.transaction as jest.Mock).mockImplementation(async (cb: any) => {
        const manager = {
          findOne: jest.fn().mockResolvedValue(lowBalanceWallet),
        };
        return cb(manager);
      });

      await expect(
        service.debit('wallet-123', 100, TransactionType.WITHDRAWAL)
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('lock', () => {
    it('should lock wallet and publish Kafka event', async () => {
      const lockedWallet = { ...mockWallet, status: WalletStatus.LOCKED };
      walletRepo.findOne.mockResolvedValue({ ...mockWallet });
      walletRepo.save.mockResolvedValue(lockedWallet);

      const result = await service.lock('wallet-123', 'Fraud detected', 'admin-1');

      expect(result.status).toBe(WalletStatus.LOCKED);
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.wallet.locked',
        expect.objectContaining({
          walletId: 'wallet-123',
          reason: 'Fraud detected',
        }),
        'player-123'
      );
    });

    it('should throw BadRequestException if wallet already locked', async () => {
      walletRepo.findOne.mockResolvedValue({ ...mockWallet, status: WalletStatus.LOCKED });

      await expect(
        service.lock('wallet-123', 'Fraud', 'admin-1')
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('unlock', () => {
    it('should unlock wallet and publish Kafka event', async () => {
      const lockedWallet = { ...mockWallet, status: WalletStatus.LOCKED };
      const unlockedWallet = { ...mockWallet, status: WalletStatus.ACTIVE };
      walletRepo.findOne.mockResolvedValue(lockedWallet);
      walletRepo.save.mockResolvedValue(unlockedWallet);

      const result = await service.unlock('wallet-123', 'admin-1');

      expect(result.status).toBe(WalletStatus.ACTIVE);
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.wallet.unlocked',
        expect.objectContaining({
          walletId: 'wallet-123',
        }),
        'player-123'
      );
    });

    it('should throw BadRequestException if wallet not locked', async () => {
      walletRepo.findOne.mockResolvedValue(mockWallet);

      await expect(
        service.unlock('wallet-123', 'admin-1')
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('reserve', () => {
    it('should reserve funds from available balance with pessimistic lock', async () => {
      const walletToReserve = { ...mockWallet, availableBalance: 1000, reservedBalance: 0 };
      const mockManager = {
        findOne: jest.fn().mockResolvedValue(walletToReserve),
        save: jest.fn().mockImplementation((wallet) => Promise.resolve(wallet)),
      };
      (dataSource.transaction as jest.Mock).mockImplementation(async (cb: any) => cb(mockManager));

      await service.reserve('wallet-123', 100);

      expect(mockManager.findOne).toHaveBeenCalledWith(Wallet, {
        where: { id: 'wallet-123' },
        lock: { mode: 'pessimistic_write' },
      });
      expect(mockManager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          availableBalance: 900,
          reservedBalance: 100,
        })
      );
    });

    it('should throw BadRequestException for insufficient balance', async () => {
      const walletWithLowBalance = { ...mockWallet, availableBalance: 50 };
      const mockManager = {
        findOne: jest.fn().mockResolvedValue(walletWithLowBalance),
        save: jest.fn(),
      };
      (dataSource.transaction as jest.Mock).mockImplementation(async (cb: any) => cb(mockManager));

      await expect(service.reserve('wallet-123', 100)).rejects.toThrow(BadRequestException);
      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if wallet not found', async () => {
      const mockManager = {
        findOne: jest.fn().mockResolvedValue(null),
        save: jest.fn(),
      };
      (dataSource.transaction as jest.Mock).mockImplementation(async (cb: any) => cb(mockManager));

      await expect(service.reserve('wallet-123', 100)).rejects.toThrow(NotFoundException);
    });
  });

  describe('release', () => {
    it('should release reserved funds back to available with pessimistic lock', async () => {
      const reservedWallet = { ...mockWallet, reservedBalance: 100, availableBalance: 900 };
      const mockManager = {
        findOne: jest.fn().mockResolvedValue(reservedWallet),
        save: jest.fn().mockImplementation((wallet) => Promise.resolve(wallet)),
      };
      (dataSource.transaction as jest.Mock).mockImplementation(async (cb: any) => cb(mockManager));

      await service.release('wallet-123', 100);

      expect(mockManager.findOne).toHaveBeenCalledWith(Wallet, {
        where: { id: 'wallet-123' },
        lock: { mode: 'pessimistic_write' },
      });
      expect(mockManager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          availableBalance: 1000,
          reservedBalance: 0,
        })
      );
    });

    it('should throw BadRequestException for insufficient reserved balance', async () => {
      const walletWithLowReserved = { ...mockWallet, reservedBalance: 50 };
      const mockManager = {
        findOne: jest.fn().mockResolvedValue(walletWithLowReserved),
        save: jest.fn(),
      };
      (dataSource.transaction as jest.Mock).mockImplementation(async (cb: any) => cb(mockManager));

      await expect(service.release('wallet-123', 100)).rejects.toThrow(BadRequestException);
      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if wallet not found', async () => {
      const mockManager = {
        findOne: jest.fn().mockResolvedValue(null),
        save: jest.fn(),
      };
      (dataSource.transaction as jest.Mock).mockImplementation(async (cb: any) => cb(mockManager));

      await expect(service.release('wallet-123', 100)).rejects.toThrow(NotFoundException);
    });
  });
});
