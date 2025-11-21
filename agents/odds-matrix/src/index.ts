import express from 'express';
import cors from 'cors';

const app = express();
const PORT = process.env.PORT || 8003;

app.use(cors());
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'odds-matrix',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/v1/odds', (req, res) => {
  res.json({
    message: 'Odds Matrix API - Coming Soon',
    version: '1.0.0'
  });
});

app.listen(PORT, () => {
  console.log(`Odds Matrix service running on port ${PORT}`);
});
