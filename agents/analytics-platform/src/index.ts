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
    message: 'Analytics Platform API - Coming Soon',
    version: '1.0.0'
  });
});

app.listen(PORT, () => {
  console.log(`Analytics Platform service running on port ${PORT}`);
});
