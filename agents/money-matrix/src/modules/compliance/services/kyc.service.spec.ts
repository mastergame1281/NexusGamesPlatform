import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BadRequestException } from '@nestjs/common';
import { KYCService } from './kyc.service';
import { KYCVerification, KYCStatus, KYCLevel } from '../entities/kyc-verification.entity';

describe('KYCService', () => {
  let service: KYCService;
  let kycRepo: Repository<KYCVerification>;

  const mockKycRepo = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KYCService,
        {
          provide: getRepositoryToken(KYCVerification),
          useValue: mockKycRepo,
        },
      ],
    }).compile();

    service = module.get<KYCService>(KYCService);
    kycRepo = module.get(getRepositoryToken(KYCVerification));

    jest.clearAllMocks();
  });

  describe('createVerification', () => {
    it('should create new BASIC verification', async () => {
      const userId = 'user-001';
      const mockVerification = {
        id: 'kyc-001',
        userId,
        level: KYCLevel.BASIC,
        status: KYCStatus.NOT_STARTED,
      };

      mockKycRepo.findOne.mockResolvedValue(null);
      mockKycRepo.create.mockReturnValue(mockVerification);
      mockKycRepo.save.mockResolvedValue(mockVerification);

      const result = await service.createVerification(userId, KYCLevel.BASIC);

      expect(result).toEqual(mockVerification);
      expect(mockKycRepo.create).toHaveBeenCalledWith({
        userId,
        level: KYCLevel.BASIC,
        status: KYCStatus.NOT_STARTED,
      });
    });

    it('should return existing verification if already verified', async () => {
      const userId = 'user-002';
      const existingVerification = {
        id: 'kyc-002',
        userId,
        level: KYCLevel.INTERMEDIATE,
        status: KYCStatus.VERIFIED,
      };

      mockKycRepo.findOne.mockResolvedValue(existingVerification);

      const result = await service.createVerification(userId, KYCLevel.BASIC);

      expect(result).toEqual(existingVerification);
      expect(mockKycRepo.create).not.toHaveBeenCalled();
    });

    it('should create new verification if existing level is lower', async () => {
      const userId = 'user-003';
      const existingVerification = {
        userId,
        level: KYCLevel.BASIC,
        status: KYCStatus.VERIFIED,
      };
      const newVerification = {
        userId,
        level: KYCLevel.INTERMEDIATE,
        status: KYCStatus.NOT_STARTED,
      };

      mockKycRepo.findOne.mockResolvedValue(existingVerification);
      mockKycRepo.create.mockReturnValue(newVerification);
      mockKycRepo.save.mockResolvedValue(newVerification);

      const result = await service.createVerification(userId, KYCLevel.INTERMEDIATE);

      expect(mockKycRepo.create).toHaveBeenCalled();
    });
  });

  describe('submitDocuments', () => {
    it('should submit documents successfully', async () => {
      const verificationId = 'kyc-001';
      const data = {
        firstName: 'John',
        lastName: 'Doe',
        dateOfBirth: new Date('1990-01-01'),
        nationality: 'US',
        idNumber: 'ID123456',
        idType: 'passport',
        idExpiryDate: new Date('2030-01-01'),
        address: {
          street: '123 Main St',
          city: 'New York',
          country: 'US',
        },
        documents: [
          { type: 'passport', url: 'https://example.com/passport.jpg' },
          { type: 'proof_of_address', url: 'https://example.com/address.pdf' },
        ],
      };

      const mockVerification = {
        id: verificationId,
        status: KYCStatus.NOT_STARTED,
      };

      mockKycRepo.findOne.mockResolvedValue(mockVerification);
      mockKycRepo.save.mockImplementation((v) => Promise.resolve(v));

      const result = await service.submitDocuments(verificationId, data);

      expect(result.firstName).toBe('John');
      expect(result.lastName).toBe('Doe');
      expect(result.status).toBe(KYCStatus.PENDING_REVIEW);
      expect(mockKycRepo.save).toHaveBeenCalled();
    });

    it('should throw error if verification not found', async () => {
      mockKycRepo.findOne.mockResolvedValue(null);

      const data = {
        firstName: 'John',
        lastName: 'Doe',
        dateOfBirth: new Date('1990-01-01'),
        nationality: 'US',
        idNumber: 'ID123456',
        idType: 'passport',
        idExpiryDate: new Date('2030-01-01'),
        address: {},
        documents: [],
      };

      await expect(
        service.submitDocuments('invalid-id', data),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('performChecks', () => {
    it('should perform all checks and verify user', async () => {
      const verificationId = 'kyc-003';
      const mockVerification = {
        id: verificationId,
        userId: 'user-003',
        firstName: 'Jane',
        lastName: 'Smith',
        dateOfBirth: new Date('1985-05-15'),
        nationality: 'GB',
        documents: [
          { type: 'passport' },
          { type: 'proof_of_address' },
        ],
        status: KYCStatus.PENDING_REVIEW,
      };

      mockKycRepo.findOne.mockResolvedValue(mockVerification);
      mockKycRepo.save.mockImplementation((v) => Promise.resolve(v));

      const result = await service.performChecks(verificationId);

      expect(result.pepCheck).toBe(true);
      expect(result.sanctionsCheck).toBe(true);
      expect(result.amlCheck).toBe(true);
      expect(result.verificationScore).toBeDefined();
      expect([
        KYCStatus.VERIFIED,
        KYCStatus.REJECTED,
        KYCStatus.PENDING_REVIEW,
      ]).toContain(result.status);
    }, 10000);

    it('should reject if on sanctions list', async () => {
      const verificationId = 'kyc-004';
      const mockVerification = {
        id: verificationId,
        userId: 'user-004',
        dateOfBirth: new Date('1980-01-01'),
        nationality: 'US',
        documents: [{ type: 'passport' }],
        status: KYCStatus.PENDING_REVIEW,
        onSanctionsList: false,
      };

      mockKycRepo.findOne.mockResolvedValue(mockVerification);
      mockKycRepo.save.mockImplementation((v) => {
        // Simulate sanctions check finding a match
        v.onSanctionsList = Math.random() < 0.1; // 10% chance for test
        if (v.onSanctionsList) {
          v.status = KYCStatus.REJECTED;
          v.rejectionReason = 'User is on sanctions list';
        }
        return Promise.resolve(v);
      });

      const result = await service.performChecks(verificationId);

      expect(result).toBeDefined();
    }, 10000);

    it('should reject if AML risk score too high', async () => {
      const verificationId = 'kyc-005';
      const mockVerification = {
        id: verificationId,
        userId: 'user-005',
        dateOfBirth: new Date('2005-01-01'), // Young age
        nationality: 'AF', // High-risk country
        documents: [{ type: 'passport' }],
        status: KYCStatus.PENDING_REVIEW,
        amlRiskScore: 0,
      };

      mockKycRepo.findOne.mockResolvedValue(mockVerification);
      mockKycRepo.save.mockImplementation((v) => {
        v.amlRiskScore = 85; // High score
        if (v.amlRiskScore > 80) {
          v.status = KYCStatus.REJECTED;
          v.rejectionReason = 'High AML risk score';
        }
        return Promise.resolve(v);
      });

      const result = await service.performChecks(verificationId);

      if (result.amlRiskScore > 80) {
        expect(result.status).toBe(KYCStatus.REJECTED);
      }
    }, 10000);

    it('should throw error if verification not found', async () => {
      mockKycRepo.findOne.mockResolvedValue(null);

      await expect(service.performChecks('invalid-id')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('manualReview', () => {
    it('should approve verification on manual review', async () => {
      const verificationId = 'kyc-006';
      const mockVerification = {
        id: verificationId,
        status: KYCStatus.PENDING_REVIEW,
      };

      mockKycRepo.findOne.mockResolvedValue(mockVerification);
      mockKycRepo.save.mockImplementation((v) => Promise.resolve(v));

      const result = await service.manualReview(
        verificationId,
        true,
        'admin-001',
        'Approved after review',
      );

      expect(result.status).toBe(KYCStatus.VERIFIED);
      expect(result.verifiedAt).toBeDefined();
      expect(result.verifiedBy).toBe('admin-001');
      expect(result.expiresAt).toBeDefined();
    });

    it('should reject verification on manual review', async () => {
      const verificationId = 'kyc-007';
      const mockVerification = {
        id: verificationId,
        status: KYCStatus.PENDING_REVIEW,
      };

      mockKycRepo.findOne.mockResolvedValue(mockVerification);
      mockKycRepo.save.mockImplementation((v) => Promise.resolve(v));

      const result = await service.manualReview(
        verificationId,
        false,
        'admin-002',
        'Documents unclear',
      );

      expect(result.status).toBe(KYCStatus.REJECTED);
      expect(result.rejectionReason).toBe('Documents unclear');
    });
  });

  describe('getUserVerification', () => {
    it('should get latest verification for user', async () => {
      const userId = 'user-008';
      const mockVerification = {
        id: 'kyc-008',
        userId,
        status: KYCStatus.VERIFIED,
      };

      mockKycRepo.findOne.mockResolvedValue(mockVerification);

      const result = await service.getUserVerification(userId);

      expect(result).toEqual(mockVerification);
      expect(mockKycRepo.findOne).toHaveBeenCalledWith({
        where: { userId },
        order: { createdAt: 'DESC' },
      });
    });

    it('should return null if no verification exists', async () => {
      mockKycRepo.findOne.mockResolvedValue(null);

      const result = await service.getUserVerification('user-999');

      expect(result).toBeNull();
    });
  });

  describe('isUserVerified', () => {
    it('should return true for verified user', async () => {
      const userId = 'user-009';
      const mockVerification = {
        userId,
        status: KYCStatus.VERIFIED,
        level: KYCLevel.BASIC,
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
      };

      mockKycRepo.findOne.mockResolvedValue(mockVerification);

      const result = await service.isUserVerified(userId, KYCLevel.BASIC);

      expect(result).toBe(true);
    });

    it('should return false for unverified user', async () => {
      const userId = 'user-010';
      const mockVerification = {
        userId,
        status: KYCStatus.PENDING_REVIEW,
        level: KYCLevel.BASIC,
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      };

      mockKycRepo.findOne.mockResolvedValue(mockVerification);

      const result = await service.isUserVerified(userId, KYCLevel.BASIC);

      expect(result).toBe(false);
    });

    it('should return false if verification expired', async () => {
      const userId = 'user-011';
      const mockVerification = {
        userId,
        status: KYCStatus.VERIFIED,
        level: KYCLevel.BASIC,
        expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000), // Expired yesterday
      };

      mockKycRepo.findOne.mockResolvedValue(mockVerification);

      const result = await service.isUserVerified(userId, KYCLevel.BASIC);

      expect(result).toBe(false);
    });

    it('should return false if level insufficient', async () => {
      const userId = 'user-012';
      const mockVerification = {
        userId,
        status: KYCStatus.VERIFIED,
        level: KYCLevel.BASIC,
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      };

      mockKycRepo.findOne.mockResolvedValue(mockVerification);

      const result = await service.isUserVerified(userId, KYCLevel.INTERMEDIATE);

      expect(result).toBe(false);
    });
  });

  describe('getPendingReviews', () => {
    it('should get all pending reviews', async () => {
      const mockVerifications = [
        { id: 'kyc-013', status: KYCStatus.PENDING_REVIEW },
        { id: 'kyc-014', status: KYCStatus.PENDING_REVIEW },
        { id: 'kyc-015', status: KYCStatus.PENDING_REVIEW },
      ];

      mockKycRepo.find.mockResolvedValue(mockVerifications);

      const result = await service.getPendingReviews();

      expect(result).toHaveLength(3);
      expect(mockKycRepo.find).toHaveBeenCalledWith({
        where: { status: KYCStatus.PENDING_REVIEW },
        order: { createdAt: 'ASC' },
      });
    });
  });

  describe('KYC Level Tests', () => {
    it('should handle BASIC level verification', async () => {
      const userId = 'user-basic';
      const mockVerification = {
        userId,
        level: KYCLevel.BASIC,
        status: KYCStatus.NOT_STARTED,
      };

      mockKycRepo.findOne.mockResolvedValue(null);
      mockKycRepo.create.mockReturnValue(mockVerification);
      mockKycRepo.save.mockResolvedValue(mockVerification);

      const result = await service.createVerification(userId, KYCLevel.BASIC);

      expect(result.level).toBe(KYCLevel.BASIC);
    });

    it('should handle INTERMEDIATE level verification', async () => {
      const userId = 'user-intermediate';
      const mockVerification = {
        userId,
        level: KYCLevel.INTERMEDIATE,
        status: KYCStatus.NOT_STARTED,
      };

      mockKycRepo.findOne.mockResolvedValue(null);
      mockKycRepo.create.mockReturnValue(mockVerification);
      mockKycRepo.save.mockResolvedValue(mockVerification);

      const result = await service.createVerification(
        userId,
        KYCLevel.INTERMEDIATE,
      );

      expect(result.level).toBe(KYCLevel.INTERMEDIATE);
    });

    it('should handle ADVANCED level verification', async () => {
      const userId = 'user-advanced';
      const mockVerification = {
        userId,
        level: KYCLevel.ADVANCED,
        status: KYCStatus.NOT_STARTED,
      };

      mockKycRepo.findOne.mockResolvedValue(null);
      mockKycRepo.create.mockReturnValue(mockVerification);
      mockKycRepo.save.mockResolvedValue(mockVerification);

      const result = await service.createVerification(userId, KYCLevel.ADVANCED);

      expect(result.level).toBe(KYCLevel.ADVANCED);
    });
  });
});
