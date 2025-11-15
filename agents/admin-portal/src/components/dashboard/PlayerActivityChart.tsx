import type { FC } from 'react';
import { Card, CardContent, Typography, Box } from '@mui/material';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

const data = [
  { hour: '00:00', players: 120 },
  { hour: '03:00', players: 80 },
  { hour: '06:00', players: 50 },
  { hour: '09:00', players: 200 },
  { hour: '12:00', players: 450 },
  { hour: '15:00', players: 380 },
  { hour: '18:00', players: 620 },
  { hour: '21:00', players: 890 },
];

const PlayerActivityChart: FC = () => {
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Player Activity (24h)
        </Typography>
        <Box sx={{ width: '100%', height: 300, mt: 2 }}>
          <ResponsiveContainer>
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="hour" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="players" fill="#1976d2" />
            </BarChart>
          </ResponsiveContainer>
        </Box>
      </CardContent>
    </Card>
  );
};

export default PlayerActivityChart;
