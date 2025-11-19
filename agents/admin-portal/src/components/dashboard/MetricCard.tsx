import type { FC } from 'react';
import { Card, CardContent, Typography, Box } from '@mui/material';
import { TrendingUp, TrendingDown } from '@mui/icons-material';

interface MetricCardProps {
  title: string;
  value: string | number;
  icon: React.ReactElement;
  trend?: number;
  color?: string;
}

const MetricCard: FC<MetricCardProps> = ({ title, value, icon, trend, color = '#1976d2' }) => {
  const isPositive = trend && trend > 0;
  const isNegative = trend && trend < 0;

  return (
    <Card sx={{ height: '100%', position: 'relative', overflow: 'visible' }}>
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Box>
            <Typography color="textSecondary" gutterBottom variant="overline">
              {title}
            </Typography>
            <Typography variant="h4" component="div" sx={{ fontWeight: 'bold', mb: 1 }}>
              {value}
            </Typography>
            {trend !== undefined && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                {isPositive && <TrendingUp sx={{ color: 'success.main', fontSize: 20 }} />}
                {isNegative && <TrendingDown sx={{ color: 'error.main', fontSize: 20 }} />}
                <Typography
                  variant="body2"
                  sx={{
                    color: isPositive ? 'success.main' : isNegative ? 'error.main' : 'text.secondary',
                    fontWeight: 'medium',
                  }}
                >
                  {isPositive && '+'}{trend}%
                </Typography>
              </Box>
            )}
          </Box>
          <Box
            sx={{
              bgcolor: color,
              borderRadius: 2,
              p: 1.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
            }}
          >
            {icon}
          </Box>
        </Box>
      </CardContent>
    </Card>
  );
};

export default MetricCard;
