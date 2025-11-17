import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting seed...');

  // Create master affiliate
  const masterAffiliate = await prisma.affiliate.create({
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
      defaultCurrency: 'USD',
      timezone: 'UTC',
      language: 'en',
      activatedAt: new Date('2024-01-01'),
    },
  });

  console.log('Created master affiliate:', masterAffiliate.code);

  // Create sub-affiliate 1
  const affiliate1 = await prisma.affiliate.create({
    data: {
      code: 'AFF001',
      type: 'AFFILIATE',
      parentId: masterAffiliate.id,
      companyName: 'Casino Promoters Inc',
      contactEmail: 'contact@casinopromoters.com',
      contactPhone: '+1-555-0101',
      website: 'https://casinopromoters.com',
      status: 'ACTIVE',
      tierLevel: 2,
      kycStatus: 'APPROVED',
      defaultCurrency: 'USD',
      timezone: 'America/New_York',
      language: 'en',
      activatedAt: new Date('2024-01-15'),
    },
  });

  console.log('Created affiliate 1:', affiliate1.code);

  // Create sub-affiliate 2
  const affiliate2 = await prisma.affiliate.create({
    data: {
      code: 'AFF002',
      type: 'AFFILIATE',
      parentId: masterAffiliate.id,
      companyName: 'Vegas Online Marketing',
      contactEmail: 'info@vegasonline.com',
      contactPhone: '+1-555-0102',
      website: 'https://vegasonline.com',
      status: 'ACTIVE',
      tierLevel: 2,
      kycStatus: 'APPROVED',
      defaultCurrency: 'EUR',
      timezone: 'Europe/London',
      language: 'en',
      activatedAt: new Date('2024-02-01'),
    },
  });

  console.log('Created affiliate 2:', affiliate2.code);

  // Create agent under affiliate 1
  const agent1 = await prisma.affiliate.create({
    data: {
      code: 'AGENT001',
      type: 'AGENT',
      parentId: affiliate1.id,
      companyName: 'High Roller Networks',
      contactEmail: 'agent@highroller.com',
      status: 'ACTIVE',
      tierLevel: 3,
      kycStatus: 'PENDING',
      defaultCurrency: 'USD',
      activatedAt: new Date('2024-03-01'),
    },
  });

  console.log('Created agent 1:', agent1.code);

  // Create commission deals
  const deal1 = await prisma.commissionDeal.create({
    data: {
      affiliateId: affiliate1.id,
      name: 'Standard Revenue Share Deal',
      dealType: 'REVENUE_SHARE',
      revSharePercentage: 35.0,
      currency: 'USD',
      negativeCarryover: true,
      isActive: true,
      startDate: new Date('2024-01-15'),
    },
  });

  console.log('Created deal 1 for', affiliate1.code);

  const deal2 = await prisma.commissionDeal.create({
    data: {
      affiliateId: affiliate2.id,
      name: 'Hybrid Deal - RevShare + CPA',
      dealType: 'HYBRID',
      revSharePercentage: 25.0,
      cpaAmount: 150.0,
      currency: 'EUR',
      hybridConfig: {
        minRevShare: 25,
        maxRevShare: 40,
        cpaPerNewPlayer: 150,
      },
      isActive: true,
      startDate: new Date('2024-02-01'),
    },
  });

  console.log('Created deal 2 for', affiliate2.code);

  const deal3 = await prisma.commissionDeal.create({
    data: {
      affiliateId: agent1.id,
      name: 'Agent CPA Deal',
      dealType: 'CPA',
      cpaAmount: 100.0,
      currency: 'USD',
      isActive: true,
      startDate: new Date('2024-03-01'),
    },
  });

  console.log('Created deal 3 for', agent1.code);

  // Create agent credit for master
  await prisma.agentCredit.create({
    data: {
      affiliateId: masterAffiliate.id,
      creditBalance: 10000.0,
      currency: 'USD',
    },
  });

  console.log('Created agent credit for master');

  // Create tracking clicks
  const click1 = await prisma.trackingClick.create({
    data: {
      affiliateId: affiliate1.id,
      trackingCode: `${affiliate1.code}_TRACK001`,
      clickId: 'CLK001',
      ipAddress: '192.168.1.100',
      userAgent: 'Mozilla/5.0',
      referrer: 'https://google.com',
      landingUrl: 'https://nexusgames.com',
      country: 'US',
      device: 'desktop',
      clickedAt: new Date('2024-11-01T10:00:00Z'),
    },
  });

  const click2 = await prisma.trackingClick.create({
    data: {
      affiliateId: affiliate2.id,
      trackingCode: `${affiliate2.code}_TRACK001`,
      clickId: 'CLK002',
      ipAddress: '192.168.1.101',
      userAgent: 'Mozilla/5.0 (iPhone)',
      referrer: 'https://facebook.com',
      landingUrl: 'https://nexusgames.com',
      country: 'UK',
      device: 'mobile',
      clickedAt: new Date('2024-11-02T14:30:00Z'),
    },
  });

  console.log('Created tracking clicks');

  // Create player attributions
  const player1 = await prisma.playerAttribution.create({
    data: {
      playerId: 'PLAYER001',
      affiliateId: affiliate1.id,
      clickId: click1.clickId,
      attributionChain: [
        { affiliateId: masterAffiliate.id, tier: 1 },
        { affiliateId: affiliate1.id, tier: 2 },
      ],
      registrationDate: new Date('2024-11-01T11:00:00Z'),
      firstDepositDate: new Date('2024-11-01T12:00:00Z'),
      firstDepositAmount: 500.0,
    },
  });

  const player2 = await prisma.playerAttribution.create({
    data: {
      playerId: 'PLAYER002',
      affiliateId: affiliate2.id,
      clickId: click2.clickId,
      attributionChain: [
        { affiliateId: masterAffiliate.id, tier: 1 },
        { affiliateId: affiliate2.id, tier: 2 },
      ],
      registrationDate: new Date('2024-11-02T15:00:00Z'),
      firstDepositDate: new Date('2024-11-03T10:00:00Z'),
      firstDepositAmount: 1000.0,
    },
  });

  console.log('Created player attributions');

  // Create commissions
  const commission1 = await prisma.commission.create({
    data: {
      affiliateId: affiliate1.id,
      playerId: player1.playerId,
      calculationDate: new Date('2024-11-15'),
      period: '2024-11',
      commissionType: 'REVENUE_SHARE',
      grossRevenue: 2500.0,
      netRevenue: 2000.0,
      commissionRate: 35.0,
      commissionAmount: 700.0,
      currency: 'USD',
      status: 'APPROVED',
      productBreakdown: {
        slots: 1500,
        table_games: 500,
      },
    },
  });

  const commission2 = await prisma.commission.create({
    data: {
      affiliateId: affiliate2.id,
      playerId: player2.playerId,
      calculationDate: new Date('2024-11-15'),
      period: '2024-11',
      commissionType: 'HYBRID',
      grossRevenue: 3000.0,
      netRevenue: 2400.0,
      commissionRate: 25.0,
      commissionAmount: 750.0, // 600 RevShare + 150 CPA
      currency: 'EUR',
      status: 'APPROVED',
      productBreakdown: {
        slots: 2000,
        live_casino: 400,
      },
    },
  });

  console.log('Created commissions');

  // Create payment for affiliate 1
  const payment1 = await prisma.payment.create({
    data: {
      affiliateId: affiliate1.id,
      amount: 700.0,
      currency: 'USD',
      paymentMethod: 'BANK_TRANSFER',
      periodStart: new Date('2024-11-01'),
      periodEnd: new Date('2024-11-30'),
      accountDetails: {
        bankName: 'First National Bank',
        accountNumber: '****1234',
        routingNumber: '123456789',
      },
      processingFee: 14.0,
      netAmount: 686.0,
      status: 'COMPLETED',
      processedAt: new Date('2024-12-05'),
      completedAt: new Date('2024-12-06'),
      transactionId: 'TXN001',
    },
  });

  console.log('Created payment for affiliate 1');

  // Create marketing materials
  await prisma.marketingMaterial.create({
    data: {
      affiliateId: affiliate1.id,
      name: 'Welcome Banner 728x90',
      type: 'BANNER',
      assetUrl: 'https://cdn.nexusgames.com/banners/welcome-728x90.jpg',
      thumbnailUrl: 'https://cdn.nexusgames.com/banners/welcome-728x90-thumb.jpg',
      dimensions: '728x90',
      language: 'en',
      isActive: true,
      tags: ['welcome', 'bonus', 'casino'],
    },
  });

  await prisma.marketingMaterial.create({
    data: {
      affiliateId: affiliate2.id,
      name: 'VIP Landing Page',
      type: 'LANDING_PAGE',
      assetUrl: 'https://nexusgames.com/landing/vip',
      language: 'en',
      isActive: true,
      tags: ['vip', 'high-roller', 'exclusive'],
    },
  });

  console.log('Created marketing materials');

  // Create campaigns
  await prisma.campaign.create({
    data: {
      affiliateId: affiliate1.id,
      name: 'Black Friday 2024',
      description: 'Special Black Friday promotion',
      startDate: new Date('2024-11-25'),
      endDate: new Date('2024-11-30'),
      budget: 5000.0,
      currency: 'USD',
      targetMetrics: {
        targetClicks: 10000,
        targetRegistrations: 500,
        targetDeposits: 200,
      },
      isActive: true,
    },
  });

  console.log('Created campaign');

  console.log('Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('Error seeding database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
