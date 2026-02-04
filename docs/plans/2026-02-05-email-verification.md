# Email Verification Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement email verification for user registration using Knock + AWS SES

**Architecture:** Auth-service triggers Knock workflow on registration. Knock sends OTP email via AWS SES. User submits OTP to verify. Login blocked until email verified.

**Tech Stack:** NestJS, Knock SDK, AWS SES (via Knock), TypeORM, PostgreSQL

---

## Prerequisites (Manual Setup)

Before implementation, configure in Knock Dashboard:
1. Add AWS SES as email channel
2. Create workflow `email-verification` with:
   - Trigger: `email-verification`
   - Email step with OTP template: "Your verification code is: {{otp}}"
   - Variables: `otp`, `email`, `expiresIn`

---

## Task 1: Add OTP Entity and Repository

**Files:**
- Create: `agents/auth-service/src/modules/identity/entities/email-otp.entity.ts`
- Create: `agents/auth-service/src/modules/identity/repositories/email-otp.repository.ts`
- Modify: `agents/auth-service/src/modules/identity/identity.module.ts`

**Step 1: Create the OTP entity**

```typescript
// agents/auth-service/src/modules/identity/entities/email-otp.entity.ts
import {
  Entity,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum OtpPurpose {
  EMAIL_VERIFICATION = 'email_verification',
  PASSWORD_RESET = 'password_reset',
}

export enum OtpStatus {
  PENDING = 'pending',
  VERIFIED = 'verified',
  EXPIRED = 'expired',
}

@Entity('email_otps')
@Index(['email', 'purpose', 'status'])
export class EmailOtp {
  @Column({ type: 'uuid', primary: true, default: () => 'uuid_generate_v4()' })
  id: string;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  email: string;

  @Column({ type: 'varchar', length: 6 })
  otp: string;

  @Column({ type: 'enum', enum: OtpPurpose })
  purpose: OtpPurpose;

  @Column({ type: 'enum', enum: OtpStatus, default: OtpStatus.PENDING })
  status: OtpStatus;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'int', default: 3 })
  maxAttempts: number;

  @Column({ type: 'timestamp' })
  expiresAt: Date;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @CreateDateColumn()
  createdAt: Date;
}
```

**Step 2: Create the OTP repository**

```typescript
// agents/auth-service/src/modules/identity/repositories/email-otp.repository.ts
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
    // Invalidate any existing pending OTPs for this email/purpose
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

  async findPendingOtp(
    email: string,
    purpose: OtpPurpose,
  ): Promise<EmailOtp | null> {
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
```

**Step 3: Update identity module to register entity and repository**

Add to `agents/auth-service/src/modules/identity/identity.module.ts`:
- Import `EmailOtp` entity in TypeOrmModule.forFeature
- Add `EmailOtpRepository` to providers and exports

**Step 4: Verify changes compile**

Run: `cd agents/auth-service && npm run build`
Expected: Build succeeds with no errors

**Step 5: Commit**

```bash
git add agents/auth-service/src/modules/identity/entities/email-otp.entity.ts
git add agents/auth-service/src/modules/identity/repositories/email-otp.repository.ts
git add agents/auth-service/src/modules/identity/identity.module.ts
git commit -m "feat(auth): add EmailOtp entity and repository for verification"
```

---

## Task 2: Create Database Migration

**Files:**
- Create: `agents/auth-service/src/migrations/1738800000000-CreateEmailOtpsTable.ts`

**Step 1: Create the migration**

