import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateAffiliateDto } from './dto/create-affiliate.dto';
import { UpdateAffiliateDto } from './dto/update-affiliate.dto';
import * as bcrypt from 'bcrypt';
import { nanoid } from 'nanoid';

@Injectable()
export class AffiliateService {
  constructor(private prisma: PrismaService) {}

  async create(createAffiliateDto: CreateAffiliateDto) {
    // Check if email already exists
    const existing = await this.prisma.affiliate.findFirst({
      where: { contactEmail: createAffiliateDto.contactEmail },
    });

    if (existing) {
      throw new ConflictException('Affiliate with this email already exists');
    }

    // Generate unique code
    const code = await this.generateUniqueCode();

    // Hash password
    const passwordHash = await bcrypt.hash(createAffiliateDto.password, 10);

    // Generate API key
    const apiKey = nanoid(32);

    // Determine tier level
    let tierLevel = 1;
    if (createAffiliateDto.parentId) {
      const parent = await this.prisma.affiliate.findUnique({
        where: { id: createAffiliateDto.parentId },
      });
      tierLevel = (parent?.tierLevel || 0) + 1;
    }

    const affiliate = await this.prisma.affiliate.create({
      data: {
        code,
        companyName: createAffiliateDto.companyName,
        contactEmail: createAffiliateDto.contactEmail,
        contactPhone: createAffiliateDto.contactPhone,
        website: createAffiliateDto.website,
        type: createAffiliateDto.type,
        parentId: createAffiliateDto.parentId,
        status: 'PENDING',
        kycStatus: 'NOT_STARTED',
        passwordHash,
        apiKey,
        tierLevel,
        defaultCurrency: createAffiliateDto.defaultCurrency || 'USD',
        timezone: createAffiliateDto.timezone || 'UTC',
        language: createAffiliateDto.language || 'en',
      },
      include: {
        parent: true,
      },
    });

    // Remove sensitive data
    const { passwordHash: _, ...result } = affiliate;
    return result;
  }

  async findAll(filters?: {
    status?: string;
    type?: string;
    parentId?: string;
  }) {
    return this.prisma.affiliate.findMany({
      where: {
        status: filters?.status as any,
        type: filters?.type as any,
        parentId: filters?.parentId,
      },
      include: {
        parent: {
          select: {
            id: true,
            code: true,
            companyName: true,
          },
        },
        _count: {
          select: {
            children: true,
            attributions: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string) {
    const affiliate = await this.prisma.affiliate.findUnique({
      where: { id },
      include: {
        parent: true,
        children: true,
        deals: {
          where: { isActive: true },
        },
        agentCredit: true,
        _count: {
          select: {
            attributions: true,
            commissions: true,
            clicks: true,
          },
        },
      },
    });

    if (!affiliate) {
      throw new NotFoundException(`Affiliate with ID ${id} not found`);
    }

    const { passwordHash, ...result } = affiliate;
    return result;
  }

  async update(id: string, updateAffiliateDto: UpdateAffiliateDto) {
    const affiliate = await this.findOne(id);

    const updateData: any = { ...updateAffiliateDto };

    // Hash new password if provided
    if (updateAffiliateDto.password) {
      updateData.passwordHash = await bcrypt.hash(updateAffiliateDto.password, 10);
      delete updateData.password;
    }

    const updated = await this.prisma.affiliate.update({
      where: { id },
      data: updateData,
      include: {
        parent: true,
      },
    });

    const { passwordHash, ...result } = updated;
    return result;
  }

  async activate(id: string) {
    return this.prisma.affiliate.update({
      where: { id },
      data: {
        status: 'ACTIVE',
        activatedAt: new Date(),
      },
    });
  }

  async suspend(id: string, reason?: string) {
    return this.prisma.affiliate.update({
      where: { id },
      data: {
        status: 'SUSPENDED',
        metadata: {
          suspensionReason: reason,
          suspendedAt: new Date(),
        },
      },
    });
  }

  async terminate(id: string, reason?: string) {
    return this.prisma.affiliate.update({
      where: { id },
      data: {
        status: 'TERMINATED',
        metadata: {
          terminationReason: reason,
          terminatedAt: new Date(),
        },
      },
    });
  }

  async regenerateApiKey(id: string) {
    const apiKey = nanoid(32);

    return this.prisma.affiliate.update({
      where: { id },
      data: { apiKey },
      select: { id: true, apiKey: true },
    });
  }

  private async generateUniqueCode(): Promise<string> {
    let code: string;
    let exists = true;

    while (exists) {
      code = `AFF${Math.random().toString(36).substr(2, 8).toUpperCase()}`;
      const existing = await this.prisma.affiliate.findUnique({
        where: { code },
      });
      exists = !!existing;
    }

    return code!;
  }

  async findByApiKey(apiKey: string) {
    return this.prisma.affiliate.findUnique({
      where: { apiKey },
    });
  }

  async findByEmail(email: string) {
    return this.prisma.affiliate.findFirst({
      where: { contactEmail: email },
    });
  }
}
