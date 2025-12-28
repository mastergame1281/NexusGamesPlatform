import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateBankAccountDto, UpdateBankAccountDto } from './dto/bank-account.dto';
import * as crypto from 'crypto';

@Injectable()
export class BankAccountService {
  private readonly logger = new Logger(BankAccountService.name);
  private readonly encryptionKey = process.env.ENCRYPTION_KEY || 'default-32-char-key-for-dev-only!';

  constructor(private prisma: PrismaService) {}

  private encrypt(text: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(this.encryptionKey.slice(0, 32)), iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return iv.toString('hex') + ':' + encrypted;
  }

  private maskCardNumber(cardNumber: string): string {
    return '****' + cardNumber.slice(-4);
  }

  async findAll(tenantId: string, affiliateId: string, status?: string) {
    const where: any = { tenantId, affiliateId, deletedAt: null };
    if (status) where.status = status;

    const accounts = await this.prisma.bankAccount.findMany({
      where,
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
    });

    return {
      data: accounts.map(acc => ({
        ...acc,
        cardNumber: this.maskCardNumber(acc.cardNumberLast4),
        cardNumberEncrypted: undefined,
      })),
      total: accounts.length,
    };
  }

  async create(tenantId: string, affiliateId: string, dto: CreateBankAccountDto) {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    const existingCount = await this.prisma.bankAccount.count({
      where: { affiliateId, deletedAt: null },
    });
    const isPrimary = existingCount === 0;

    const account = await this.prisma.bankAccount.create({
      data: {
        tenantId,
        affiliateId,
        bankType: dto.bankType,
        bankName: dto.bankName,
        branch: dto.branch,
        holderName: dto.holderName,
        cardNumberEncrypted: this.encrypt(dto.cardNumber),
        cardNumberLast4: dto.cardNumber.slice(-4),
        swiftCode: dto.swiftCode,
        isPrimary,
        status: 'PENDING',
      },
    });

    this.logger.log(`Created bank account ${account.id} for affiliate ${affiliateId}`);

    return {
      ...account,
      cardNumber: this.maskCardNumber(account.cardNumberLast4),
      cardNumberEncrypted: undefined,
    };
  }

  async update(tenantId: string, affiliateId: string, accountId: string, dto: UpdateBankAccountDto) {
    const account = await this.prisma.bankAccount.findFirst({
      where: { id: accountId, affiliateId, tenantId, deletedAt: null },
    });
    if (!account) throw new NotFoundException('Bank account not found');

    const updated = await this.prisma.bankAccount.update({
      where: { id: accountId },
      data: {
        branch: dto.branch ?? account.branch,
        swiftCode: dto.swiftCode ?? account.swiftCode,
        status: 'PENDING',
      },
    });

    return {
      ...updated,
      cardNumber: this.maskCardNumber(updated.cardNumberLast4),
      cardNumberEncrypted: undefined,
    };
  }

  async delete(tenantId: string, affiliateId: string, accountId: string) {
    const account = await this.prisma.bankAccount.findFirst({
      where: { id: accountId, affiliateId, tenantId, deletedAt: null },
    });
    if (!account) throw new NotFoundException('Bank account not found');
    if (account.isPrimary) {
      throw new BadRequestException('Cannot delete primary bank account. Set another as primary first.');
    }

    await this.prisma.bankAccount.update({
      where: { id: accountId },
      data: { deletedAt: new Date() },
    });
  }

  async setPrimary(tenantId: string, affiliateId: string, accountId: string) {
    const account = await this.prisma.bankAccount.findFirst({
      where: { id: accountId, affiliateId, tenantId, deletedAt: null },
    });
    if (!account) throw new NotFoundException('Bank account not found');

    await this.prisma.$transaction([
      this.prisma.bankAccount.updateMany({
        where: { affiliateId, deletedAt: null },
        data: { isPrimary: false },
      }),
      this.prisma.bankAccount.update({
        where: { id: accountId },
        data: { isPrimary: true },
      }),
    ]);

    const updated = await this.prisma.bankAccount.findUnique({ where: { id: accountId } });
    return {
      ...updated,
      cardNumber: this.maskCardNumber(updated!.cardNumberLast4),
      cardNumberEncrypted: undefined,
    };
  }
}
