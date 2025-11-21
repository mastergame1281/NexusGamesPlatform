import express from 'express';
import cors from 'cors';

const app = express();
const PORT = process.env.PORT || 8008;

app.use(cors());
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'compliance-engine',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/v1/compliance', (req, res) => {
  res.json({
    message: 'Compliance Engine API - Coming Soon',
    version: '1.0.0'
  });
});

app.listen(PORT, () => {
  console.log(`Compliance Engine service running on port ${PORT}`);
});
