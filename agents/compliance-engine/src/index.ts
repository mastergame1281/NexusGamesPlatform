import express from 'express';
import cors from 'cors';

const app = express();
const PORT = process.env.PORT || 8008;

app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'compliance-engine',
    timestamp: new Date().toISOString()
  });
});

// Base compliance endpoint
app.get('/api/v1/compliance', (req, res) => {
  res.json({
    message: 'Compliance Engine API',
    version: '1.0.0',
    endpoints: ['/aml/alerts', '/responsible-gaming/alerts', '/responsible-gaming/limits']
  });
});

// ==================== AML Alerts ====================

// Get AML alerts with filters
app.get('/aml/alerts', (req, res) => {
  const { status, severity, page = '1', limit = '20' } = req.query;

  // Mock response - replace with actual DB query
  res.json({
    data: [],
    pagination: {
      page: parseInt(page as string),
      limit: parseInt(limit as string),
      total: 0,
      totalPages: 0
    },
    filters: { status, severity }
  });
});

// Get single AML alert
app.get('/aml/alerts/:id', (req, res) => {
  const { id } = req.params;
  res.json({
    id,
    playerId: '',
    alertType: 'SUSPICIOUS_ACTIVITY',
    severity: 'MEDIUM',
    status: 'OPEN',
    details: {},
    createdAt: new Date().toISOString()
  });
});

// Update AML alert status
app.put('/aml/alerts/:id/status', (req, res) => {
  const { id } = req.params;
  const { status, notes } = req.body;

  if (!['REVIEWED', 'ESCALATED', 'DISMISSED'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  res.json({
    id,
    status,
    reviewNotes: notes,
    updatedAt: new Date().toISOString()
  });
});

// ==================== Responsible Gaming ====================

// Get RG alerts
app.get('/responsible-gaming/alerts', (req, res) => {
  const { playerId, type, page = '1', limit = '20' } = req.query;

  res.json({
    data: [],
    pagination: {
      page: parseInt(page as string),
      limit: parseInt(limit as string),
      total: 0,
      totalPages: 0
    },
    filters: { playerId, type }
  });
});

// Get player RG limits
app.get('/responsible-gaming/limits/:playerId', (req, res) => {
  const { playerId } = req.params;

  res.json({
    playerId,
    dailyDeposit: null,
    weeklyDeposit: null,
    monthlyDeposit: null,
    dailyLoss: null,
    weeklyLoss: null,
    monthlyLoss: null,
    sessionTimeMinutes: null,
    coolingOffUntil: null,
    selfExcludedUntil: null,
    updatedAt: null
  });
});

// Update player RG limits
app.put('/responsible-gaming/limits/:playerId', (req, res) => {
  const { playerId } = req.params;
  const limits = req.body;

  res.json({
    playerId,
    ...limits,
    updatedAt: new Date().toISOString()
  });
});

// Self-exclusion
app.post('/responsible-gaming/self-exclude/:playerId', (req, res) => {
  const { playerId } = req.params;
  const { duration, reason } = req.body;

  const excludedUntil = new Date();
  excludedUntil.setDate(excludedUntil.getDate() + (duration || 30));

  res.json({
    playerId,
    selfExcludedUntil: excludedUntil.toISOString(),
    reason,
    createdAt: new Date().toISOString()
  });
});

// Cooling off period
app.post('/responsible-gaming/cooling-off/:playerId', (req, res) => {
  const { playerId } = req.params;
  const { hours = 24 } = req.body;

  const coolingOffUntil = new Date();
  coolingOffUntil.setHours(coolingOffUntil.getHours() + hours);

  res.json({
    playerId,
    coolingOffUntil: coolingOffUntil.toISOString(),
    createdAt: new Date().toISOString()
  });
});

app.listen(PORT, () => {
  console.log(`Compliance Engine service running on port ${PORT}`);
});
