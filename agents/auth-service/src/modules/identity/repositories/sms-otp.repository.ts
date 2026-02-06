import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { SmsOtp, SmsOtpPurpose, SmsOtpStatus } from '../entities/sms-otp.entity';

@Injectable()
export class SmsOtpRepository {
  constructor(
    @InjectRepository(SmsOtp)
    private readonly repository: Repository<SmsOtp>,
  ) {}

  generateOtp(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  async create(data: {
    phoneNumber: string;
    purpose: SmsOtpPurpose;
    tenantId: string;
    expiryMinutes?: number;
  }): Promise<SmsOtp> {
    // Expire any existing pending OTPs for this phone/purpose
    await this.repository.update(
      { phoneNumber: data.phoneNumber, purpose: data.purpose, status: SmsOtpStatus.PENDING },
      { status: SmsOtpStatus.EXPIRED },
    );

    const otp = this.repository.create({
      phoneNumber: data.phoneNumber,
      otp: this.generateOtp(),
      purpose: data.purpose,
      tenantId: data.tenantId,
      expiresAt: new Date(Date.now() + (data.expiryMinutes || 10) * 60 * 1000),
    });

    return this.repository.save(otp);
  }

  async findPendingOtp(phoneNumber: string, purpose: SmsOtpPurpose): Promise<SmsOtp | null> {
    return this.repository.findOne({
      where: {
        phoneNumber,
        purpose,
        status: SmsOtpStatus.PENDING,
        expiresAt: MoreThan(new Date()),
      },
      order: { createdAt: 'DESC' },
    });
  }

  async incrementAttempts(id: string): Promise<void> {
    await this.repository.increment({ id }, 'attempts', 1);
  }

  async markVerified(id: string): Promise<void> {
    await this.repository.update(id, { status: SmsOtpStatus.VERIFIED });
  }

  async markExpired(id: string): Promise<void> {
    await this.repository.update(id, { status: SmsOtpStatus.EXPIRED });
  }

  async getRecentCount(phoneNumber: string, minutes: number): Promise<number> {
    const since = new Date(Date.now() - minutes * 60 * 1000);
    return this.repository.count({
      where: {
        phoneNumber,
        createdAt: MoreThan(since),
      },
    });
  }
}
