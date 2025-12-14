import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { KycService } from './kyc.service';
import { KycVerification, KycVerificationType, KycVerificationStatus, KycLevel } from '../entities/kyc-verification.entity';
import { KycDocument, DocumentType, DocumentStatus } from '../entities/kyc-document.entity';
import { MockKycProvider } from '../providers/mock-kyc.provider';
import { AuditService } from '../../audit/audit.service';

describe('KycService', () => {
  let service: KycService;
  let verificationRepository: Repository<KycVerification>;
  let documentRepository: Repository<KycDocument>;
  let kycProvider: MockKycProvider;
  let auditService: AuditService;

  const mockVerificationRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    update: jest.fn(),
  };

  const mockDocumentRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    update: jest.fn(),
  };

  const mockAuditService = {
    logEvent: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KycService,
        {
          provide: getRepositoryToken(KycVerification),
          useValue: mockVerificationRepository,
        },
        {
          provide: getRepositoryToken(KycDocument),
          useValue: mockDocumentRepository,
        },
        {
          provide: 'KYC_PROVIDER',
          useClass: MockKycProvider,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: any) => defaultValue),
          },
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
        },
      ],
    }).compile();

    service = module.get<KycService>(KycService);
    verificationRepository = module.get<Repository<KycVerification>>(getRepositoryToken(KycVerification));
    documentRepository = module.get<Repository<KycDocument>>(getRepositoryToken(KycDocument));
    kycProvider = module.get<MockKycProvider>('KYC_PROVIDER');
    auditService = module.get<AuditService>(AuditService);

    // Clear all mocks before each test
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('initiateVerification', () => {
    it('should initiate verification successfully', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';
      const verificationType = KycVerificationType.IDENTITY;

      mockVerificationRepository.findOne.mockResolvedValue(null);
      mockVerificationRepository.create.mockReturnValue({
        id: 'verification-123',
        playerId,
        tenantId,
        verificationType,
        status: KycVerificationStatus.PENDING,
      });
      mockVerificationRepository.save.mockResolvedValue({
        id: 'verification-123',
        playerId,
        tenantId,
        verificationType,
        status: KycVerificationStatus.PENDING,
      });

      const result = await service.initiateVerification(
        playerId,
        tenantId,
        verificationType,
      );

      expect(result).toBeDefined();
      expect(result.playerId).toBe(playerId);
      expect(result.tenantId).toBe(tenantId);
      expect(result.verificationType).toBe(verificationType);
      expect(mockVerificationRepository.save).toHaveBeenCalled();
      expect(mockAuditService.logEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'KYC_VERIFICATION_INITIATED',
          userId: playerId,
          tenantId,
        }),
      );
    });

    it('should return existing pending verification', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';
      const verificationType = KycVerificationType.IDENTITY;

      const existingVerification = {
        id: 'verification-123',
        playerId,
        tenantId,
        verificationType,
        status: KycVerificationStatus.PENDING,
      };

      mockVerificationRepository.findOne.mockResolvedValue(existingVerification);

      const result = await service.initiateVerification(
        playerId,
        tenantId,
        verificationType,
      );

      expect(result).toEqual(existingVerification);
      expect(mockVerificationRepository.save).not.toHaveBeenCalled();
    });

    it('should enforce tenant isolation', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';
      const verificationType = KycVerificationType.IDENTITY;

      mockVerificationRepository.findOne.mockResolvedValue(null);

      await service.initiateVerification(playerId, tenantId, verificationType);

      expect(mockVerificationRepository.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId,
          }),
        }),
      );
    });
  });

  describe('submitDocument', () => {
    it('should submit document successfully', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';
      const verificationId = 'verification-123';
      const documentType = DocumentType.PASSPORT;

      const verification = {
        id: verificationId,
        playerId,
        tenantId,
        status: KycVerificationStatus.PENDING,
        providerVerificationId: 'provider-123',
      };

      mockVerificationRepository.findOne.mockResolvedValue(verification);
      mockDocumentRepository.create.mockReturnValue({
        id: 'document-123',
        playerId,
        tenantId,
        verificationId,
        documentType,
      });
      mockDocumentRepository.save.mockResolvedValue({
        id: 'document-123',
        playerId,
        tenantId,
        verificationId,
        documentType,
      });
      mockVerificationRepository.save.mockResolvedValue(verification);

      const result = await service.submitDocument(
        playerId,
        tenantId,
        verificationId,
        documentType,
      );

      expect(result).toBeDefined();
      expect(result.documentType).toBe(documentType);
      expect(mockDocumentRepository.save).toHaveBeenCalled();
      expect(mockAuditService.logEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'KYC_DOCUMENT_SUBMITTED',
        }),
      );
    });

    it('should reject submission for non-existent verification', async () => {
      mockVerificationRepository.findOne.mockResolvedValue(null);

      await expect(
        service.submitDocument('player-123', 'tenant-1', 'invalid-id', DocumentType.PASSPORT),
      ).rejects.toThrow('Verification not found');
    });

    it('should reject submission for already approved verification', async () => {
      const verification = {
        id: 'verification-123',
        playerId: 'player-123',
        tenantId: 'tenant-1',
        status: KycVerificationStatus.APPROVED,
      };

      mockVerificationRepository.findOne.mockResolvedValue(verification);

      await expect(
        service.submitDocument('player-123', 'tenant-1', 'verification-123', DocumentType.PASSPORT),
      ).rejects.toThrow('Verification already approved');
    });
  });

  describe('isVerified', () => {
    it('should return true for verified player at required level', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';

      mockVerificationRepository.find.mockResolvedValue([
        {
          playerId,
          tenantId,
          status: KycVerificationStatus.APPROVED,
          level: KycLevel.LEVEL_2,
        },
      ]);

      const result = await service.isVerified(playerId, tenantId, KycLevel.LEVEL_1);

      expect(result).toBe(true);
    });

    it('should return false for unverified player', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';

      mockVerificationRepository.find.mockResolvedValue([]);

      const result = await service.isVerified(playerId, tenantId, KycLevel.LEVEL_1);

      expect(result).toBe(false);
    });

    it('should return false for player below required level', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';

      mockVerificationRepository.find.mockResolvedValue([
        {
          playerId,
          tenantId,
          status: KycVerificationStatus.APPROVED,
          level: KycLevel.LEVEL_1,
        },
      ]);

      const result = await service.isVerified(playerId, tenantId, KycLevel.LEVEL_3);

      expect(result).toBe(false);
    });

    it('should always return true for LEVEL_0', async () => {
      mockVerificationRepository.find.mockResolvedValue([]);

      const result = await service.isVerified('player-123', 'tenant-1', KycLevel.LEVEL_0);

      expect(result).toBe(true);
    });
  });

  describe('getCurrentLevel', () => {
    it('should return highest approved level', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';

      mockVerificationRepository.find.mockResolvedValue([
        {
          playerId,
          tenantId,
          status: KycVerificationStatus.APPROVED,
          level: KycLevel.LEVEL_1,
        },
        {
          playerId,
          tenantId,
          status: KycVerificationStatus.APPROVED,
          level: KycLevel.LEVEL_2,
        },
      ]);

      const result = await service.getCurrentLevel(playerId, tenantId);

      expect(result).toBe(KycLevel.LEVEL_2);
    });

    it('should return LEVEL_0 for unverified player', async () => {
      mockVerificationRepository.find.mockResolvedValue([]);

      const result = await service.getCurrentLevel('player-123', 'tenant-1');

      expect(result).toBe(KycLevel.LEVEL_0);
    });
  });

  describe('updateStatus', () => {
    it('should update verification status', async () => {
      const verificationId = 'verification-123';
      const verification = {
        id: verificationId,
        playerId: 'player-123',
        tenantId: 'tenant-1',
        status: KycVerificationStatus.SUBMITTED,
      };

      mockVerificationRepository.findOne.mockResolvedValue(verification);
      mockVerificationRepository.save.mockResolvedValue({
        ...verification,
        status: KycVerificationStatus.APPROVED,
      });
      mockDocumentRepository.update.mockResolvedValue({ affected: 1 });

      const result = await service.updateStatus(
        verificationId,
        KycVerificationStatus.APPROVED,
        { test: 'data' },
        10,
      );

      expect(result.status).toBe(KycVerificationStatus.APPROVED);
      expect(mockDocumentRepository.update).toHaveBeenCalledWith(
        { verificationId },
        expect.objectContaining({ status: DocumentStatus.VERIFIED }),
      );
      expect(mockAuditService.logEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'KYC_VERIFICATION_STATUS_UPDATED',
        }),
      );
    });

    it('should set completedAt when approved or rejected', async () => {
      const verification = {
        id: 'verification-123',
        status: KycVerificationStatus.SUBMITTED,
      };

      mockVerificationRepository.findOne.mockResolvedValue(verification);
      mockVerificationRepository.save.mockImplementation((v) => Promise.resolve(v));
      mockDocumentRepository.update.mockResolvedValue({ affected: 1 });

      const result = await service.updateStatus('verification-123', KycVerificationStatus.APPROVED);

      expect(result.completedAt).toBeDefined();
    });
  });

  describe('performPepScreening', () => {
    it('should perform PEP screening successfully', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';
      const playerData = {
        firstName: 'John',
        lastName: 'Doe',
        country: 'USA',
      };

      mockVerificationRepository.create.mockReturnValue({
        id: 'verification-123',
        playerId,
        tenantId,
      });
      mockVerificationRepository.save.mockResolvedValue({
        id: 'verification-123',
        playerId,
        tenantId,
      });

      const result = await service.performPepScreening(playerId, tenantId, playerData);

      expect(result).toBeDefined();
      expect(result.isPep).toBe(false);
      expect(mockAuditService.logEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'KYC_PEP_SCREENING',
        }),
      );
    });

    it('should detect PEP match', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';
      const playerData = {
        firstName: 'PEP',
        lastName: 'Person',
        country: 'USA',
      };

      mockVerificationRepository.create.mockReturnValue({});
      mockVerificationRepository.save.mockResolvedValue({});

      const result = await service.performPepScreening(playerId, tenantId, playerData);

      expect(result.isPep).toBe(true);
      expect(result.matches.length).toBeGreaterThan(0);
    });
  });

  describe('performSanctionsScreening', () => {
    it('should perform sanctions screening successfully', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';
      const playerData = {
        firstName: 'John',
        lastName: 'Doe',
        country: 'USA',
      };

      mockVerificationRepository.create.mockReturnValue({
        id: 'verification-123',
        playerId,
        tenantId,
      });
      mockVerificationRepository.save.mockResolvedValue({
        id: 'verification-123',
        playerId,
        tenantId,
      });

      const result = await service.performSanctionsScreening(playerId, tenantId, playerData);

      expect(result).toBeDefined();
      expect(result.isSanctioned).toBe(false);
      expect(mockAuditService.logEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'KYC_SANCTIONS_SCREENING',
        }),
      );
    });

    it('should detect sanctions match', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';
      const playerData = {
        firstName: 'SANCTION',
        lastName: 'Person',
        country: 'USA',
      };

      mockVerificationRepository.create.mockReturnValue({});
      mockVerificationRepository.save.mockResolvedValue({});

      const result = await service.performSanctionsScreening(playerId, tenantId, playerData);

      expect(result.isSanctioned).toBe(true);
      expect(result.matches.length).toBeGreaterThan(0);
    });
  });

  describe('Tenant Isolation', () => {
    it('should enforce tenant isolation in getVerificationStatus', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';
      const verificationId = 'verification-123';

      mockVerificationRepository.findOne.mockResolvedValue(null);

      await expect(
        service.getVerificationStatus(playerId, tenantId, verificationId),
      ).rejects.toThrow('Verification not found');

      expect(mockVerificationRepository.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId,
          }),
        }),
      );
    });

    it('should enforce tenant isolation in isVerified', async () => {
      const playerId = 'player-123';
      const tenantId = 'tenant-1';

      mockVerificationRepository.find.mockResolvedValue([]);

      await service.isVerified(playerId, tenantId, KycLevel.LEVEL_1);

      expect(mockVerificationRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId,
          }),
        }),
      );
    });
  });
});
