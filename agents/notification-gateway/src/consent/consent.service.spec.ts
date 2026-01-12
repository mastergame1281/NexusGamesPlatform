import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConsentService } from './consent.service';
import { MarketingConsent, ConsentType } from './entities/marketing-consent.entity';
import { AuditService } from '../audit/audit.service';

describe('ConsentService', () => {
  let service: ConsentService;
  let consentRepo: jest.Mocked<Repository<MarketingConsent>>;
  let auditService: jest.Mocked<AuditService>;

  const mockPlayerId = '123e4567-e89b-12d3-a456-426614174000';

  beforeEach(async () => {
    const mockConsentRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      delete: jest.fn(),
    };

    const mockAuditService = {
      log: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConsentService,
        {
          provide: getRepositoryToken(MarketingConsent),
          useValue: mockConsentRepo,
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
        },
      ],
    }).compile();

    service = module.get<ConsentService>(ConsentService);
    consentRepo = module.get(getRepositoryToken(MarketingConsent));
    auditService = module.get(AuditService);
  });

  describe('hasMarketingConsent', () => {
    it('should return true when player has marketing consent', async () => {
      consentRepo.findOne.mockResolvedValue({
        id: 'consent-id',
        playerId: mockPlayerId,
        type: 'marketing' as ConsentType,
        consented: true,
        createdAt: new Date(),
      } as MarketingConsent);

      const result = await service.hasMarketingConsent(mockPlayerId);

      expect(result).toBe(true);
      expect(consentRepo.findOne).toHaveBeenCalledWith({
        where: { playerId: mockPlayerId, type: 'marketing' },
        order: { createdAt: 'DESC' },
      });
    });

    it('should return false when player has not given marketing consent', async () => {
      consentRepo.findOne.mockResolvedValue({
        id: 'consent-id',
        playerId: mockPlayerId,
        type: 'marketing' as ConsentType,
        consented: false,
        createdAt: new Date(),
      } as MarketingConsent);

      const result = await service.hasMarketingConsent(mockPlayerId);

      expect(result).toBe(false);
    });

    it('should return false when no consent record exists (GDPR opt-in required)', async () => {
      consentRepo.findOne.mockResolvedValue(null);

      const result = await service.hasMarketingConsent(mockPlayerId);

      expect(result).toBe(false);
    });
  });

  describe('hasConsent', () => {
    it('should default to true for transactional consent when no record exists', async () => {
      consentRepo.findOne.mockResolvedValue(null);

      const result = await service.hasConsent(mockPlayerId, 'transactional');

      expect(result).toBe(true);
    });

    it('should default to true for rg_communications when no record exists', async () => {
      consentRepo.findOne.mockResolvedValue(null);

      const result = await service.hasConsent(mockPlayerId, 'rg_communications');

      expect(result).toBe(true);
    });

    it('should default to false for marketing when no record exists', async () => {
      consentRepo.findOne.mockResolvedValue(null);

      const result = await service.hasConsent(mockPlayerId, 'marketing');

      expect(result).toBe(false);
    });

    it('should respect explicit opt-out for transactional', async () => {
      consentRepo.findOne.mockResolvedValue({
        id: 'consent-id',
        playerId: mockPlayerId,
        type: 'transactional' as ConsentType,
        consented: false,
        createdAt: new Date(),
      } as MarketingConsent);

      const result = await service.hasConsent(mockPlayerId, 'transactional');

      expect(result).toBe(false);
    });
  });

  describe('recordConsent', () => {
    it('should create a consent record with audit trail', async () => {
      const mockConsent = {
        id: 'new-consent-id',
        playerId: mockPlayerId,
        type: 'marketing' as ConsentType,
        consented: true,
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
        source: 'settings',
        createdAt: new Date(),
      } as MarketingConsent;

      consentRepo.create.mockReturnValue(mockConsent);
      consentRepo.save.mockResolvedValue(mockConsent);

      const result = await service.recordConsent(
        mockPlayerId,
        'marketing',
        true,
        {
          ipAddress: '192.168.1.1',
          userAgent: 'Mozilla/5.0',
          source: 'settings',
        },
      );

      expect(result).toEqual(mockConsent);
      expect(consentRepo.create).toHaveBeenCalledWith({
        playerId: mockPlayerId,
        type: 'marketing',
        consented: true,
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
        source: 'settings',
      });
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'consent_recorded',
        playerId: mockPlayerId,
        metadata: {
          consentId: 'new-consent-id',
          type: 'marketing',
          consented: true,
          source: 'settings',
        },
      });
    });
  });

  describe('getCurrentConsentStatus', () => {
    it('should return status for all consent types', async () => {
      // Marketing - no record (should be false)
      // Transactional - no record (should be true)
      // RG Communications - no record (should be true)
      consentRepo.findOne.mockResolvedValue(null);

      const result = await service.getCurrentConsentStatus(mockPlayerId);

      expect(result).toEqual({
        marketing: false,
        transactional: true,
        rg_communications: true,
      });
    });
  });

  describe('withdrawAllConsents', () => {
    it('should record withdrawal for all consent types', async () => {
      const mockConsent = {
        id: 'withdrawal-id',
        playerId: mockPlayerId,
        consented: false,
        createdAt: new Date(),
      } as MarketingConsent;

      consentRepo.create.mockReturnValue(mockConsent);
      consentRepo.save.mockResolvedValue(mockConsent);

      await service.withdrawAllConsents(mockPlayerId, {
        ipAddress: '192.168.1.1',
      });

      // Should be called 3 times (once for each consent type)
      expect(consentRepo.create).toHaveBeenCalledTimes(3);
      expect(consentRepo.save).toHaveBeenCalledTimes(3);
    });
  });

  describe('deleteConsentRecords', () => {
    it('should delete all consent records for GDPR erasure', async () => {
      consentRepo.delete.mockResolvedValue({ affected: 5, raw: {} });

      const result = await service.deleteConsentRecords(mockPlayerId);

      expect(result).toBe(5);
      expect(consentRepo.delete).toHaveBeenCalledWith({ playerId: mockPlayerId });
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'consent_records_deleted',
        playerId: mockPlayerId,
        metadata: { deletedCount: 5 },
      });
    });
  });
});
