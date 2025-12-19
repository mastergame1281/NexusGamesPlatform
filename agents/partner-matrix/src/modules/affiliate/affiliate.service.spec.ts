import { Test, TestingModule } from '@nestjs/testing';
import { AffiliateService } from './affiliate.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('AffiliateService', () => {
  let service: AffiliateService;
  let prisma: PrismaService;

  const TEST_TENANT_ID = 'test-tenant-id';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AffiliateService,
        {
          provide: PrismaService,
          useValue: {
            affiliate: {
              create: jest.fn(),
              findMany: jest.fn(),
              findUnique: jest.fn(),
              update: jest.fn(),
              findFirst: jest.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get<AffiliateService>(AffiliateService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a new affiliate', async () => {
      const createDto = {
        companyName: 'Test Company',
        contactEmail: 'test@example.com',
        type: 'AFFILIATE' as any,
        password: 'password123',
      };

      const mockAffiliate = {
        id: '1',
        code: 'AFF123',
        ...createDto,
        passwordHash: 'hashed',
        status: 'PENDING',
        kycStatus: 'NOT_STARTED',
        tierLevel: 1,
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(null);
      jest.spyOn(prisma.affiliate, 'create').mockResolvedValue(mockAffiliate as any);

      const result = await service.create(TEST_TENANT_ID, createDto);

      expect(result).toBeDefined();
      expect(result.companyName).toBe(createDto.companyName);
      expect(result.contactEmail).toBe(createDto.contactEmail);
    });

    it('should throw error for duplicate email', async () => {
      const createDto = {
        companyName: 'Test Company',
        contactEmail: 'existing@example.com',
        type: 'AFFILIATE' as any,
        password: 'password123',
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue({ id: '1' } as any);

      await expect(service.create(TEST_TENANT_ID, createDto)).rejects.toThrow();
    });
  });

  describe('findAll', () => {
    it('should return array of affiliates', async () => {
      const mockAffiliates = [
        { id: '1', code: 'AFF001', companyName: 'Company 1' },
        { id: '2', code: 'AFF002', companyName: 'Company 2' },
      ];

      jest.spyOn(prisma.affiliate, 'findMany').mockResolvedValue(mockAffiliates as any);

      const result = await service.findAll(TEST_TENANT_ID);

      expect(result).toHaveLength(2);
      expect(result).toEqual(mockAffiliates);
    });
  });
});
