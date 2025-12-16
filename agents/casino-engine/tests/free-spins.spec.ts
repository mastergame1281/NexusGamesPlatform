import { AllocationService } from '../services/free-rounds/src/allocation/allocation.service';
import { Repository } from 'typeorm';
import { Allocation } from '../services/free-rounds/src/allocation/allocation.entity';

describe('Casino Engine - Free Spins Tests', () => {
  let allocationService: AllocationService;
  let mockRepository: jest.Mocked<Repository<Allocation>>;

  beforeEach(() => {
    mockRepository = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
    } as any;

    allocationService = new AllocationService(mockRepository);
  });

  describe('Test 11: Free Spins Allocation', () => {
    it('should allocate free spins to player', async () => {
      const allocationDto = {
        campaignId: 'campaign-123',
        playerId: 'player-456',
        roundsCount: 10,
        wagering: 35,
        expiryDays: 7,
      };

      const mockAllocation: Partial<Allocation> = {
        id: 'allocation-123',
        campaignId: allocationDto.campaignId,
        playerId: allocationDto.playerId,
        roundsTotal: allocationDto.roundsCount,
        roundsRemaining: allocationDto.roundsCount,
        roundsUsed: 0,
        wageringRequired: allocationDto.wagering,
        wageringCompleted: 0,
        status: 'active',
      };

      mockRepository.create.mockReturnValue(mockAllocation as Allocation);
      mockRepository.save.mockResolvedValue(mockAllocation as Allocation);

      const result = await allocationService.allocateFreeRounds(allocationDto);

      expect(result.roundsTotal).toBe(10);
      expect(result.roundsRemaining).toBe(10);
      expect(result.roundsUsed).toBe(0);
      expect(result.wageringRequired).toBe(35);
      expect(result.status).toBe('active');
      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          roundsTotal: 10,
          roundsRemaining: 10,
          wageringRequired: 35,
          status: 'active',
        })
      );
    });

    it('should set correct expiry date', async () => {
      const allocationDto = {
        campaignId: 'campaign-123',
        playerId: 'player-456',
        roundsCount: 5,
        wagering: 0,
        expiryDays: 3,
      };

      const beforeAllocation = new Date();

      mockRepository.create.mockImplementation((data: any) => {
        const expiryDate = new Date(data.expiresAt);
        const expectedExpiry = new Date(beforeAllocation);
        expectedExpiry.setDate(expectedExpiry.getDate() + 3);

        expect(expiryDate.getDate()).toBe(expectedExpiry.getDate());
        return data;
      });
      mockRepository.save.mockImplementation((alloc) => Promise.resolve(alloc as Allocation));

      await allocationService.allocateFreeRounds(allocationDto);

      expect(mockRepository.create).toHaveBeenCalled();
    });

    it('should handle zero wagering requirement', async () => {
      const allocationDto = {
        campaignId: 'campaign-123',
        playerId: 'player-456',
        roundsCount: 10,
        expiryDays: 7,
      };

      mockRepository.create.mockReturnValue({ wageringRequired: 0 } as Allocation);
      mockRepository.save.mockImplementation((alloc) => Promise.resolve(alloc as Allocation));

      const result = await allocationService.allocateFreeRounds(allocationDto);

      expect(result.wageringRequired).toBe(0);
    });
  });

  describe('Test 12: Free Spins Usage and Tracking', () => {
    it('should use a free spin and update counters', async () => {
      const allocationId = 'allocation-123';
      const useDto = {
        betAmount: 1.0,
        winAmount: 5.0,
      };

      const mockAllocation: Partial<Allocation> = {
        id: allocationId,
        playerId: 'player-456',
        roundsTotal: 10,
        roundsUsed: 5,
        roundsRemaining: 5,
        wageringRequired: 35,
        wageringCompleted: 15,
        totalWin: 20,
        status: 'active',
      };

      mockRepository.findOne.mockResolvedValue(mockAllocation as Allocation);
      mockRepository.save.mockImplementation((allocation: Allocation) => {
        expect(allocation.roundsUsed).toBe(6);
        expect(allocation.roundsRemaining).toBe(4);
        expect(allocation.totalWin).toBe(25);
        expect(allocation.wageringCompleted).toBe(16);
        return Promise.resolve(allocation);
      });

      const result = await allocationService.useRound(allocationId, useDto);

      expect(result.roundsUsed).toBe(6);
      expect(result.roundsRemaining).toBe(4);
    });

    it('should complete allocation when all rounds are used', async () => {
      const allocationId = 'allocation-123';
      const useDto = {
        betAmount: 1.0,
        winAmount: 2.0,
      };

      const mockAllocation: Partial<Allocation> = {
        id: allocationId,
        playerId: 'player-456',
        roundsTotal: 10,
        roundsUsed: 9,
        roundsRemaining: 1,
        wageringRequired: 0,
        wageringCompleted: 0,
        totalWin: 10,
        status: 'active',
      };

      mockRepository.findOne.mockResolvedValue(mockAllocation as Allocation);
      mockRepository.save.mockImplementation((allocation: Allocation) => {
        expect(allocation.roundsRemaining).toBe(0);
        expect(allocation.status).toBe('completed');
        expect(allocation.completedAt).toBeInstanceOf(Date);
        return Promise.resolve(allocation);
      });

      const result = await allocationService.useRound(allocationId, useDto);

      expect(result.status).toBe('completed');
      expect(result.roundsRemaining).toBe(0);
    });

    it('should complete allocation when wagering requirement is met', async () => {
      const allocationId = 'allocation-123';
      const useDto = {
        betAmount: 20.0,
        winAmount: 5.0,
      };

      const mockAllocation: Partial<Allocation> = {
        id: allocationId,
        playerId: 'player-456',
        roundsTotal: 10,
        roundsUsed: 5,
        roundsRemaining: 5,
        wageringRequired: 35,
        wageringCompleted: 15,
        totalWin: 10,
        status: 'active',
      };

      mockRepository.findOne.mockResolvedValue(mockAllocation as Allocation);
      mockRepository.save.mockImplementation((allocation: Allocation) => {
        expect(allocation.wageringCompleted).toBe(35);
        expect(allocation.status).toBe('completed');
        return Promise.resolve(allocation);
      });

      const result = await allocationService.useRound(allocationId, useDto);

      expect(result.status).toBe('completed');
    });

    it('should track total winnings across multiple rounds', async () => {
      const allocationId = 'allocation-123';

      const mockAllocation: Partial<Allocation> = {
        id: allocationId,
        playerId: 'player-456',
        roundsTotal: 10,
        roundsUsed: 0,
        roundsRemaining: 10,
        wageringRequired: 0,
        wageringCompleted: 0,
        totalWin: 0,
        status: 'active',
      };

      mockRepository.findOne.mockResolvedValue(mockAllocation as Allocation);

      let currentWin = 0;
      mockRepository.save.mockImplementation((allocation: Allocation) => {
        currentWin = allocation.totalWin;
        return Promise.resolve(allocation);
      });

      await allocationService.useRound(allocationId, {
        betAmount: 1,
        winAmount: 5,
      });
      expect(currentWin).toBe(5);

      mockAllocation.roundsUsed = 1;
      mockAllocation.roundsRemaining = 9;
      mockAllocation.totalWin = 5;

      await allocationService.useRound(allocationId, {
        betAmount: 1,
        winAmount: 10,
      });
      expect(currentWin).toBe(15);
    });

    it('should retrieve active allocations for player', async () => {
      const playerId = 'player-456';

      const mockAllocations: Partial<Allocation>[] = [
        {
          id: 'alloc-1',
          playerId,
          campaignId: 'campaign-1',
          roundsTotal: 10,
          roundsRemaining: 5,
          status: 'active',
        },
        {
          id: 'alloc-2',
          playerId,
          campaignId: 'campaign-2',
          roundsTotal: 20,
          roundsRemaining: 20,
          status: 'active',
        },
      ];

      mockRepository.find.mockResolvedValue(mockAllocations as Allocation[]);

      const result = await allocationService.getPlayerAllocations(playerId);

      expect(result).toHaveLength(2);
      expect(result[0].status).toBe('active');
      expect(result[1].status).toBe('active');
      expect(mockRepository.find).toHaveBeenCalledWith({
        where: { playerId, status: 'active' },
      });
    });

    it('should throw error when allocation not found', async () => {
      const allocationId = 'non-existent';
      mockRepository.findOne.mockResolvedValue(null);

      await expect(
        allocationService.useRound(allocationId, { betAmount: 1, winAmount: 0 })
      ).rejects.toThrow(`Allocation ${allocationId} not found`);
    });
  });

  describe('Test 13: Free Spins Expiration', () => {
    it('should handle allocation expiration', async () => {
      const expiredDate = new Date();
      expiredDate.setDate(expiredDate.getDate() - 1);

      mockRepository.update.mockResolvedValue({ affected: 1 } as any);

      await allocationService.expireAllocations();

      expect(mockRepository.update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'active',
        }),
        { status: 'expired' }
      );
    });
  });
});
