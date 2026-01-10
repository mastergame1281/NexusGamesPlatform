import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApprovalEngineService } from './approval-engine.service';
import { ApprovalRule } from '../entities/approval-rule.entity';
import { WithdrawalApproval, ApprovalStatus } from '../entities/withdrawal-approval.entity';
import { PlayerContextBuilder } from './player-context.builder';
import { WithdrawalRuleEvaluator } from './withdrawal-rule.evaluator';
import { RiskAssessmentService } from './risk-assessment.service';
import { BonusEngineClient } from '@clients/bonus-engine.client';
import { Transaction, Currency } from '@modules/transactions/entities/transaction.entity';

describe('ApprovalEngineService', () => {
  let service: ApprovalEngineService;
  let bonusEngineClient: jest.Mocked<BonusEngineClient>;

  const mockTransaction: Partial<Transaction> = {
    id: 'txn-123',
    userId: 'user-456',
    tenantId: 'tenant-789',
    amount: '100',
    currency: Currency.USD,
  };

  beforeEach(async () => {
    const mockBonusEngineClient = {
      checkWageringRequirements: jest.fn(),
      getPlayerWageringProgress: jest.fn(),
      healthCheck: jest.fn(),
    };

    const mockPlayerContextBuilder = {
      build: jest.fn().mockResolvedValue({
        playerId: 'user-456',
        tenantId: 'tenant-789',
        kycLevel: 'BASIC',
        fraudScore: 10,
        accountAgeDays: 30,
        totalWithdrawals: 5,
        totalWithdrawalAmount: { div: jest.fn().mockReturnValue('100') },
        lastWithdrawalDate: new Date(),
      }),
    };

    const mockRuleEvaluator = {
      evaluateAll: jest.fn().mockReturnValue([]),
    };

    const mockRiskAssessmentService = {
      calculate: jest.fn().mockReturnValue({
        overallRisk: 'low',
        factors: [],
        recommendation: 'approve',
      }),
      calculatePriority: jest.fn().mockReturnValue(50),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ApprovalEngineService,
        {
          provide: getRepositoryToken(ApprovalRule),
          useValue: {
            find: jest.fn().mockResolvedValue([]),
          },
        },
        {
          provide: getRepositoryToken(WithdrawalApproval),
          useValue: {
            create: jest.fn().mockImplementation((data) => data),
            save: jest.fn().mockImplementation((data) => Promise.resolve(data)),
          },
        },
        {
          provide: PlayerContextBuilder,
          useValue: mockPlayerContextBuilder,
        },
        {
          provide: WithdrawalRuleEvaluator,
          useValue: mockRuleEvaluator,
        },
        {
          provide: RiskAssessmentService,
          useValue: mockRiskAssessmentService,
        },
        {
          provide: BonusEngineClient,
          useValue: mockBonusEngineClient,
        },
      ],
    }).compile();

    service = module.get<ApprovalEngineService>(ApprovalEngineService);
    bonusEngineClient = module.get(BonusEngineClient);
  });

  describe('evaluateWithdrawal - wagering check', () => {
    it('should reject withdrawal when player has incomplete wagering', async () => {
      bonusEngineClient.checkWageringRequirements.mockResolvedValue({
        hasIncompleteWagering: true,
        activeBonuses: [
          {
            playerBonusId: 'pb-1',
            bonusId: 'bonus-1',
            bonusName: 'Welcome Bonus',
            wageringRequired: 1000,
            wageringCompleted: 200,
            remaining: 800,
            percentage: 20,
            status: 'WAGERING',
          },
        ],
        totalRemaining: 800,
      });

      const result = await service.evaluateWithdrawal(mockTransaction as Transaction);

      expect(result.status).toBe(ApprovalStatus.REJECTED);
      expect(result.rejectionReason).toContain('Incomplete wagering');
      expect(result.wageringCheck?.hasIncompleteWagering).toBe(true);
      expect(result.wageringCheck?.totalRemaining).toBe(800);
    });

    it('should proceed with approval when wagering is complete', async () => {
      bonusEngineClient.checkWageringRequirements.mockResolvedValue({
        hasIncompleteWagering: false,
        activeBonuses: [],
        totalRemaining: 0,
      });

      const result = await service.evaluateWithdrawal(mockTransaction as Transaction);

      expect(result.status).not.toBe(ApprovalStatus.REJECTED);
      expect(result.rejectionReason).toBeUndefined();
    });

    it('should proceed with approval when no active bonuses', async () => {
      bonusEngineClient.checkWageringRequirements.mockResolvedValue({
        hasIncompleteWagering: false,
        activeBonuses: [],
        totalRemaining: 0,
      });

      const result = await service.evaluateWithdrawal(mockTransaction as Transaction);

      expect(bonusEngineClient.checkWageringRequirements).toHaveBeenCalledWith(
        mockTransaction.userId,
        mockTransaction.tenantId,
      );
      expect(result.status).not.toBe(ApprovalStatus.REJECTED);
    });

    it('should fail open when bonus-engine is unavailable', async () => {
      bonusEngineClient.checkWageringRequirements.mockRejectedValue(
        new Error('Connection refused'),
      );

      const result = await service.evaluateWithdrawal(mockTransaction as Transaction);

      // Should not reject - fail open
      expect(result.status).not.toBe(ApprovalStatus.REJECTED);
    });

    it('should include wagering details in rejection response', async () => {
      const wageringCheck = {
        hasIncompleteWagering: true,
        activeBonuses: [
          {
            playerBonusId: 'pb-1',
            bonusId: 'bonus-1',
            bonusName: 'Welcome 100',
            wageringRequired: 52500,
            wageringCompleted: 0,
            remaining: 52500,
            percentage: 0,
            status: 'WAGERING',
          },
        ],
        totalRemaining: 52500,
      };

      bonusEngineClient.checkWageringRequirements.mockResolvedValue(wageringCheck);

      const result = await service.evaluateWithdrawal(mockTransaction as Transaction);

      expect(result.wageringCheck).toEqual(wageringCheck);
      expect(result.riskAssessment.overallRisk).toBe('critical');
      expect(result.riskAssessment.factors[0].factor).toBe('wagering_incomplete');
    });
  });
});