```typescript
// agents/auth-service/src/migrations/1738800000000-CreateEmailOtpsTable.ts
import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateEmailOtpsTable1738800000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum types
    await queryRunner.query(`
      CREATE TYPE otp_purpose_enum AS ENUM ('email_verification', 'password_reset')
    `);
    await queryRunner.query(`
      CREATE TYPE otp_status_enum AS ENUM ('pending', 'verified', 'expired')
    `);

    await queryRunner.createTable(
      new Table({
        name: 'email_otps',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'email',
            type: 'varchar',
            length: '255',
            isNullable: false,
          },
          {
            name: 'otp',
            type: 'varchar',
            length: '6',
            isNullable: false,
          },
          {
            name: 'purpose',
            type: 'otp_purpose_enum',
            isNullable: false,
          },
          {
            name: 'status',
            type: 'otp_status_enum',
            default: "'pending'",
            isNullable: false,
          },
          {
            name: 'attempts',
            type: 'int',
            default: 0,
            isNullable: false,
          },
          {
            name: 'maxAttempts',
            type: 'int',
            default: 3,
            isNullable: false,
          },
          {
            name: 'expiresAt',
            type: 'timestamp',
            isNullable: false,
          },
          {
            name: 'tenantId',
            type: 'varchar',
            length: '50',
            isNullable: false,
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
        ],
      }),
      true,
    );

    // Create indexes
    await queryRunner.createIndex(
      'email_otps',
      new TableIndex({
        name: 'IDX_email_otps_email',
        columnNames: ['email'],
      }),
    );

    await queryRunner.createIndex(
      'email_otps',
      new TableIndex({
        name: 'IDX_email_otps_email_purpose_status',
        columnNames: ['email', 'purpose', 'status'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('email_otps');
    await queryRunner.query('DROP TYPE otp_purpose_enum');
    await queryRunner.query('DROP TYPE otp_status_enum');
  }
}
```

**Step 2: Verify migration compiles**

Run: `cd agents/auth-service && npm run build`
Expected: Build succeeds

**Step 3: Commit**

```bash
git add agents/auth-service/src/migrations/1738800000000-CreateEmailOtpsTable.ts
git commit -m "feat(auth): add migration for email_otps table"
```

---

## Task 3: Create Knock Email Service

**Files:**
- Create: `agents/auth-service/src/modules/identity/services/knock-email.service.ts`
- Modify: `agents/auth-service/src/modules/identity/identity.module.ts`
- Modify: `agents/auth-service/package.json` (add @knocklabs/node if not present)

**Step 1: Check if Knock SDK is installed, if not add it**

Run: `cd agents/auth-service && npm list @knocklabs/node || npm install @knocklabs/node`

**Step 2: Create the Knock email service**

```typescript
// agents/auth-service/src/modules/identity/services/knock-email.service.ts
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Knock } from '@knocklabs/node';

export interface SendVerificationEmailParams {
  userId: string;
  email: string;
  otp: string;
  expiresInMinutes: number;
}

@Injectable()
export class KnockEmailService implements OnModuleInit {
  private readonly logger = new Logger(KnockEmailService.name);
  private client: Knock | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    const apiKey = this.config.get<string>('KNOCK_API_KEY');
    if (!apiKey) {
      this.logger.warn('Knock API key not configured - email verification disabled');
      return;
    }

    this.client = new Knock(apiKey);
    this.logger.log('Knock client initialized for email verification');
  }

  isEnabled(): boolean {
    return !!this.client;
  }

  async sendVerificationEmail(params: SendVerificationEmailParams): Promise<boolean> {
    if (!this.isEnabled()) {
      this.logger.warn('Knock not enabled, skipping verification email');
      return false;
    }

    try {
      // Identify user in Knock
      await this.client!.users.identify(params.userId, {
        email: params.email,
      });

      // Trigger the email-verification workflow
      await this.client!.workflows.trigger('email-verification', {
        recipients: [params.userId],
        data: {
          otp: params.otp,
          email: params.email,
          expiresIn: `${params.expiresInMinutes} minutes`,
        },
      });

      this.logger.log(`Verification email sent to ${this.maskEmail(params.email)}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to send verification email: ${error.message}`);
      return false;
    }
  }

  private maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    return `${local.slice(0, 2)}***@${domain}`;
  }
}
```

**Step 3: Add to identity module**

Add `KnockEmailService` to providers in `identity.module.ts`

**Step 4: Add KNOCK_API_KEY to .env.example**

Add to `agents/auth-service/.env.example`:
```
# Knock Notifications
KNOCK_API_KEY=
```

**Step 5: Verify changes compile**

