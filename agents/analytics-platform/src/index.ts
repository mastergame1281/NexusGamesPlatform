import express from 'express';
import cors from 'cors';

const app = express();
const PORT = process.env.PORT || 8009;

app.use(cors());
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'analytics-platform',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/v1/analytics', (req, res) => {
  res.json({
    message: 'Analytics Platform API',
    version: '1.0.0',
    endpoints: ['/revenue', '/players', '/games', '/bonuses']
  });
});

// ==================== Revenue Analytics ====================
app.get('/revenue', (req, res) => {
  const { startDate, endDate, currency } = req.query;

  // Mock data - replace with actual analytics queries
  res.json({
    period: { startDate, endDate },
    currency: currency || 'USD',
    summary: {
      totalDeposits: 0,
      totalWithdrawals: 0,
      netRevenue: 0,
      ggr: 0, // Gross Gaming Revenue
      ngr: 0, // Net Gaming Revenue
    },
    daily: [],
    byPaymentMethod: [],
    byPlayerSegment: []
  });
});

// ==================== Player Analytics ====================
app.get('/players', (req, res) => {
  const { startDate, endDate } = req.query;

  res.json({
    period: { startDate, endDate },
    summary: {
      totalPlayers: 0,
      newRegistrations: 0,
      activePlayerCount: 0,
      ftdCount: 0, // First Time Depositors
      churnRate: 0,
    },
    daily: [],
    byCountry: [],
    byAcquisitionChannel: []
  });
});

// ==================== Game Analytics ====================
app.get('/games', (req, res) => {
  const { startDate, endDate } = req.query;

  res.json({
    period: { startDate, endDate },
    summary: {
      totalSessions: 0,
      totalBets: 0,
      totalWins: 0,
      totalGgr: 0,
      uniquePlayers: 0,
    },
    topGames: [],
    byProvider: [],
    byCategory: []
  });
});

// ==================== Bonus Analytics ====================
app.get('/bonuses', (req, res) => {
  const { startDate, endDate } = req.query;

  res.json({
    period: { startDate, endDate },
    summary: {
      totalBonusesAwarded: 0,
      totalBonusValue: 0,
      bonusConversionRate: 0,
      wageringCompletion: 0,
    },
    byCampaign: [],
    byType: []
  });
});

app.listen(PORT, () => {
  console.log(`Analytics Platform service running on port ${PORT}`);
});
