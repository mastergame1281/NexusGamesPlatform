import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KYCVerification, KYCStatus, KYCLevel } from '../entities/kyc-verification.entity';

@Injectable()
export class KYCService {
  constructor(
    @InjectRepository(KYCVerification)
    private readonly kycRepo: Repository<KYCVerification>,
  ) {}

  async createVerification(userId: string, level: KYCLevel = KYCLevel.BASIC): Promise<KYCVerification> {
    const existing = await this.kycRepo.findOne({
      where: { userId, status: KYCStatus.VERIFIED },
    });

    if (existing && existing.level >= level) {
      return existing;
    }

    const verification = this.kycRepo.create({
      userId,
      level,
      status: KYCStatus.NOT_STARTED,
    });

    return this.kycRepo.save(verification);
  }

  async submitDocuments(
    verificationId: string,
    data: {
      firstName: string;
      lastName: string;
      dateOfBirth: Date;
      nationality: string;
      idNumber: string;
      idType: string;
      idExpiryDate: Date;
      address: any;
      documents: any[];
    }
  ): Promise<KYCVerification> {
    const verification = await this.kycRepo.findOne({ where: { id: verificationId } });

    if (!verification) {
      throw new BadRequestException('Verification not found');
    }

    verification.firstName = data.firstName;
    verification.lastName = data.lastName;
    verification.dateOfBirth = data.dateOfBirth;
    verification.nationality = data.nationality;
    verification.idNumber = data.idNumber;
    verification.idType = data.idType;
    verification.idExpiryDate = data.idExpiryDate;
    verification.address = data.address;
    verification.documents = data.documents;
    verification.status = KYCStatus.PENDING_REVIEW;

    return this.kycRepo.save(verification);
  }

  async performChecks(verificationId: string): Promise<KYCVerification> {
    const verification = await this.kycRepo.findOne({ where: { id: verificationId } });

    if (!verification) {
      throw new BadRequestException('Verification not found');
    }

    verification.status = KYCStatus.IN_PROGRESS;
    await this.kycRepo.save(verification);

    // Perform PEP check
    const pepResult = await this.checkPEP(verification);
    verification.pepCheck = true;
    verification.isPep = pepResult.isPep;

    // Perform sanctions check
    const sanctionsResult = await this.checkSanctions(verification);
    verification.sanctionsCheck = true;
    verification.onSanctionsList = sanctionsResult.onList;

    // Perform AML check
    const amlResult = await this.checkAML(verification);
    verification.amlCheck = true;
    verification.amlRiskScore = amlResult.riskScore;

    // Calculate verification score
    const verificationScore = this.calculateVerificationScore(verification);
    verification.verificationScore = verificationScore;

    // Determine status
    if (verification.onSanctionsList) {
      verification.status = KYCStatus.REJECTED;
      verification.rejectionReason = 'User is on sanctions list';
    } else if (verification.amlRiskScore > 80) {
      verification.status = KYCStatus.REJECTED;
      verification.rejectionReason = 'High AML risk score';
    } else if (verificationScore >= 70) {
      verification.status = KYCStatus.VERIFIED;
      verification.verifiedAt = new Date();
      verification.expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year
    } else {
      verification.status = KYCStatus.PENDING_REVIEW;
    }

    return this.kycRepo.save(verification);
  }

  async manualReview(
    verificationId: string,
    approved: boolean,
    reviewedBy: string,
    notes?: string
  ): Promise<KYCVerification> {
    const verification = await this.kycRepo.findOne({ where: { id: verificationId } });

    if (!verification) {
      throw new BadRequestException('Verification not found');
    }

    if (approved) {
      verification.status = KYCStatus.VERIFIED;
      verification.verifiedAt = new Date();
      verification.verifiedBy = reviewedBy;
      verification.expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
    } else {
      verification.status = KYCStatus.REJECTED;
      verification.rejectionReason = notes || 'Failed manual review';
    }

    return this.kycRepo.save(verification);
  }

  async getUserVerification(userId: string): Promise<KYCVerification | null> {
    return this.kycRepo.findOne({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async isUserVerified(userId: string, level: KYCLevel = KYCLevel.BASIC): Promise<boolean> {
    const verification = await this.getUserVerification(userId);

    return !!(
      verification &&
      verification.status === KYCStatus.VERIFIED &&
      verification.level >= level &&
      verification.expiresAt > new Date()
    );
  }

  private async checkPEP(verification: KYCVerification): Promise<{ isPep: boolean }> {
    // Mock PEP check - in production, use external service
    await this.simulateDelay(1000);

    // Random 2% PEP rate
    return { isPep: Math.random() < 0.02 };
  }

  private async checkSanctions(verification: KYCVerification): Promise<{ onList: boolean }> {
    // Mock sanctions check - in production, use OFAC/UN/EU lists
    await this.simulateDelay(1000);

    // Random 0.5% sanctions rate
    return { onList: Math.random() < 0.005 };
  }

  private async checkAML(verification: KYCVerification): Promise<{ riskScore: number }> {
    // Mock AML scoring - in production, use external AML service
    await this.simulateDelay(2000);

    // Calculate risk score based on various factors
    let score = 0;

    // High-risk countries
    const highRiskCountries = ['AF', 'KP', 'IR', 'SY'];
    if (highRiskCountries.includes(verification.nationality)) {
      score += 40;
    }

    // Age factor
    const age = new Date().getFullYear() - new Date(verification.dateOfBirth).getFullYear();
    if (age < 21) {
      score += 10;
    }

    // Random variation
    score += Math.floor(Math.random() * 30);

    return { riskScore: Math.min(score, 100) };
  }

  private calculateVerificationScore(verification: KYCVerification): number {
    let score = 100;

    // Reduce score based on risk factors
    if (verification.isPep) score -= 20;
    if (verification.amlRiskScore > 50) score -= (verification.amlRiskScore - 50);

    // Check document completeness
    if (!verification.documents || verification.documents.length < 2) {
      score -= 30;
    }

    return Math.max(0, score);
  }

  async getPendingReviews(): Promise<KYCVerification[]> {
    return this.kycRepo.find({
      where: { status: KYCStatus.PENDING_REVIEW },
      order: { createdAt: 'ASC' },
    });
  }

  private simulateDelay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
