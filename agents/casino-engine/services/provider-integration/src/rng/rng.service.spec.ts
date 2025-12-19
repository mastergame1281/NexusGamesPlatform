import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RngService } from './rng.service';
import { RngAuditLog } from './entities/rng-audit.entity';

describe('RngService - GLI-19 §3 Compliance Tests', () => {
  let service: RngService;
  let auditRepository: Repository<RngAuditLog>;

  const mockAuditRepository = {
    create: jest.fn((entity) => entity),
    save: jest.fn((entity) => Promise.resolve({
      id: 'test-uuid',
      createdAt: new Date(),
      ...entity,
    })),
    createQueryBuilder: jest.fn(() => ({
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    })),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RngService,
        {
          provide: getRepositoryToken(RngAuditLog),
          useValue: mockAuditRepository,
        },
      ],
    }).compile();

    service = module.get<RngService>(RngService);
    auditRepository = module.get<Repository<RngAuditLog>>(
      getRepositoryToken(RngAuditLog),
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('generateRandomNumber', () => {
    it('should generate number within specified range', async () => {
      const min = 1;
      const max = 100;
      const result = await service.generateRandomNumber(min, max);

      expect(result.value).toBeGreaterThanOrEqual(min);
      expect(result.value).toBeLessThanOrEqual(max);
      expect(Number.isInteger(result.value)).toBe(true);
      expect(result.auditId).toBeDefined();
      expect(result.resultHash).toBeDefined();
    });

    it('should create audit log entry', async () => {
      await service.generateRandomNumber(1, 100);

      expect(mockAuditRepository.create).toHaveBeenCalled();
      expect(mockAuditRepository.save).toHaveBeenCalled();
    });

    it('should handle minimum range (0-0)', async () => {
      const result = await service.generateRandomNumber(0, 0);
      expect(result.value).toBe(0);
    });

    it('should throw error for invalid range', async () => {
      await expect(
        service.generateRandomNumber(100, 1),
      ).rejects.toThrow('Minimum value cannot be greater than maximum value');
    });

    it('should throw error for non-integer values', async () => {
      await expect(
        service.generateRandomNumber(1.5, 10),
      ).rejects.toThrow('Min and max must be integers');
    });

    it('should generate different values on multiple calls', async () => {
      const results = await Promise.all([
        service.generateRandomNumber(1, 1000000),
        service.generateRandomNumber(1, 1000000),
        service.generateRandomNumber(1, 1000000),
        service.generateRandomNumber(1, 1000000),
        service.generateRandomNumber(1, 1000000),
      ]);

      const values = results.map(r => r.value);
      const uniqueValues = new Set(values);

      // Statistically, we should get mostly unique values
      expect(uniqueValues.size).toBeGreaterThan(3);
    });
  });

  describe('generateRandomFloat', () => {
    it('should generate float between 0 and 1', async () => {
      const result = await service.generateRandomFloat();

      expect(result.value).toBeGreaterThanOrEqual(0);
      expect(result.value).toBeLessThan(1);
      expect(result.auditId).toBeDefined();
      expect(result.resultHash).toBeDefined();
    });

    it('should generate different values on multiple calls', async () => {
      const results = await Promise.all([
        service.generateRandomFloat(),
        service.generateRandomFloat(),
        service.generateRandomFloat(),
        service.generateRandomFloat(),
        service.generateRandomFloat(),
      ]);

      const values = results.map(r => r.value);
      const uniqueValues = new Set(values);

      expect(uniqueValues.size).toBe(5); // Should be unique
    });

    it('should create audit log entry', async () => {
      await service.generateRandomFloat();

      expect(mockAuditRepository.create).toHaveBeenCalled();
      expect(mockAuditRepository.save).toHaveBeenCalled();
    });
  });

  describe('generateRandomBytes', () => {
    it('should generate specified number of bytes', async () => {
      const length = 32;
      const result = await service.generateRandomBytes(length);

      // Hex string is 2 characters per byte
      expect(result.value.length).toBe(length * 2);
      expect(result.auditId).toBeDefined();
      expect(result.resultHash).toBeDefined();
    });

    it('should generate different values on multiple calls', async () => {
      const results = await Promise.all([
        service.generateRandomBytes(16),
        service.generateRandomBytes(16),
        service.generateRandomBytes(16),
      ]);

      const values = results.map(r => r.value);
      const uniqueValues = new Set(values);

      expect(uniqueValues.size).toBe(3); // Should be unique
    });

    it('should throw error for invalid length', async () => {
      await expect(
        service.generateRandomBytes(0),
      ).rejects.toThrow('Length must be between 1 and 65536 bytes');

      await expect(
        service.generateRandomBytes(100000),
      ).rejects.toThrow('Length must be between 1 and 65536 bytes');
    });

    it('should create audit log entry', async () => {
      await service.generateRandomBytes(32);

      expect(mockAuditRepository.create).toHaveBeenCalled();
      expect(mockAuditRepository.save).toHaveBeenCalled();
    });
  });

  describe('generateSeed', () => {
    it('should generate 256-bit seed', async () => {
      const result = await service.generateSeed();

      // 256 bits = 32 bytes = 64 hex characters
      expect(result.seed.length).toBe(64);
      expect(result.version).toBeDefined();
      expect(result.auditId).toBeDefined();
    });

    it('should generate unique seeds', async () => {
      const results = await Promise.all([
        service.generateSeed(),
        service.generateSeed(),
        service.generateSeed(),
      ]);

      const seeds = results.map(r => r.seed);
      const uniqueSeeds = new Set(seeds);

      expect(uniqueSeeds.size).toBe(3);
    });

    it('should create audit log entry', async () => {
      await service.generateSeed();

      expect(mockAuditRepository.create).toHaveBeenCalled();
      expect(mockAuditRepository.save).toHaveBeenCalled();
    });
  });

  describe('shuffleArray', () => {
    it('should shuffle array', async () => {
      const original = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const result = await service.shuffleArray(original);

      expect(result.value).toHaveLength(original.length);
      expect(result.value.sort()).toEqual(original.sort());
      expect(result.auditId).toBeDefined();
      expect(result.resultHash).toBeDefined();
    });

    it('should produce different shuffles', async () => {
      const original = Array.from({ length: 20 }, (_, i) => i);

      const results = await Promise.all([
        service.shuffleArray(original),
        service.shuffleArray(original),
        service.shuffleArray(original),
      ]);

      const shuffles = results.map(r => JSON.stringify(r.value));
      const uniqueShuffles = new Set(shuffles);

      // Statistically should get different shuffles
      expect(uniqueShuffles.size).toBeGreaterThan(1);
    });

    it('should not mutate original array', async () => {
      const original = [1, 2, 3, 4, 5];
      const copy = [...original];

      await service.shuffleArray(original);

      expect(original).toEqual(copy);
    });

    it('should handle empty array', async () => {
      const result = await service.shuffleArray([]);
      expect(result.value).toEqual([]);
    });

    it('should handle single element array', async () => {
      const result = await service.shuffleArray([42]);
      expect(result.value).toEqual([42]);
    });

    it('should throw error for non-array input', async () => {
      await expect(
        service.shuffleArray('not-an-array' as any),
      ).rejects.toThrow('Input must be an array');
    });

    it('should create audit log entry', async () => {
      await service.shuffleArray([1, 2, 3]);

      expect(mockAuditRepository.create).toHaveBeenCalled();
      expect(mockAuditRepository.save).toHaveBeenCalled();
    });
  });

  describe('getAuditLogs', () => {
    it('should retrieve audit logs with default pagination', async () => {
      await service.getAuditLogs();

      expect(mockAuditRepository.createQueryBuilder).toHaveBeenCalled();
    });

    it('should apply tenant filter when provided', async () => {
      const tenantId = 'test-tenant';
      await service.getAuditLogs(100, 0, tenantId);

      expect(mockAuditRepository.createQueryBuilder).toHaveBeenCalled();
    });
  });

  describe('Statistical Distribution Tests', () => {
    it('should produce uniform distribution for integers', async () => {
      const trials = 1000;
      const buckets = Array(10).fill(0);

      for (let i = 0; i < trials; i++) {
        const result = await service.generateRandomNumber(0, 9);
        buckets[result.value]++;
      }

      // Each bucket should have roughly trials/10 values (100 ± 40)
      // This is a basic chi-squared test approximation
      const expectedPerBucket = trials / 10;
      const tolerance = 40;

      buckets.forEach(count => {
        expect(count).toBeGreaterThan(expectedPerBucket - tolerance);
        expect(count).toBeLessThan(expectedPerBucket + tolerance);
      });
    });
  });

  describe('Audit Trail Verification', () => {
    it('should include all required audit fields', async () => {
      const sessionId = 'test-session';
      const userId = 'test-user';
      const tenantId = 'test-tenant';

      await service.generateRandomNumber(1, 100, sessionId, userId, tenantId);

      const auditCall = mockAuditRepository.create.mock.calls[0][0];

      expect(auditCall.operation).toBe('generateRandomNumber');
      expect(auditCall.requestParams).toBeDefined();
      expect(auditCall.resultHash).toBeDefined();
      expect(auditCall.entropySource).toBe('crypto.randomBytes');
      expect(auditCall.seedVersion).toBeDefined();
      expect(auditCall.executionTimeMs).toBeGreaterThanOrEqual(0);
      expect(auditCall.sessionId).toBe(sessionId);
      expect(auditCall.userId).toBe(userId);
      expect(auditCall.tenantId).toBe(tenantId);
    });
  });
});