Run: `cd agents/auth-service && npm run build`
Expected: Build succeeds

**Step 6: Commit**

```bash
git add agents/auth-service/src/modules/identity/services/knock-email.service.ts
git add agents/auth-service/src/modules/identity/identity.module.ts
git add agents/auth-service/.env.example
git add agents/auth-service/package.json agents/auth-service/package-lock.json
git commit -m "feat(auth): add KnockEmailService for sending verification emails"
```

---

## Task 4: Create Email Verification Service

**Files:**
- Create: `agents/auth-service/src/modules/identity/services/email-verification.service.ts`
- Modify: `agents/auth-service/src/modules/identity/identity.module.ts`

**Step 1: Create the verification service**

```typescript
// agents/auth-service/src/modules/identity/services/email-verification.service.ts
import {
  Injectable,
  Logger,
  BadRequestException,
  HttpException,
  HttpStatus,
  GoneException,
} from '@nestjs/common';
import { EmailOtpRepository } from '../repositories/email-otp.repository';
import { OtpPurpose, OtpStatus } from '../entities/email-otp.entity';
import { KnockEmailService } from './knock-email.service';
import { UserRepository } from '../repositories/user.repository';

export interface SendVerificationResult {
  success: boolean;
  message: string;
  expiresAt?: Date;
}

export interface VerifyOtpResult {
  success: boolean;
  message: string;
  attemptsRemaining?: number;
}

@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);
  private readonly OTP_EXPIRY_MINUTES = 10;
  private readonly MAX_DAILY_SENDS = 5;
  private readonly COOLDOWN_MINUTES = 1;

  constructor(
    private readonly otpRepository: EmailOtpRepository,
    private readonly knockEmail: KnockEmailService,
    private readonly userRepository: UserRepository,
  ) {}

  async sendVerificationOtp(
    userId: string,
    email: string,
    tenantId: string,
  ): Promise<SendVerificationResult> {
    // Rate limit check - max sends per day
    const recentCount = await this.otpRepository.getRecentCount(email, 24 * 60);
    if (recentCount >= this.MAX_DAILY_SENDS) {
      throw new HttpException(
        'Daily verification limit reached. Please try again tomorrow.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Cooldown check
    const lastOtp = await this.otpRepository.findPendingOtp(
      email,
      OtpPurpose.EMAIL_VERIFICATION,
    );
    if (lastOtp) {
      const timeSinceLastSend = Date.now() - lastOtp.createdAt.getTime();
      const cooldownMs = this.COOLDOWN_MINUTES * 60 * 1000;
      if (timeSinceLastSend < cooldownMs) {
        const waitSeconds = Math.ceil((cooldownMs - timeSinceLastSend) / 1000);
        throw new HttpException(
          `Please wait ${waitSeconds} seconds before requesting a new code`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    // Create new OTP
    const otpRecord = await this.otpRepository.create({
      email,
      purpose: OtpPurpose.EMAIL_VERIFICATION,
      tenantId,
      expiryMinutes: this.OTP_EXPIRY_MINUTES,
    });

    // Send via Knock
    const sent = await this.knockEmail.sendVerificationEmail({
      userId,
      email,
      otp: otpRecord.otp,
      expiresInMinutes: this.OTP_EXPIRY_MINUTES,
    });

    if (!sent) {
      this.logger.warn(`Failed to send verification email to ${email}`);
    }

    return {
      success: true,
      message: `Verification code sent to ${this.maskEmail(email)}`,
      expiresAt: otpRecord.expiresAt,
    };
  }

  async verifyOtp(
    email: string,
    code: string,
    tenantId: string,
  ): Promise<VerifyOtpResult> {
    const otpRecord = await this.otpRepository.findPendingOtp(
      email,
      OtpPurpose.EMAIL_VERIFICATION,
    );

    if (!otpRecord) {
      throw new GoneException('No pending verification found or code expired');
    }

    // Check max attempts
    if (otpRecord.attempts >= otpRecord.maxAttempts) {
      await this.otpRepository.markExpired(otpRecord.id);
      throw new HttpException(
        'Maximum verification attempts reached. Please request a new code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Increment attempts
    await this.otpRepository.incrementAttempts(otpRecord.id);

    // Verify code
    if (otpRecord.otp !== code) {
      const remaining = otpRecord.maxAttempts - otpRecord.attempts - 1;
      return {
        success: false,
        message: 'Invalid verification code',
        attemptsRemaining: remaining,
      };
    }

    // Success - mark OTP as verified
    await this.otpRepository.markVerified(otpRecord.id);

    // Update user's emailVerified flag
    const user = await this.userRepository.findByEmail(email, tenantId);
    if (user) {
      await this.userRepository.update(user.id, {
        emailVerified: true,
        emailVerifiedAt: new Date(),
      });
      this.logger.log(`Email verified for user ${user.id}`);
    }

    return {
      success: true,
      message: 'Email verified successfully',
    };
  }

  async resendVerificationOtp(
    userId: string,
    email: string,
    tenantId: string,
  ): Promise<SendVerificationResult> {
    return this.sendVerificationOtp(userId, email, tenantId);
  }

  private maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    return `${local.slice(0, 2)}***@${domain}`;
  }
}
```

