import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AMLMonitoringService } from './aml-monitoring.service';
import { AMLAlert, AlertSeverity, AlertStatus } from '../entities/aml-alert.entity';
import { PlayerRiskProfile, RiskLevel } from '../entities/player-risk-profile.entity';
import { SARReport } from '../entities/sar-report.entity';
import { Transaction, TransactionType } from '@modules/transactions/entities/transaction.entity';
import { TransactionForAnalysis, AML_RULES } from '../interfaces/aml-monitoring.interface';

describe('AMLMonitoringService', () => {
  let service: AMLMonitoringService;
  let amlAlertRepository: Repository<AMLAlert>;
  let playerRiskRepository: Repository<PlayerRiskProfile>;
  let sarReportRepository: Repository<SARReport>;
  let transactionRepository: Repository<Transaction>;

  const mockAMLAlertRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
  };

  const mockPlayerRiskRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockSARReportRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockTransactionRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    findByIds: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AMLMonitoringService,
        {
          provide: getRepositoryToken(AMLAlert),
          useValue: mockAMLAlertRepository,
        },
        {
          provide: getRepositoryToken(PlayerRiskProfile),
          useValue: mockPlayerRiskRepository,
        },
        {
          provide: getRepositoryToken(SARReport),
          useValue: mockSARReportRepository,
        },
        {
          provide: getRepositoryToken(Transaction),
          useValue: mockTransactionRepository,
        },
      ],
    }).compile();

    service = module.get<AMLMonitoringService>(AMLMonitoringService);
    amlAlertRepository = module.get<Repository<AMLAlert>>(getRepositoryToken(AMLAlert));
    playerRiskRepository = module.get<Repository<PlayerRiskProfile>>(
      getRepositoryToken(PlayerRiskProfile),
    );
    sarReportRepository = module.get<Repository<SARReport>>(getRepositoryToken(SARReport));
    transactionRepository = module.get<Repository<Transaction>>(
      getRepositoryToken(Transaction),
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('AML Rule: Large Transaction Detection (AML001)', () => {
    it('should flag transaction exceeding €10,000 threshold', async () => {
      const largeTransaction: TransactionForAnalysis = {
        transactionId: 'txn-001',
        playerId: 'player-001',
        tenantId: 'tenant-001',
        type: 'deposit',
        amount: 15000,
        currency: 'EUR',
        paymentMethod: 'credit_card',
        ipAddress: '192.168.1.1',
        timestamp: new Date(),
      };

      mockTransactionRepository.find.mockResolvedValue([]);
      mockPlayerRiskRepository.findOne.mockResolvedValue(null);
      mockPlayerRiskRepository.create.mockReturnValue({});
      mockPlayerRiskRepository.save.mockResolvedValue({});
      mockAMLAlertRepository.create.mockReturnValue({});
      mockAMLAlertRepository.save.mockResolvedValue({});

      const result = await service.analyzeTransaction(largeTransaction);

      expect(result.flags).toHaveLength(1);
      expect(result.flags[0].code).toBe(AML_RULES.LARGE_TRANSACTION.code);
      expect(result.flags[0].severity).toBe('alert');
      expect(result.riskLevel).toBe('medium');
      expect(result.action).toBe('review');
    });

    it('should flag very large transaction (>€50,000) as critical', async () => {
      const veryLargeTransaction: TransactionForAnalysis = {
        transactionId: 'txn-002',
        playerId: 'player-001',
        tenantId: 'tenant-001',
        type: 'deposit',
        amount: 75000,
        currency: 'EUR',
        paymentMethod: 'bank_transfer',
        ipAddress: '192.168.1.1',
        timestamp: new Date(),
      };

      mockTransactionRepository.find.mockResolvedValue([]);
      mockPlayerRiskRepository.findOne.mockResolvedValue(null);
      mockPlayerRiskRepository.create.mockReturnValue({});
      mockPlayerRiskRepository.save.mockResolvedValue({});
      mockAMLAlertRepository.create.mockReturnValue({});
      mockAMLAlertRepository.save.mockResolvedValue({});

      const result = await service.analyzeTransaction(veryLargeTransaction);

      expect(result.flags[0].severity).toBe('critical');
      expect(result.riskLevel).toBe('medium');
      expect(result.action).toBe('review');
    });

    it('should not flag transaction below threshold', async () => {
      const normalTransaction: TransactionForAnalysis = {
        transactionId: 'txn-003',
        playerId: 'player-001',
        tenantId: 'tenant-001',
        type: 'deposit',
        amount: 5000,
        currency: 'EUR',
        paymentMethod: 'credit_card',
        ipAddress: '192.168.1.1',
        timestamp: new Date(),
      };

      mockTransactionRepository.find.mockResolvedValue([]);
      mockPlayerRiskRepository.findOne.mockResolvedValue(null);
      mockPlayerRiskRepository.create.mockReturnValue({});
      mockPlayerRiskRepository.save.mockResolvedValue({});

      const result = await service.analyzeTransaction(normalTransaction);

      const largeTransactionFlag = result.flags.find(
        (f) => f.code === AML_RULES.LARGE_TRANSACTION.code,
      );
      expect(largeTransactionFlag).toBeUndefined();
    });
  });

  describe('AML Rule: Velocity Breach Detection (AML002)', () => {
    it('should detect hourly velocity breach', async () => {
      const transaction: TransactionForAnalysis = {
        transactionId: 'txn-004',
        playerId: 'player-002',
        tenantId: 'tenant-001',
        type: 'deposit',
        amount: 1000,
        currency: 'EUR',
        paymentMethod: 'credit_card',
        ipAddress: '192.168.1.1',
        timestamp: new Date(),
      };

      // Mock 6 recent deposits in the last hour
      const recentDeposits = Array.from({ length: 6 }, (_, i) => ({
        id: `txn-${i}`,
        userId: 'player-002',
        tenantId: 'tenant-001',
        type: TransactionType.DEPOSIT,
        amount: '1000',
        currency: 'EUR',
        createdAt: new Date(Date.now() - i * 5 * 60 * 1000), // Every 5 minutes
      }));

      mockTransactionRepository.find.mockResolvedValue(recentDeposits);
      mockPlayerRiskRepository.findOne.mockResolvedValue(null);
      mockPlayerRiskRepository.create.mockReturnValue({});
      mockPlayerRiskRepository.save.mockResolvedValue({});
      mockAMLAlertRepository.create.mockReturnValue({});
      mockAMLAlertRepository.save.mockResolvedValue({});

      const result = await service.analyzeTransaction(transaction);

      const velocityFlag = result.flags.find((f) => f.code === AML_RULES.VELOCITY_BREACH.code);
      expect(velocityFlag).toBeDefined();
      expect(velocityFlag?.description).toContain('Hourly velocity threshold breached');
    });
  });

  describe('AML Rule: Structured Deposits / Smurfing (AML003)', () => {
    it('should detect structured deposits just below threshold', async () => {
      const transaction: TransactionForAnalysis = {
        transactionId: 'txn-005',
        playerId: 'player-003',
        tenantId: 'tenant-001',
        type: 'deposit',
        amount: 9500, // Just below €10,000 threshold
        currency: 'EUR',
        paymentMethod: 'credit_card',
        ipAddress: '192.168.1.1',
        timestamp: new Date(),
      };

      // Mock 3 deposits of ~€9,000 each in the last 24 hours
      const structuredDeposits = [
        {
          id: 'txn-d1',
          userId: 'player-003',
          tenantId: 'tenant-001',
          type: TransactionType.DEPOSIT,
          amount: '9200',
          currency: 'EUR',
          createdAt: new Date(Date.now() - 8 * 60 * 60 * 1000),
        },
        {
          id: 'txn-d2',
          userId: 'player-003',
          tenantId: 'tenant-001',
          type: TransactionType.DEPOSIT,
          amount: '9100',
          currency: 'EUR',
          createdAt: new Date(Date.now() - 16 * 60 * 60 * 1000),
        },
        {
          id: 'txn-d3',
          userId: 'player-003',
          tenantId: 'tenant-001',
          type: TransactionType.DEPOSIT,
          amount: '9300',
          currency: 'EUR',
          createdAt: new Date(Date.now() - 20 * 60 * 60 * 1000),
        },
      ];

      mockTransactionRepository.find.mockResolvedValue(structuredDeposits);
      mockPlayerRiskRepository.findOne.mockResolvedValue(null);
      mockPlayerRiskRepository.create.mockReturnValue({});
      mockPlayerRiskRepository.save.mockResolvedValue({});
      mockAMLAlertRepository.create.mockReturnValue({});
      mockAMLAlertRepository.save.mockResolvedValue({});

      const result = await service.analyzeTransaction(transaction);

      const smurfingFlag = result.flags.find(
        (f) => f.code === AML_RULES.STRUCTURED_DEPOSITS.code,
      );
      expect(smurfingFlag).toBeDefined();
      expect(smurfingFlag?.severity).toBe('critical');
      expect(smurfingFlag?.description).toContain('deposits just below threshold');
    });
  });

  describe('AML Rule: Rapid Withdrawal Detection (AML004)', () => {
    it('should detect rapid withdrawal after deposit', async () => {
      const withdrawal: TransactionForAnalysis = {
        transactionId: 'txn-006',
        playerId: 'player-004',
        tenantId: 'tenant-001',
        type: 'withdrawal',
        amount: 4500,
        currency: 'EUR',
        paymentMethod: 'bank_transfer',
        ipAddress: '192.168.1.1',
        timestamp: new Date(),
      };

      // Mock recent deposit of €5000
      const recentDeposit = [
        {
          id: 'txn-d1',
          userId: 'player-004',
          tenantId: 'tenant-001',
          type: TransactionType.DEPOSIT,
          amount: '5000',
          currency: 'EUR',
          createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
        },
      ];

      mockTransactionRepository.find.mockResolvedValue(recentDeposit);
      mockPlayerRiskRepository.findOne.mockResolvedValue(null);
      mockPlayerRiskRepository.create.mockReturnValue({});
      mockPlayerRiskRepository.save.mockResolvedValue({});
      mockAMLAlertRepository.create.mockReturnValue({});
      mockAMLAlertRepository.save.mockResolvedValue({});

      const result = await service.analyzeTransaction(withdrawal);

      const rapidWithdrawalFlag = result.flags.find(
        (f) => f.code === AML_RULES.RAPID_WITHDRAWAL.code,
      );
      expect(rapidWithdrawalFlag).toBeDefined();
      expect(rapidWithdrawalFlag?.description).toContain('minimal play');
    });
  });

  describe('AML Rule: Geographic Anomaly (AML005)', () => {
    it('should detect transaction from new country', async () => {
      const transaction: TransactionForAnalysis = {
        transactionId: 'txn-007',
        playerId: 'player-005',
        tenantId: 'tenant-001',
        type: 'deposit',
        amount: 1000,
        currency: 'EUR',
        paymentMethod: 'credit_card',
        ipAddress: '192.168.1.1',
        countryCode: 'RU', // New country
        timestamp: new Date(),
      };

      // Mock existing profile with different countries
      const existingProfile = {
        playerId: 'player-005',
        tenantId: 'tenant-001',
        countriesUsed: ['DE', 'FR', 'UK'],
      };

      mockTransactionRepository.find.mockResolvedValue([]);
      mockPlayerRiskRepository.findOne.mockResolvedValue(existingProfile);
      mockPlayerRiskRepository.save.mockResolvedValue({});
      mockAMLAlertRepository.create.mockReturnValue({});
      mockAMLAlertRepository.save.mockResolvedValue({});

      const result = await service.analyzeTransaction(transaction);

      const geoFlag = result.flags.find((f) => f.code === AML_RULES.GEO_ANOMALY.code);
      expect(geoFlag).toBeDefined();
      expect(geoFlag?.description).toContain('new country');
    });
  });

  describe('AML Rule: Payment Method Mismatch (AML006)', () => {
    it('should detect withdrawal to different payment method', async () => {
      const withdrawal: TransactionForAnalysis = {
        transactionId: 'txn-008',
        playerId: 'player-006',
        tenantId: 'tenant-001',
        type: 'withdrawal',
        amount: 2000,
        currency: 'EUR',
        paymentMethod: 'crypto', // Different from deposit method
        ipAddress: '192.168.1.1',
        timestamp: new Date(),
      };

      // Mock recent deposits with different payment method
      const recentDeposits = [
        {
          id: 'txn-d1',
          userId: 'player-006',
          tenantId: 'tenant-001',
          type: TransactionType.DEPOSIT,
          amount: '2500',
          currency: 'EUR',
          paymentMethod: 'credit_card',
          createdAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
        },
      ];

      mockTransactionRepository.find.mockResolvedValue(recentDeposits);
      mockPlayerRiskRepository.findOne.mockResolvedValue(null);
      mockPlayerRiskRepository.create.mockReturnValue({});
      mockPlayerRiskRepository.save.mockResolvedValue({});
      mockAMLAlertRepository.create.mockReturnValue({});
      mockAMLAlertRepository.save.mockResolvedValue({});

      const result = await service.analyzeTransaction(withdrawal);

      const mismatchFlag = result.flags.find(
        (f) => f.code === AML_RULES.PAYMENT_METHOD_MISMATCH.code,
      );
      expect(mismatchFlag).toBeDefined();
      expect(mismatchFlag?.severity).toBe('warning');
    });
  });

  describe('Player Risk Scoring', () => {
    it('should calculate player risk score correctly', async () => {
      const playerId = 'player-007';
      const tenantId = 'tenant-001';

      mockPlayerRiskRepository.findOne.mockResolvedValue(null);
      mockPlayerRiskRepository.create.mockReturnValue({
        playerId,
        tenantId,
        overallScore: 0,
        riskLevel: RiskLevel.LOW,
      });
      mockPlayerRiskRepository.save.mockResolvedValue({
        playerId,
        tenantId,
        overallScore: 35,
        riskLevel: RiskLevel.MEDIUM,
        riskFactors: [],
        lastCalculatedAt: new Date(),
      });

      const result = await service.getPlayerRiskScore(playerId, tenantId);

      expect(result.playerId).toBe(playerId);
      expect(result.tenantId).toBe(tenantId);
      expect(result.overallScore).toBeGreaterThanOrEqual(0);
      expect(result.overallScore).toBeLessThanOrEqual(100);
    });
  });

  describe('SAR Report Generation', () => {
    it('should generate SAR report for high-risk player', async () => {
      const playerId = 'player-008';
      const tenantId = 'tenant-001';
      const reason = 'Multiple high-value structured deposits detected';

      const mockAlerts = [
        {
          id: 'alert-1',
          playerId,
          tenantId,
          transactionId: 'txn-001',
          alertCode: 'AML003',
          alertName: 'Structured Deposits',
          description: 'Smurfing detected',
          severity: AlertSeverity.CRITICAL,
          createdAt: new Date(),
        },
      ];

      const mockTransactions = [
        {
          id: 'txn-001',
          type: TransactionType.DEPOSIT,
          amount: '9500',
          currency: 'EUR',
          createdAt: new Date(),
          paymentMethod: 'credit_card',
        },
      ];

      mockAMLAlertRepository.find.mockResolvedValue(mockAlerts);
      mockTransactionRepository.findByIds.mockResolvedValue(mockTransactions);
      mockSARReportRepository.create.mockReturnValue({
        playerId,
        tenantId,
        reportNumber: 'SAR-TEST-20231214-0001',
        status: 'draft',
        generatedAt: new Date(),
      });
      mockSARReportRepository.save.mockResolvedValue({
        id: 'sar-001',
        playerId,
        tenantId,
        reportNumber: 'SAR-TEST-20231214-0001',
        status: 'draft',
        generatedAt: new Date(),
        content: {
          playerInfo: { playerId },
          suspiciousActivity: reason,
          transactions: [],
          alertsTriggered: [],
          supportingDocuments: [],
        },
      });
      mockAMLAlertRepository.update.mockResolvedValue({});

      const result = await service.generateSAR(playerId, tenantId, reason);

      expect(result.reportId).toBeDefined();
      expect(result.playerId).toBe(playerId);
      expect(result.tenantId).toBe(tenantId);
      expect(result.status).toBe('draft');
      expect(mockAMLAlertRepository.update).toHaveBeenCalled();
    });
  });

  describe('Velocity Metrics', () => {
    it('should calculate velocity metrics for all periods', async () => {
      const playerId = 'player-009';
      const tenantId = 'tenant-001';

      mockTransactionRepository.find.mockResolvedValue([
        {
          id: 'txn-1',
          userId: playerId,
          tenantId,
          type: TransactionType.DEPOSIT,
          amount: '1000',
          currency: 'EUR',
          createdAt: new Date(),
        },
      ]);

      const result = await service.getVelocityMetrics(playerId, tenantId);

      expect(result.playerId).toBe(playerId);
      expect(result.tenantId).toBe(tenantId);
      expect(result.periods.hourly).toBeDefined();
      expect(result.periods.daily).toBeDefined();
      expect(result.periods.weekly).toBeDefined();
      expect(result.periods.monthly).toBeDefined();
      expect(Array.isArray(result.anomalies)).toBe(true);
    });
  });

  describe('Tenant Isolation', () => {
    it('should enforce tenant isolation in all queries', async () => {
      const transaction: TransactionForAnalysis = {
        transactionId: 'txn-010',
        playerId: 'player-010',
        tenantId: 'tenant-002',
        type: 'deposit',
        amount: 1000,
        currency: 'EUR',
        paymentMethod: 'credit_card',
        ipAddress: '192.168.1.1',
        timestamp: new Date(),
      };

      mockTransactionRepository.find.mockResolvedValue([]);
      mockPlayerRiskRepository.findOne.mockResolvedValue(null);
      mockPlayerRiskRepository.create.mockReturnValue({});
      mockPlayerRiskRepository.save.mockResolvedValue({});

      await service.analyzeTransaction(transaction);

      // Verify all repository calls include tenantId
      const findCalls = mockTransactionRepository.find.mock.calls;
      findCalls.forEach((call) => {
        expect(call[0].where.tenantId).toBe('tenant-002');
      });
    });
  });
});
