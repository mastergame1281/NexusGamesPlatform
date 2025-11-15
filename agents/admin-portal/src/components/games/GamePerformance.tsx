import type { FC } from 'react';
import { Card, CardContent, Typography, Box } from '@mui/material';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

const data = [
  { game: 'Mega Fortune', revenue: 12500, bets: 3400 },
  { game: 'Blackjack Pro', revenue: 9800, bets: 2800 },
  { game: 'Lightning Roulette', revenue: 15300, bets: 4200 },
  { game: 'Starburst', revenue: 8900, bets: 2100 },
  { game: 'Book of Dead', revenue: 7200, bets: 1900 },
];

const GamePerformance: FC = () => {
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Top Performing Games
        </Typography>
        <Box sx={{ width: '100%', height: 300, mt: 2 }}>
          <ResponsiveContainer>
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="game" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="revenue" fill="#1976d2" name="Revenue ($)" />
              <Bar dataKey="bets" fill="#2e7d32" name="Bets" />
            </BarChart>
          </ResponsiveContainer>
        </Box>
      </CardContent>
    </Card>
  );
};

export default GamePerformance;
