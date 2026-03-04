import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting seed...');

  // Hash password for test users
  const passwordHash = await bcrypt.hash('Test@123', 10);

  // Clear existing data (in correct order to respect foreign keys)
  console.log('Clearing existing data...');
  await prisma.commission.deleteMany();
  await prisma.playerActivity.deleteMany();
  await prisma.playerAttribution.deleteMany();
  await prisma.trackingImpression.deleteMany();
  await prisma.trackingClick.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.commissionDeal.deleteMany();
  await prisma.agentCredit.deleteMany();
  await prisma.marketingMaterial.deleteMany();
  await prisma.campaign.deleteMany();
  await prisma.message.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.postbackLog.deleteMany();
  await prisma.fraudLog.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.affiliate.deleteMany();

  // ==========================================
  // CREATE TEST USER (for login testing)
  // Email: test@test.com | Password: Test@123
  // ==========================================
  const testUser = await prisma.affiliate.create({
    data: {
      code: 'AFFTEST01',
      type: 'AFFILIATE',
      companyName: 'Test Affiliate Company',
      contactEmail: 'test@test.com',
      contactPhone: '+1-555-0000',
      website: 'https://testaffiliate.com',
      status: 'ACTIVE',
      tierLevel: 2,
      kycStatus: 'APPROVED',
      passwordHash: passwordHash,
      apiKey: 'test-api-key-12345',
      defaultCurrency: 'USD',
      timezone: 'UTC',
      language: 'en',
      activatedAt: new Date('2024-01-01'),
      metadata: { testAccount: true },
      tags: ['test', 'demo'],
    },
  });
  console.log('Created test user: test@test.com / Test@123 | Code:', testUser.code);

  // ==========================================
  // HIERARCHY: MASTER_AGENT -> AGENT -> AFFILIATE -> Sub-Affiliate
  // ==========================================

  // Create Master Agent (Top Level)
  const masterAgent = await prisma.affiliate.create({
    data: {
      code: 'MASTER001',
      type: 'MASTER_AGENT',
      companyName: 'Elite Gaming Partners',
      contactEmail: 'master@elitegaming.com',
      contactPhone: '+1-555-0100',
      website: 'https://elitegaming.com',
      status: 'ACTIVE',
      tierLevel: 1,
      kycStatus: 'APPROVED',
      passwordHash: passwordHash,
      defaultCurrency: 'USD',
      timezone: 'UTC',
      language: 'en',
      activatedAt: new Date('2024-01-01'),
    },
  });
  console.log('Created master agent:', masterAgent.code);

  // Create Agent (Level 2) - under Master Agent
  const agent1 = await prisma.affiliate.create({
    data: {
      code: 'AGENT001',
      type: 'AGENT',
      parentId: masterAgent.id,
      companyName: 'High Roller Networks',
      contactEmail: 'agent@highroller.com',
      contactPhone: '+1-555-0101',
      website: 'https://highroller.com',
      status: 'ACTIVE',
      tierLevel: 2,
      kycStatus: 'APPROVED',
      passwordHash: passwordHash,
      defaultCurrency: 'USD',
      timezone: 'America/New_York',
      language: 'en',
      activatedAt: new Date('2024-02-01'),
    },
  });
  console.log('Created agent:', agent1.code);

  // Create Affiliate (Level 3) - under Agent
  const affiliate1 = await prisma.affiliate.create({
    data: {
      code: 'AFF001',
      type: 'AFFILIATE',
      parentId: agent1.id,
      companyName: 'Casino Promoters Inc',
      contactEmail: 'contact@casinopromoters.com',
      contactPhone: '+1-555-0102',
      website: 'https://casinopromoters.com',
      status: 'ACTIVE',
      tierLevel: 3,
      kycStatus: 'APPROVED',
      passwordHash: passwordHash,
      defaultCurrency: 'USD',
      timezone: 'America/New_York',
      language: 'en',
      activatedAt: new Date('2024-03-01'),
    },
  });
  console.log('Created affiliate 1:', affiliate1.code);

  // Create Sub-Affiliate (Level 4) - under Affiliate
  const subAffiliate1 = await prisma.affiliate.create({
    data: {
      code: 'SUBAFF001',
      type: 'AFFILIATE',
      parentId: affiliate1.id,
      companyName: 'Slots Review Site',
      contactEmail: 'admin@slotsreview.com',
      status: 'ACTIVE',
      tierLevel: 4,
      kycStatus: 'APPROVED',
      passwordHash: passwordHash,
      defaultCurrency: 'USD',
      activatedAt: new Date('2024-04-01'),
    },
  });
  console.log('Created sub-affiliate:', subAffiliate1.code);

  // Create second branch affiliate (under Master Agent directly)
  const affiliate2 = await prisma.affiliate.create({
    data: {
      code: 'AFF002',
      type: 'AFFILIATE',
      parentId: masterAgent.id,
      companyName: 'Vegas Online Marketing',
      contactEmail: 'info@vegasonline.com',
      contactPhone: '+1-555-0103',
      website: 'https://vegasonline.com',
      status: 'ACTIVE',
      tierLevel: 2,
      kycStatus: 'APPROVED',
      passwordHash: passwordHash,
      defaultCurrency: 'EUR',
      timezone: 'Europe/London',
      language: 'en',
      activatedAt: new Date('2024-02-15'),
    },
  });
  console.log('Created affiliate 2:', affiliate2.code);

  // Link test user to master agent hierarchy
  await prisma.affiliate.update({
    where: { id: testUser.id },
    data: { parentId: masterAgent.id },
  });
  console.log('Linked test user to master agent hierarchy');

  // ==========================================
  // COMMISSION DEALS (All Types)
  // ==========================================

  // Revenue Share Deal for test user
  const dealRevShare = await prisma.commissionDeal.create({
    data: {
      affiliateId: testUser.id,
      name: 'Standard Revenue Share',
      dealType: 'REVENUE_SHARE',
      revSharePercentage: 35.00,
      currency: 'USD',
      negativeCarryover: true,
      productRates: {
        slots: 35,
        table_games: 30,
        live_casino: 25,
        sports_betting: 20,
      },
      deductions: {
        platformFeePercentage: 5,
        paymentProcessingPercentage: 2.5,
        jackpotContributionPercentage: 1,
        providerRoyaltyPercentage: 10,
        taxPercentage: 0,
        licensingFeePercentage: 0,
        bonusDeduction: true,
        chargebackDeduction: true,
      },
      highRollerExclusion: true,
      highRollerThreshold: 50000,
      terms: {
        minPayout: 100,
        minPayoutAmount: 100,
        paymentFrequency: 'monthly',
      },
      validFrom: new Date('2024-01-01'),
      isActive: true,
    },
  });
  console.log('Created Revenue Share deal for test user');

  // CPA Deal for affiliate1
  const dealCPA = await prisma.commissionDeal.create({
    data: {
      affiliateId: affiliate1.id,
      name: 'CPA - $100 per FTD',
      dealType: 'CPA',
      cpaAmount: 100.00,
      cpaQualifyingDeposit: 20,
      currency: 'USD',
      deductions: {
        platformFeePercentage: 5,
        paymentProcessingPercentage: 2.5,
        jackpotContributionPercentage: 1,
        providerRoyaltyPercentage: 10,
        taxPercentage: 0,
        licensingFeePercentage: 0,
        bonusDeduction: true,
        chargebackDeduction: true,
      },
      highRollerExclusion: true,
      highRollerThreshold: 50000,
      terms: {
        minPayoutAmount: 100,
        paymentFrequency: 'monthly',
      },
      validFrom: new Date('2024-03-01'),
      isActive: true,
    },
  });
  console.log('Created CPA deal for affiliate1');

  // Hybrid Deal for affiliate2
  const dealHybrid = await prisma.commissionDeal.create({
    data: {
      affiliateId: affiliate2.id,
      name: 'Hybrid - RevShare + CPA',
      dealType: 'HYBRID',
      revSharePercentage: 25.00,
      cpaAmount: 50.00,
      cpaQualifyingDeposit: 20,
      currency: 'EUR',
      negativeCarryover: true,
      hybridConfig: {
        revSharePercentage: 25,
        cpaAmount: 50,
        cpaQualifyingDeposit: 20,
      },
      deductions: {
        platformFeePercentage: 5,
        paymentProcessingPercentage: 2.5,
        jackpotContributionPercentage: 1,
        providerRoyaltyPercentage: 10,
        taxPercentage: 0,
        licensingFeePercentage: 0,
        bonusDeduction: true,
        chargebackDeduction: true,
      },
      highRollerExclusion: true,
      highRollerThreshold: 50000,
      terms: {
        minPayoutAmount: 100,
        paymentFrequency: 'monthly',
      },
      validFrom: new Date('2024-02-15'),
      isActive: true,
    },
  });
  console.log('Created Hybrid deal for affiliate2');

  // Turnover Deal for agent
  const dealTurnover = await prisma.commissionDeal.create({
    data: {
      affiliateId: agent1.id,
      name: 'Turnover Commission',
      dealType: 'TURNOVER',
      turnoverPercentage: 5.00,
      currency: 'USD',
      deductions: {
        platformFeePercentage: 5,
        paymentProcessingPercentage: 2.5,
        jackpotContributionPercentage: 1,
        providerRoyaltyPercentage: 10,
        taxPercentage: 0,
        licensingFeePercentage: 0,
        bonusDeduction: true,
        chargebackDeduction: true,
      },
      highRollerExclusion: true,
      highRollerThreshold: 50000,
      terms: {
        minPayoutAmount: 100,
        paymentFrequency: 'monthly',
      },
      validFrom: new Date('2024-02-01'),
      isActive: true,
    },
  });
  console.log('Created Turnover deal for agent');

  // Tiered Revenue Share Deal for master agent
  const dealTiered = await prisma.commissionDeal.create({
    data: {
      affiliateId: masterAgent.id,
      name: 'Tiered Revenue Share',
      dealType: 'REVENUE_SHARE',
      revSharePercentage: 25.00,
      currency: 'USD',
      tieredRates: [
        { minRevenue: 0, maxRevenue: 5000, percentage: 25 },
        { minRevenue: 5000, maxRevenue: 15000, percentage: 30 },
        { minRevenue: 15000, maxRevenue: 50000, percentage: 35 },
        { minRevenue: 50000, maxRevenue: null, percentage: 40 },
      ],
      negativeCarryover: true,
      deductions: {
        platformFeePercentage: 5,
        paymentProcessingPercentage: 2.5,
        jackpotContributionPercentage: 1,
        providerRoyaltyPercentage: 10,
        taxPercentage: 0,
        licensingFeePercentage: 0,
        bonusDeduction: true,
        chargebackDeduction: true,
      },
      highRollerExclusion: true,
      highRollerThreshold: 50000,
      terms: {
        minPayoutAmount: 100,
        paymentFrequency: 'monthly',
      },
      validFrom: new Date('2024-01-01'),
      isActive: true,
    },
  });
  console.log('Created Tiered Revenue Share deal for master agent');

  // ==========================================
  // AGENT CREDITS
  // ==========================================

  await prisma.agentCredit.create({
    data: {
      agentId: masterAgent.id,
      creditLimit: 50000.00,
      usedCredit: 12500.00,
      availableCredit: 37500.00,
      currency: 'USD',
      riskLevel: 'LOW',
      autoApproval: true,
      lastSettlement: new Date('2024-11-30'),
    },
  });
  console.log('Created agent credit for master agent');

  await prisma.agentCredit.create({
    data: {
      agentId: agent1.id,
      creditLimit: 10000.00,
      usedCredit: 3500.00,
      availableCredit: 6500.00,
      currency: 'USD',
      riskLevel: 'MEDIUM',
      autoApproval: false,
    },
  });
  console.log('Created agent credit for agent1');

  // ==========================================
  // CAMPAIGNS
  // ==========================================

  const campaign1 = await prisma.campaign.create({
    data: {
      affiliateId: testUser.id,
      name: 'Holiday Promotion 2024',
      description: 'Special holiday bonus campaign',
      startDate: new Date('2024-12-01'),
      endDate: new Date('2024-12-31'),
      budget: 10000.00,
      currency: 'USD',
      utmSource: 'google',
      utmMedium: 'cpc',
      utmCampaign: 'holiday2024',
      impressions: 50000,
      clicks: 2500,
      conversions: 125,
      revenue: 8750.00,
      isActive: true,
      metadata: { targetGeo: ['US', 'CA', 'UK'] },
    },
  });
  console.log('Created campaign for test user');

  const campaign2 = await prisma.campaign.create({
    data: {
      affiliateId: affiliate1.id,
      name: 'Black Friday 2024',
      description: 'Black Friday promotional campaign',
      startDate: new Date('2024-11-25'),
      endDate: new Date('2024-11-30'),
      budget: 5000.00,
      currency: 'USD',
      utmSource: 'facebook',
      utmMedium: 'social',
      utmCampaign: 'blackfriday2024',
      impressions: 25000,
      clicks: 1500,
      conversions: 75,
      revenue: 3750.00,
      isActive: false,
    },
  });
  console.log('Created Black Friday campaign');

  // ==========================================
  // TRACKING CLICKS
  // ==========================================

  const click1 = await prisma.trackingClick.create({
    data: {
      clickId: 'CLK-TEST-001',
      affiliateId: testUser.id,
      campaignId: campaign1.id,
      source: 'google',
      medium: 'cpc',
      term: 'online casino bonus',
      content: 'banner-728x90',
      ipAddress: '192.168.1.100',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      deviceFingerprint: 'fp_abc123',
      country: 'US',
      region: 'California',
      city: 'Los Angeles',
      referrer: 'https://google.com/search',
      landingPage: 'https://nexusgames.com/promo/holiday',
      converted: true,
      convertedAt: new Date('2024-12-02T14:30:00Z'),
    },
  });

  const click2 = await prisma.trackingClick.create({
    data: {
      clickId: 'CLK-TEST-002',
      affiliateId: testUser.id,
      campaignId: campaign1.id,
      source: 'google',
      medium: 'cpc',
      ipAddress: '192.168.1.101',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)',
      country: 'US',
      region: 'New York',
      city: 'New York',
      referrer: 'https://google.com',
      landingPage: 'https://nexusgames.com',
      converted: true,
      convertedAt: new Date('2024-12-03T10:15:00Z'),
    },
  });

  const click3 = await prisma.trackingClick.create({
    data: {
      clickId: 'CLK-AFF1-001',
      affiliateId: affiliate1.id,
      campaignId: campaign2.id,
      source: 'facebook',
      medium: 'social',
      ipAddress: '10.0.0.50',
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      country: 'UK',
      region: 'England',
      city: 'London',
      referrer: 'https://facebook.com',
      landingPage: 'https://nexusgames.com/blackfriday',
      converted: true,
      convertedAt: new Date('2024-11-26T16:45:00Z'),
    },
  });

  console.log('Created tracking clicks');

  // ==========================================
  // PLAYER ATTRIBUTIONS
  // ==========================================

  const player1 = await prisma.playerAttribution.create({
    data: {
      playerId: 'PLAYER-001',
      affiliateId: testUser.id,
      clickId: click1.clickId,
      attributionType: 'CLICK',
      registrationDate: new Date('2024-12-02T14:35:00Z'),
      firstDepositDate: new Date('2024-12-02T15:00:00Z'),
      firstDepositAmount: 250.00,
      attributionChain: [
        { affiliateId: masterAgent.id, level: 1, share: 10 },
        { affiliateId: testUser.id, level: 2, share: 90 },
      ],
      source: 'google',
      medium: 'cpc',
      campaign: 'holiday2024',
      tags: ['high_value', 'mobile'],
      metadata: { country: 'US', device: 'desktop' },
    },
  });

  const player2 = await prisma.playerAttribution.create({
    data: {
      playerId: 'PLAYER-002',
      affiliateId: testUser.id,
      clickId: click2.clickId,
      attributionType: 'CLICK',
      registrationDate: new Date('2024-12-03T10:20:00Z'),
      firstDepositDate: new Date('2024-12-03T11:00:00Z'),
      firstDepositAmount: 100.00,
      attributionChain: [
        { affiliateId: masterAgent.id, level: 1, share: 10 },
        { affiliateId: testUser.id, level: 2, share: 90 },
      ],
      source: 'google',
      medium: 'cpc',
    },
  });

  const player3 = await prisma.playerAttribution.create({
    data: {
      playerId: 'PLAYER-003',
      affiliateId: affiliate1.id,
      clickId: click3.clickId,
      attributionType: 'CLICK',
      registrationDate: new Date('2024-11-26T16:50:00Z'),
      firstDepositDate: new Date('2024-11-26T17:30:00Z'),
      firstDepositAmount: 500.00,
      attributionChain: [
        { affiliateId: masterAgent.id, level: 1, share: 5 },
        { affiliateId: agent1.id, level: 2, share: 10 },
        { affiliateId: affiliate1.id, level: 3, share: 85 },
      ],
      source: 'facebook',
      medium: 'social',
      campaign: 'blackfriday2024',
    },
  });

  const player4 = await prisma.playerAttribution.create({
    data: {
      playerId: 'PLAYER-004',
      affiliateId: affiliate2.id,
      attributionType: 'ORGANIC',
      registrationDate: new Date('2024-11-15T09:00:00Z'),
      firstDepositDate: new Date('2024-11-15T10:00:00Z'),
      firstDepositAmount: 1000.00,
      attributionChain: [
        { affiliateId: masterAgent.id, level: 1, share: 10 },
        { affiliateId: affiliate2.id, level: 2, share: 90 },
      ],
      tags: ['vip', 'high_roller'],
    },
  });

  console.log('Created player attributions');

  // ==========================================
  // PLAYER ACTIVITIES
  // ==========================================

  await prisma.playerActivity.create({
    data: {
      playerId: player1.playerId,
      affiliateId: testUser.id,
      period: '2024-12',
      totalBets: 5000.00,
      totalWins: 4200.00,
      netRevenue: 800.00,
      betCount: 250,
    },
  });

  await prisma.playerActivity.create({
    data: {
      playerId: player2.playerId,
      affiliateId: testUser.id,
      period: '2024-12',
      totalBets: 1500.00,
      totalWins: 1200.00,
      netRevenue: 300.00,
      betCount: 75,
    },
  });

  await prisma.playerActivity.create({
    data: {
      playerId: player3.playerId,
      affiliateId: affiliate1.id,
      period: '2024-11',
      totalBets: 10000.00,
      totalWins: 8500.00,
      netRevenue: 1500.00,
      betCount: 500,
    },
  });

  await prisma.playerActivity.create({
    data: {
      playerId: player4.playerId,
      affiliateId: affiliate2.id,
      period: '2024-11',
      totalBets: 25000.00,
      totalWins: 22000.00,
      netRevenue: 3000.00,
      betCount: 1000,
    },
  });

  console.log('Created player activities');

  // ==========================================
  // COMMISSIONS (Various Statuses)
  // ==========================================

  // Pending commission for test user
  await prisma.commission.create({
    data: {
      affiliateId: testUser.id,
      playerId: player1.playerId,
      calculationDate: new Date('2024-12-01'),
      period: '2024-12',
      commissionType: 'REVENUE_SHARE',
      grossRevenue: 800.00,
      netRevenue: 740.00,
      deductions: 60.00,
      commissionRate: 35.00,
      commissionAmount: 259.00,
      currency: 'USD',
      status: 'PENDING',
      productBreakdown: {
        slots: { revenue: 500, commission: 175 },
        table_games: { revenue: 200, commission: 60 },
        live_casino: { revenue: 100, commission: 24 },
      },
      notes: 'December 2024 - Week 1',
    },
  });

  // Approved commission for test user
  await prisma.commission.create({
    data: {
      affiliateId: testUser.id,
      playerId: player2.playerId,
      calculationDate: new Date('2024-11-30'),
      period: '2024-11',
      commissionType: 'REVENUE_SHARE',
      grossRevenue: 1200.00,
      netRevenue: 1100.00,
      deductions: 100.00,
      commissionRate: 35.00,
      commissionAmount: 385.00,
      currency: 'USD',
      status: 'APPROVED',
      productBreakdown: {
        slots: { revenue: 800, commission: 280 },
        sports_betting: { revenue: 400, commission: 105 },
      },
    },
  });

  // Paid commission for affiliate1
  await prisma.commission.create({
    data: {
      affiliateId: affiliate1.id,
      playerId: player3.playerId,
      calculationDate: new Date('2024-11-30'),
      period: '2024-11',
      commissionType: 'CPA',
      grossRevenue: 1500.00,
      netRevenue: 1500.00,
      deductions: 0,
      commissionRate: 100.00,
      commissionAmount: 100.00,
      currency: 'USD',
      status: 'PAID',
      paidAt: new Date('2024-12-01'),
      productBreakdown: { cpa: { count: 1, amount: 100 } },
    },
  });

  // Commission for affiliate2 (Hybrid)
  await prisma.commission.create({
    data: {
      affiliateId: affiliate2.id,
      playerId: player4.playerId,
      calculationDate: new Date('2024-11-30'),
      period: '2024-11',
      commissionType: 'HYBRID',
      grossRevenue: 3000.00,
      netRevenue: 2800.00,
      deductions: 200.00,
      commissionRate: 25.00,
      commissionAmount: 750.00, // 700 revshare + 50 CPA
      currency: 'EUR',
      status: 'APPROVED',
      productBreakdown: {
        revShare: { revenue: 2800, commission: 700 },
        cpa: { count: 1, amount: 50 },
      },
    },
  });

  console.log('Created commissions');

  // ==========================================
  // PAYMENTS (Various Statuses)
  // ==========================================

  // Completed payment
  await prisma.payment.create({
    data: {
      affiliateId: testUser.id,
      amount: 1500.00,
      currency: 'USD',
      paymentMethod: 'BANK_TRANSFER',
      status: 'COMPLETED',
      periodStart: new Date('2024-10-01'),
      periodEnd: new Date('2024-10-31'),
      accountDetails: {
        bankName: 'Chase Bank',
        accountNumber: '****4567',
        routingNumber: '021000021',
        accountHolder: 'Test Affiliate Company',
      },
      transactionId: 'TXN-2024-10-001',
      processingFee: 25.00,
      netAmount: 1475.00,
      processedAt: new Date('2024-11-05T10:00:00Z'),
      completedAt: new Date('2024-11-07T14:30:00Z'),
      notes: 'October 2024 commission payout',
    },
  });

  // Pending payment
  await prisma.payment.create({
    data: {
      affiliateId: testUser.id,
      amount: 385.00,
      currency: 'USD',
      paymentMethod: 'BANK_TRANSFER',
      status: 'PENDING',
      periodStart: new Date('2024-11-01'),
      periodEnd: new Date('2024-11-30'),
      accountDetails: {
        bankName: 'Chase Bank',
        accountNumber: '****4567',
        routingNumber: '021000021',
      },
      processingFee: 15.00,
      netAmount: 370.00,
      notes: 'November 2024 commission payout - awaiting approval',
    },
  });

  // Processing payment for affiliate1
  await prisma.payment.create({
    data: {
      affiliateId: affiliate1.id,
      amount: 700.00,
      currency: 'USD',
      paymentMethod: 'PAYPAL',
      status: 'PROCESSING',
      periodStart: new Date('2024-11-01'),
      periodEnd: new Date('2024-11-30'),
      accountDetails: {
        paypalEmail: 'payments@casinopromoters.com',
      },
      processingFee: 21.00,
      netAmount: 679.00,
      processedAt: new Date('2024-12-02T09:00:00Z'),
    },
  });

  // Completed payment for affiliate2 (EUR)
  await prisma.payment.create({
    data: {
      affiliateId: affiliate2.id,
      amount: 750.00,
      currency: 'EUR',
      paymentMethod: 'WIRE',
      status: 'COMPLETED',
      periodStart: new Date('2024-11-01'),
      periodEnd: new Date('2024-11-30'),
      accountDetails: {
        bankName: 'Barclays',
        iban: 'GB82****1234',
        swift: 'BARCGB22',
      },
      transactionId: 'WIRE-2024-11-002',
      processingFee: 35.00,
      netAmount: 715.00,
      processedAt: new Date('2024-12-01T11:00:00Z'),
      completedAt: new Date('2024-12-03T16:00:00Z'),
    },
  });

  console.log('Created payments');

  // ==========================================
  // MARKETING MATERIALS
  // ==========================================

  // Banners
  await prisma.marketingMaterial.create({
    data: {
      affiliateId: null, // Global material
      type: 'BANNER',
      name: 'Welcome Bonus 728x90',
      description: 'Standard leaderboard banner for welcome bonus promotion',
      trackingUrl: `https://nexusgames.com/track?ref=${testUser.code}&banner=welcome-728`,
      embedCode: `<a href="https://nexusgames.com/track?ref=${testUser.code}"><img src="https://cdn.nexusgames.com/banners/welcome-728x90.jpg" width="728" height="90" alt="Welcome Bonus"/></a>`,
      imageUrl: 'https://cdn.nexusgames.com/banners/welcome-728x90.jpg',
      width: 728,
      height: 90,
      impressions: 15000,
      clicks: 450,
      conversions: 22,
      performanceStats: { ctr: 3.0, conversionRate: 4.9 },
      isActive: true,
    },
  });

  await prisma.marketingMaterial.create({
    data: {
      affiliateId: null,
      type: 'BANNER',
      name: 'Holiday Promo 300x250',
      description: 'Medium rectangle banner for holiday promotions',
      trackingUrl: `https://nexusgames.com/track?ref=${testUser.code}&banner=holiday-300`,
      embedCode: `<a href="https://nexusgames.com/track?ref=${testUser.code}"><img src="https://cdn.nexusgames.com/banners/holiday-300x250.jpg" width="300" height="250" alt="Holiday Promo"/></a>`,
      imageUrl: 'https://cdn.nexusgames.com/banners/holiday-300x250.jpg',
      width: 300,
      height: 250,
      impressions: 25000,
      clicks: 1000,
      conversions: 50,
      performanceStats: { ctr: 4.0, conversionRate: 5.0 },
      isActive: true,
    },
  });

  await prisma.marketingMaterial.create({
    data: {
      affiliateId: null,
      type: 'BANNER',
      name: 'Sports Betting 160x600',
      description: 'Skyscraper banner for sports betting',
      trackingUrl: `https://nexusgames.com/track?ref=${testUser.code}&banner=sports-160`,
      imageUrl: 'https://cdn.nexusgames.com/banners/sports-160x600.jpg',
      width: 160,
      height: 600,
      impressions: 8000,
      clicks: 200,
      conversions: 10,
      isActive: true,
    },
  });

  // Landing Pages
  await prisma.marketingMaterial.create({
    data: {
      affiliateId: null,
      type: 'LANDING_PAGE',
      name: 'VIP Welcome Page',
      description: 'High-converting landing page for VIP players',
      trackingUrl: `https://nexusgames.com/vip?ref=${testUser.code}`,
      impressions: 5000,
      clicks: 5000,
      conversions: 250,
      performanceStats: { conversionRate: 5.0, avgTimeOnPage: 120 },
      isActive: true,
    },
  });

  await prisma.marketingMaterial.create({
    data: {
      affiliateId: null,
      type: 'LANDING_PAGE',
      name: 'Slots Paradise',
      description: 'Dedicated slots landing page with game previews',
      trackingUrl: `https://nexusgames.com/slots?ref=${testUser.code}`,
      impressions: 12000,
      clicks: 12000,
      conversions: 480,
      isActive: true,
    },
  });

  // Email Template
  await prisma.marketingMaterial.create({
    data: {
      affiliateId: null,
      type: 'EMAIL_TEMPLATE',
      name: 'Welcome Email Template',
      description: 'HTML email template for welcoming new signups',
      trackingUrl: `https://nexusgames.com/email-track?ref=${testUser.code}`,
      isActive: true,
    },
  });

  // Social Media
  await prisma.marketingMaterial.create({
    data: {
      affiliateId: null,
      type: 'SOCIAL_MEDIA',
      name: 'Instagram Story Template',
      description: '1080x1920 template for Instagram stories',
      trackingUrl: `https://nexusgames.com/track?ref=${testUser.code}&source=instagram`,
      imageUrl: 'https://cdn.nexusgames.com/social/ig-story-template.jpg',
      width: 1080,
      height: 1920,
      isActive: true,
    },
  });

  console.log('Created marketing materials');

  // ==========================================
  // MESSAGES & NOTIFICATIONS
  // ==========================================

  await prisma.message.create({
    data: {
      senderId: null, // System message
      recipientId: testUser.id,
      subject: 'Welcome to the Affiliate Program!',
      body: 'Congratulations on joining our affiliate program. Your account has been approved and you can now start promoting our platform. Check out the Marketing Materials section for banners and tracking links.',
      isRead: true,
      readAt: new Date('2024-01-02'),
    },
  });

  await prisma.message.create({
    data: {
      senderId: null,
      recipientId: testUser.id,
      subject: 'November 2024 Commission Statement',
      body: 'Your commission statement for November 2024 is now available. Total earned: $385.00. Payment will be processed within 5 business days.',
      isRead: false,
    },
  });

  await prisma.notification.create({
    data: {
      affiliateId: testUser.id,
      type: 'PAYMENT',
      title: 'Payment Completed',
      message: 'Your payment of $1,475.00 has been successfully processed and sent to your bank account.',
      isRead: true,
      readAt: new Date('2024-11-08'),
      data: { paymentId: 'TXN-2024-10-001', amount: 1475 },
    },
  });

  await prisma.notification.create({
    data: {
      affiliateId: testUser.id,
      type: 'COMMISSION',
      title: 'New Commission Earned',
      message: 'You earned $259.00 in commissions from player PLAYER-001.',
      isRead: false,
      data: { playerId: 'PLAYER-001', amount: 259 },
    },
  });

  await prisma.notification.create({
    data: {
      affiliateId: testUser.id,
      type: 'SYSTEM',
      title: 'New Marketing Materials Available',
      message: 'We have added new holiday-themed banners to the Marketing Materials section.',
      isRead: false,
    },
  });

  console.log('Created messages and notifications');

  // ==========================================
  // AUDIT LOGS
  // ==========================================

  await prisma.auditLog.create({
    data: {
      entityType: 'Affiliate',
      entityId: testUser.id,
      action: 'LOGIN',
      userId: testUser.id,
      ipAddress: '192.168.1.100',
      userAgent: 'Mozilla/5.0',
    },
  });

  await prisma.auditLog.create({
    data: {
      entityType: 'CommissionDeal',
      entityId: dealRevShare.id,
      action: 'CREATE',
      userId: 'SYSTEM',
      after: { dealType: 'REVENUE_SHARE', percentage: 35 },
    },
  });

  console.log('Created audit logs');

  // ==========================================
  // SUMMARY
  // ==========================================

  console.log('\n========================================');
  console.log('SEED COMPLETED SUCCESSFULLY!');
  console.log('========================================');
  console.log('\nTest Credentials:');
  console.log('  Email: test@test.com');
  console.log('  Password: Test@123');
  console.log('  Affiliate Code: AFFTEST01');
  console.log('\nHierarchy Created:');
  console.log('  MASTER001 (Master Agent)');
  console.log('    ├── AFFTEST01 (Test User - Affiliate)');
  console.log('    ├── AGENT001 (Agent)');
  console.log('    │   └── AFF001 (Affiliate)');
  console.log('    │       └── SUBAFF001 (Sub-Affiliate)');
  console.log('    └── AFF002 (Affiliate)');
  console.log('\nDeal Types Created:');
  console.log('  - Revenue Share (test user, master agent)');
  console.log('  - CPA (affiliate1)');
  console.log('  - Hybrid (affiliate2)');
  console.log('  - Turnover (agent1)');
  console.log('\nData Summary:');
  console.log('  - 6 Affiliates');
  console.log('  - 5 Commission Deals');
  console.log('  - 2 Agent Credits');
  console.log('  - 2 Campaigns');
  console.log('  - 3 Tracking Clicks');
  console.log('  - 4 Players');
  console.log('  - 4 Player Activities');
  console.log('  - 4 Commissions');
  console.log('  - 4 Payments');
  console.log('  - 7 Marketing Materials');
  console.log('  - 2 Messages');
  console.log('  - 3 Notifications');
  console.log('========================================\n');
}

main()
  .catch((e) => {
    console.error('Error seeding database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
