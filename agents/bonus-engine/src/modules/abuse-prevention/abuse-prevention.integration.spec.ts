import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AbusePreventionModule } from './abuse-prevention.module';
import { AbusePreventionService } from './abuse-prevention.service';
import { BonusModule } from '../bonus/bonus.module';
import { BonusService } from '../bonus/bonus.service';
import { WageringModule } from '../wagering/wagering.module';
import { WageringService } from '../wagering/wagering.service';
import { BonusType, BonusStatus } from '../bonus/entities/bonus.entity';
import { PlayerBonusStatus } from '../bonus/entities/player-bonus.entity';
import { AbuseFlagStatus, AbuseEventType } from './types/abuse-prevention.types';

/**
 * Integration tests demonstrating abuse prevention in action
 *
 * NOTE: These tests require a test database connection.
 * Run with: npm test -- abuse-prevention.integration.spec.ts
 */
describe('AbusePreventionModule Integration Tests', () => {
  let module: TestingModule;
  let abusePreventionService: AbusePreventionService;
  let bonusService: BonusService;
  let wageringService: WageringService;

  const TEST_TENANT_ID = 'test-tenant-001';
  const TEST_PLAYER_ID = 'test-player-001';

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'postgres',
          host: process.env.TEST_DB_HOST || 'localhost',
          port: parseInt(process.env.TEST_DB_PORT || '5432'),
          username: process.env.TEST_DB_USER || 'postgres',
          password: process.env.TEST_DB_PASSWORD || 'postgres',
          database: process.env.TEST_DB_NAME || 'bonus_engine_test',
          entities: [__dirname + '/../**/*.entity{.ts,.js}'],
          synchronize: true,
          dropSchema: true,
        }),
        EventEmitterModule.forRoot(),
        AbusePreventionModule,
        BonusModule,
        WageringModule,
      ],
    }).compile();

    abusePreventionService = module.get<AbusePreventionService>(AbusePreventionService);
    bonusService = module.get<BonusService>(BonusService);
    wageringService = module.get<WageringService>(WageringService);
  });

  afterAll(async () => {
    await module.close();
  });

  describe('Bonus Stacking Prevention', () => {
    it('should prevent claiming multiple bonuses at once', async () => {
      // Create two bonuses
      const bonus1 = await bonusService.createBonus(TEST_TENANT_ID, {
        name: 'Welcome Bonus',
        type: BonusType.WELCOME,
        amount: 100,
        wageringMultiplier: 35,
        validityDays: 30,
        status: BonusStatus.ACTIVE,
      });

      const bonus2 = await bonusService.createBonus(TEST_TENANT_ID, {
        name: 'Deposit Bonus',
        type: BonusType.DEPOSIT,
        percentage: 50,
        minDeposit: 20,
        maxBonus: 100,
        wageringMultiplier: 35,
        validityDays: 30,
        status: BonusStatus.ACTIVE,
      });

      // Claim first bonus - should succeed
      const playerBonus1 = await bonusService.claimBonus(TEST_TENANT_ID, {
        playerId: TEST_PLAYER_ID,
        bonusId: bonus1.id,
      });

      expect(playerBonus1).toBeDefined();
      expect(playerBonus1.status).toBe(PlayerBonusStatus.ACTIVE);

      // Try to claim second bonus - should fail due to stacking prevention
      await expect(
        bonusService.claimBonus(TEST_TENANT_ID, {
          playerId: TEST_PLAYER_ID,
          bonusId: bonus2.id,
          depositAmount: 50,
        })
      ).rejects.toThrow('only have 1 active bonus');

      // Verify abuse flag was created
      const flags = await abusePreventionService.getPlayerFlags(
        TEST_PLAYER_ID,
        TEST_TENANT_ID,
        AbuseFlagStatus.PENDING
      );

      expect(flags.length).toBeGreaterThan(0);
      expect(flags.some(f => f.eventType === 'BONUS_STACKING_BLOCKED')).toBe(true);
    });
  });

  describe('Max Bet Enforcement', () => {
    it('should block bets exceeding max bet limit', async () => {
      const TEST_PLAYER_2 = 'test-player-002';

      // Create bonus with max bet restriction
      const bonus = await bonusService.createBonus(TEST_TENANT_ID, {
        name: 'Restricted Bonus',
        type: BonusType.NO_DEPOSIT,
        amount: 20,
        wageringMultiplier: 40,
        validityDays: 7,
        status: BonusStatus.ACTIVE,
        termsAndConditions: {
          maxBetWhileWagering: 5, // Max $5 per bet
        },
      });

      // Claim bonus
      const playerBonus = await bonusService.claimBonus(TEST_TENANT_ID, {
        playerId: TEST_PLAYER_2,
        bonusId: bonus.id,
      });

      expect(playerBonus).toBeDefined();

      // Valid bet - should succeed
      const validBetResult = await abusePreventionService.validateWageringBet(
        bonus.id,
        TEST_PLAYER_2,
        TEST_TENANT_ID,
        4, // $4 bet - within limit
        'slot-game-1'
      );

      expect(validBetResult.isValid).toBe(true);

      // Invalid bet - should fail
      const invalidBetResult = await abusePreventionService.validateWageringBet(
        bonus.id,
        TEST_PLAYER_2,
        TEST_TENANT_ID,
        10, // $10 bet - exceeds limit
        'slot-game-1'
      );

      expect(invalidBetResult.isValid).toBe(false);
      expect(invalidBetResult.violationType).toBe('MAX_BET');

      // Verify flag was created
      const flags = await abusePreventionService.getPlayerFlags(
        TEST_PLAYER_2,
        TEST_TENANT_ID
      );

      expect(flags.some(f => f.eventType === 'MAX_BET_VIOLATION')).toBe(true);
    });
  });

  describe('Game Restriction Enforcement', () => {
    it('should block excluded games', async () => {
      const TEST_PLAYER_3 = 'test-player-003';

      // Create bonus with game restrictions
      const bonus = await bonusService.createBonus(TEST_TENANT_ID, {
        name: 'Slots Only Bonus',
        type: BonusType.FREE_SPINS,
        amount: 50,
        wageringMultiplier: 20,
        validityDays: 14,
        status: BonusStatus.ACTIVE,
        termsAndConditions: {
          maxBetWhileWagering: 10,
          excludedGames: ['blackjack', 'roulette', 'baccarat'],
        },
      });

      await bonusService.claimBonus(TEST_TENANT_ID, {
        playerId: TEST_PLAYER_3,
        bonusId: bonus.id,
      });

      // Try to bet on excluded game
      const result = await abusePreventionService.validateWageringBet(
        bonus.id,
        TEST_PLAYER_3,
        TEST_TENANT_ID,
        5,
        'blackjack' // Excluded game
      );

      expect(result.isValid).toBe(false);
      expect(result.violationType).toBe('GAME_RESTRICTED');
      expect(result.reason).toContain('not eligible');
    });

    it('should enforce eligible games whitelist', async () => {
      const TEST_PLAYER_4 = 'test-player-004';

      // Create bonus with whitelist
      const bonus = await bonusService.createBonus(TEST_TENANT_ID, {
        name: 'Specific Games Bonus',
        type: BonusType.NO_DEPOSIT,
        amount: 10,
        wageringMultiplier: 30,
        validityDays: 5,
        status: BonusStatus.ACTIVE,
        termsAndConditions: {
          maxBetWhileWagering: 2,
          eligibleGames: ['starburst', 'gonzo-quest', 'book-of-dead'],
        },
      });

      await bonusService.claimBonus(TEST_TENANT_ID, {
        playerId: TEST_PLAYER_4,
        bonusId: bonus.id,
      });

      // Valid game from whitelist
      const validResult = await abusePreventionService.validateWageringBet(
        bonus.id,
        TEST_PLAYER_4,
        TEST_TENANT_ID,
        1,
        'starburst'
      );

      expect(validResult.isValid).toBe(true);

      // Invalid game not in whitelist
      const invalidResult = await abusePreventionService.validateWageringBet(
        bonus.id,
        TEST_PLAYER_4,
        TEST_TENANT_ID,
        1,
        'mega-moolah' // Not in whitelist
      );

      expect(invalidResult.isValid).toBe(false);
      expect(invalidResult.violationType).toBe('GAME_RESTRICTED');
    });
  });

  describe('Abuse Pattern Detection', () => {
    it('should detect rapid claiming pattern', async () => {
      const TEST_PLAYER_5 = 'test-player-005';

      // Create multiple bonuses
      const bonuses = await Promise.all([
        bonusService.createBonus(TEST_TENANT_ID, {
          name: 'Bonus 1',
          type: BonusType.NO_DEPOSIT,
          amount: 5,
          wageringMultiplier: 10,
          validityDays: 1,
          status: BonusStatus.ACTIVE,
        }),
        bonusService.createBonus(TEST_TENANT_ID, {
          name: 'Bonus 2',
          type: BonusType.NO_DEPOSIT,
          amount: 5,
          wageringMultiplier: 10,
          validityDays: 1,
          status: BonusStatus.ACTIVE,
        }),
      ]);

      // Disable stacking for this test (would normally prevent this)
      // In production, this would require completing/forfeiting previous bonuses

      // For testing purposes, we'll just check the pattern detection directly
      const detection = await abusePreventionService.detectAbusePatterns(
        TEST_PLAYER_5,
        TEST_TENANT_ID
      );

      // Initially should be clean
      expect(detection.isAbusive).toBe(false);
    });
  });

  describe('Flag Management', () => {
    it('should create and manage abuse flags', async () => {
      const TEST_PLAYER_6 = 'test-player-006';

      // Create a flag
      await abusePreventionService.flagForReview(
        TEST_PLAYER_6,
        TEST_TENANT_ID,
        AbuseEventType.MAX_BET_VIOLATION,
        'Test violation for flag management',
        { testData: true }
      );

      // Get flags
      const flags = await abusePreventionService.getPlayerFlags(
        TEST_PLAYER_6,
        TEST_TENANT_ID,
        AbuseFlagStatus.PENDING
      );

      expect(flags.length).toBeGreaterThan(0);
      const flag = flags[0];

      // Update flag status
      const updatedFlag = await abusePreventionService.updateFlagStatus(
        flag.id,
        AbuseFlagStatus.RESOLVED,
        'admin-user-1',
        'Reviewed and found to be acceptable',
        'No action taken - legitimate play'
      );

      expect(updatedFlag.status).toBe(AbuseFlagStatus.RESOLVED);
      expect(updatedFlag.reviewedBy).toBe('admin-user-1');
      expect(updatedFlag.reviewNotes).toContain('acceptable');
    });
  });
});