**Step 2: Add to identity module providers**

Add `EmailVerificationService` to providers in `identity.module.ts`

**Step 3: Verify changes compile**

Run: `cd agents/auth-service && npm run build`
Expected: Build succeeds

**Step 4: Commit**

```bash
git add agents/auth-service/src/modules/identity/services/email-verification.service.ts
git add agents/auth-service/src/modules/identity/identity.module.ts
git commit -m "feat(auth): add EmailVerificationService with OTP logic"
```

---

## Task 5: Add Verification Endpoints to Controller

**Files:**
- Modify: `agents/auth-service/src/modules/identity/identity.controller.ts`

**Step 1: Add DTOs for verification**

Add to controller file or create separate DTO file:

```typescript
// Add these DTOs
class SendVerificationDto {
  @IsEmail()
  email: string;
}

class VerifyEmailDto {
  @IsEmail()
  email: string;

  @IsString()
  @Length(6, 6)
  code: string;
}
```

**Step 2: Add verification endpoints**

Add these endpoints to `IdentityController`:

```typescript
@Post('email/send-verification')
@Public()
@HttpCode(HttpStatus.OK)
@ApiOperation({ summary: 'Send email verification OTP' })
async sendVerification(
  @Body() dto: SendVerificationDto,
  @Req() req: Request,
) {
  const tenantId = (req.headers['x-tenant-id'] as string) || 'default';

  // Find user by email
  const user = await this.userRepository.findByEmail(dto.email, tenantId);
  if (!user) {
    // Don't reveal if email exists
    return { success: true, message: 'If the email exists, a verification code has been sent' };
  }

  if (user.emailVerified) {
    throw new BadRequestException('Email is already verified');
  }

  return this.emailVerificationService.sendVerificationOtp(
    user.id,
    user.email,
    tenantId,
  );
}

@Post('email/verify')
@Public()
@HttpCode(HttpStatus.OK)
@ApiOperation({ summary: 'Verify email with OTP code' })
async verifyEmail(
  @Body() dto: VerifyEmailDto,
  @Req() req: Request,
) {
  const tenantId = (req.headers['x-tenant-id'] as string) || 'default';
  return this.emailVerificationService.verifyOtp(dto.email, dto.code, tenantId);
}

@Post('email/resend-verification')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@HttpCode(HttpStatus.OK)
@ApiOperation({ summary: 'Resend verification email (authenticated)' })
async resendVerification(@CurrentUser() user: any) {
  if (user.emailVerified) {
    throw new BadRequestException('Email is already verified');
  }

  return this.emailVerificationService.resendVerificationOtp(
    user.sub,
    user.email,
    user.tenantId,
  );
}
```

**Step 3: Inject required dependencies in controller constructor**

Add `EmailVerificationService` and `UserRepository` to controller constructor.

**Step 4: Verify changes compile**

Run: `cd agents/auth-service && npm run build`
Expected: Build succeeds

