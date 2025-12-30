import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantDomain, DomainStatus, SslStatus, PortalType } from './entities/tenant-domain.entity';

@Injectable()
export class DomainService {
  constructor(
    @InjectRepository(TenantDomain)
    private domainRepository: Repository<TenantDomain>,
  ) {}

  async create(
    tenantId: string,
    domain: string,
    isPrimary: boolean = false,
    portalType: PortalType = PortalType.PLAYER,
  ): Promise<TenantDomain> {
    // Check if domain already exists
    const existing = await this.domainRepository.findOne({ where: { domain } });
    if (existing) {
      throw new ConflictException('Domain already exists');
    }

    // Check if trying to set as primary
    if (isPrimary) {
      // Unset existing primary domain
      await this.domainRepository.update(
        { tenantId, isPrimary: true },
        { isPrimary: false }
      );
    }

    const isSubdomain = this.isSubdomainPattern(domain);

    const tenantDomain = this.domainRepository.create({
      tenantId,
      domain,
      isPrimary,
      isSubdomain,
      portalType,
      status: DomainStatus.PENDING,
      sslStatus: SslStatus.NONE,
      dnsVerified: false,
      dnsRecords: this.generateDnsRecords(domain, isSubdomain),
    });

    return this.domainRepository.save(tenantDomain);
  }

  async findByTenantId(tenantId: string): Promise<TenantDomain[]> {
    return this.domainRepository.find({
      where: { tenantId },
      order: { isPrimary: 'DESC', createdAt: 'DESC' },
    });
  }

  async findByTenantIdAndPortalType(
    tenantId: string,
    portalType: PortalType,
  ): Promise<TenantDomain[]> {
    return this.domainRepository.find({
      where: { tenantId, portalType },
      order: { isPrimary: 'DESC', createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<TenantDomain> {
    const domain = await this.domainRepository.findOne({ where: { id } });

    if (!domain) {
      throw new NotFoundException('Domain not found');
    }

    return domain;
  }

  async findByDomain(domain: string): Promise<TenantDomain> {
    const tenantDomain = await this.domainRepository.findOne({ where: { domain } });

    if (!tenantDomain) {
      throw new NotFoundException('Domain not found');
    }

    return tenantDomain;
  }

  async setPrimary(id: string): Promise<TenantDomain> {
    const domain = await this.findOne(id);

    if (!domain.dnsVerified) {
      throw new BadRequestException('Domain must be verified before setting as primary');
    }

    // Unset existing primary domain
    await this.domainRepository.update(
      { tenantId: domain.tenantId, isPrimary: true },
      { isPrimary: false }
    );

    domain.isPrimary = true;

    return this.domainRepository.save(domain);
  }

  async verifyDns(id: string): Promise<TenantDomain> {
    const domain = await this.findOne(id);

    // In production, implement actual DNS verification
    // For now, simulate verification
    const verified = await this.performDnsVerification(domain.domain, domain.dnsRecords);

    if (verified) {
      domain.dnsVerified = true;
      domain.status = DomainStatus.ACTIVE;
      domain.verifiedAt = new Date();

      // Update DNS records verification status
      domain.dnsRecords = domain.dnsRecords.map(record => ({
        ...record,
        verified: true,
      }));
    } else {
      domain.status = DomainStatus.FAILED;
    }

    return this.domainRepository.save(domain);
  }

  async provisionSsl(id: string): Promise<TenantDomain> {
    const domain = await this.findOne(id);

    if (!domain.dnsVerified) {
      throw new BadRequestException('Domain must be verified before provisioning SSL');
    }

    // In production, integrate with Let's Encrypt or AWS ACM
    // For now, simulate SSL provisioning
    domain.sslStatus = SslStatus.PENDING;

    await this.domainRepository.save(domain);

    // Simulate async SSL provisioning
    setTimeout(async () => {
      const sslCert = await this.generateSslCertificate(domain.domain);

      domain.sslStatus = SslStatus.ACTIVE;
      domain.sslCertificate = sslCert.certificate;
      domain.sslPrivateKey = sslCert.privateKey;
      domain.sslExpiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000); // 90 days
      domain.sslIssuer = "Let's Encrypt";

      await this.domainRepository.save(domain);
    }, 1000);

    return domain;
  }

  async renewSsl(id: string): Promise<TenantDomain> {
    const domain = await this.findOne(id);

    if (domain.sslStatus !== SslStatus.ACTIVE && domain.sslStatus !== SslStatus.EXPIRED) {
      throw new BadRequestException('Cannot renew SSL for this domain');
    }

    domain.sslStatus = SslStatus.PENDING;

    await this.domainRepository.save(domain);

    // In production, renew with Let's Encrypt or AWS ACM
    setTimeout(async () => {
      const sslCert = await this.generateSslCertificate(domain.domain);

      domain.sslStatus = SslStatus.ACTIVE;
      domain.sslCertificate = sslCert.certificate;
      domain.sslPrivateKey = sslCert.privateKey;
      domain.sslExpiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);

      await this.domainRepository.save(domain);
    }, 1000);

    return domain;
  }

  async delete(id: string): Promise<void> {
    const domain = await this.findOne(id);

    if (domain.isPrimary) {
      throw new BadRequestException('Cannot delete primary domain. Set another domain as primary first.');
    }

    await this.domainRepository.remove(domain);
  }

  private isSubdomainPattern(domain: string): boolean {
    // Check if domain matches subdomain pattern (e.g., tenant.nexusgames.com)
    const parts = domain.split('.');
    return parts.length > 2;
  }

  private generateDnsRecords(domain: string, isSubdomain: boolean) {
    if (isSubdomain) {
      return [
        {
          type: 'CNAME',
          name: domain,
          value: 'nexusgames.com',
          verified: false,
        },
      ];
    } else {
      return [
        {
          type: 'A',
          name: '@',
          value: '1.2.3.4', // Replace with actual IP
          verified: false,
        },
        {
          type: 'CNAME',
          name: 'www',
          value: domain,
          verified: false,
        },
      ];
    }
  }

  private async performDnsVerification(domain: string, dnsRecords: any[]): Promise<boolean> {
    // In production, use DNS lookup libraries to verify records
    // For now, simulate verification
    return new Promise(resolve => {
      setTimeout(() => resolve(true), 2000);
    });
  }

  private async generateSslCertificate(domain: string): Promise<{ certificate: string; privateKey: string }> {
    // In production, integrate with Let's Encrypt ACME protocol or AWS ACM
    // For now, return placeholder
    return {
      certificate: `-----BEGIN CERTIFICATE-----\nPLACEHOLDER for ${domain}\n-----END CERTIFICATE-----`,
      privateKey: `-----BEGIN PRIVATE KEY-----\nPLACEHOLDER\n-----END PRIVATE KEY-----`,
    };
  }
}
