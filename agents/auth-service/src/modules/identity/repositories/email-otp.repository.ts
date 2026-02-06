import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { EmailOtp, OtpPurpose, OtpStatus } from '../entities/email-otp.entity';

@Injectable()
export class EmailOtpRepository {
  constructor(
    @InjectRepository(EmailOtp)
    private readonly repository: Repository<EmailOtp>,
  ) {}

  generateOtp(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  async create(data: {
    email: string;
    purpose: OtpPurpose;
    tenantId: string;
    expiryMinutes?: number;
  }): Promise<EmailOtp> {
    await this.repository.update(
      { email: data.email, purpose: data.purpose, status: OtpStatus.PENDING },
      { status: OtpStatus.EXPIRED },
    );

    const otp = this.repository.create({
      email: data.email,
      otp: this.generateOtp(),
      purpose: data.purpose,
      tenantId: data.tenantId,
      expiresAt: new Date(Date.now() + (data.expiryMinutes || 10) * 60 * 1000),
    });

    return this.repository.save(otp);
  }

  async findPendingOtp(email: string, purpose: OtpPurpose): Promise<EmailOtp | null> {
    return this.repository.findOne({
      where: {
        email,
        purpose,
        status: OtpStatus.PENDING,
        expiresAt: MoreThan(new Date()),
      },
      order: { createdAt: 'DESC' },
    });
  }

  async incrementAttempts(id: string): Promise<void> {
    await this.repository.increment({ id }, 'attempts', 1);
  }

  async markVerified(id: string): Promise<void> {
    await this.repository.update(id, { status: OtpStatus.VERIFIED });
  }

  async markExpired(id: string): Promise<void> {
    await this.repository.update(id, { status: OtpStatus.EXPIRED });
  }

  async getRecentCount(email: string, minutes: number): Promise<number> {
    const since = new Date(Date.now() - minutes * 60 * 1000);
    return this.repository.count({
      where: {
        email,
        createdAt: MoreThan(since),
      },
    });
  }
}