**Step 5: Commit**

```bash
git add agents/auth-service/src/modules/identity/identity.controller.ts
git commit -m "feat(auth): add email verification endpoints"
```

---

## Task 6: Enforce Email Verification on Login

**Files:**
- Modify: `agents/auth-service/src/modules/identity/identity.service.ts`

**Step 1: Add email verification check in login method**

In the `login` method, after password validation and before issuing tokens, add:

```typescript
// Check email verification (after password check, before issuing tokens)
if (!user.emailVerified) {
  throw new ForbiddenException({
    message: 'Please verify your email before logging in',
    code: 'EMAIL_NOT_VERIFIED',
    email: user.email,
  });
}
```

**Step 2: Verify changes compile**

Run: `cd agents/auth-service && npm run build`
Expected: Build succeeds

**Step 3: Commit**

```bash
git add agents/auth-service/src/modules/identity/identity.service.ts
git commit -m "feat(auth): enforce email verification on login"
```

---

## Task 7: Trigger Verification Email on Registration

**Files:**
- Modify: `agents/auth-service/src/modules/identity/identity.service.ts`

**Step 1: Inject EmailVerificationService**

Add `EmailVerificationService` to constructor dependencies.

**Step 2: Send verification email after successful registration**

At the end of the `register` method, before returning, add:

```typescript
// Send verification email (fire and forget - don't block registration)
this.emailVerificationService
  .sendVerificationOtp(user.id, user.email, tenantId)
  .catch((err) => {
    this.logger.warn(`Failed to send verification email: ${err.message}`);
  });
```

**Step 3: Update registration response**

Add `emailVerified: false` and message to registration response:

```typescript
return {
  ...tokens,
  user: {
    id: user.id,
    email: user.email,
    username: user.username,
    type: user.type,
    tenantId: user.tenantId,
    emailVerified: false,
  },
  message: 'Registration successful. Please check your email to verify your account.',
};
```

**Step 4: Verify changes compile**

Run: `cd agents/auth-service && npm run build`
Expected: Build succeeds

**Step 5: Commit**

```bash
git add agents/auth-service/src/modules/identity/identity.service.ts
git commit -m "feat(auth): send verification email on registration"
```

---

## Task 8: Update Profile Endpoint to Show Verification Status

**Files:**
- Modify: `agents/auth-service/src/modules/identity/identity.service.ts`

**Step 1: Ensure emailVerified is in profile response**

Verify the `getProfile` method returns `emailVerified` (already does based on current code).

**Step 2: No changes needed - verify and commit**

Run: `cd agents/auth-service && npm run build`
Expected: Build succeeds

---

## Task 9: Integration Testing

**Step 1: Start auth-service locally**

```bash
cd agents/auth-service && npm run start:dev
```

**Step 2: Test registration triggers verification email**

```bash
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"Test123!"}'
```

Expected: User created, verification email sent via Knock

**Step 3: Test login blocked without verification**

```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"Test123!"}'
```

Expected: 403 Forbidden with `EMAIL_NOT_VERIFIED` code

**Step 4: Test send verification endpoint**

```bash
curl -X POST http://localhost:3000/auth/email/send-verification \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com"}'
```

Expected: OTP sent

**Step 5: Test verify email endpoint**

```bash
curl -X POST http://localhost:3000/auth/email/verify \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","code":"123456"}'
```

Expected: Email verified (with correct code)

**Step 6: Test login succeeds after verification**

```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"Test123!"}'
```

Expected: Login successful with tokens

---

## Summary

| Task | Description | Files Modified |
|------|-------------|----------------|
| 1 | OTP Entity & Repository | 3 files |
| 2 | Database Migration | 1 file |
| 3 | Knock Email Service | 4 files |
| 4 | Email Verification Service | 2 files |
| 5 | Verification Endpoints | 1 file |
| 6 | Login Enforcement | 1 file |
| 7 | Registration Integration | 1 file |
| 8 | Profile Response | 0 files (verify only) |
| 9 | Integration Testing | 0 files |

**Total new files:** 5
**Total modified files:** 4
