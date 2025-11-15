import type { FC } from 'react';
import { Grid, Typography } from '@mui/material';
import { Box } from '@mui/system';
import {
  People as PeopleIcon,
  AccountBalance as BalanceIcon,
  TrendingUp as BetsIcon,
  Receipt as TransactionsIcon,
} from '@mui/icons-material';
import MetricCard from '../components/dashboard/MetricCard';
import RevenueChart from '../components/dashboard/RevenueChart';
import PlayerActivityChart from '../components/dashboard/PlayerActivityChart';
import RecentTransactions from '../components/dashboard/RecentTransactions';

const DashboardPage: FC = () => {
  return (
    <Box>
      <Typography variant="h4" gutterBottom sx={{ mb: 3 }}>
        Dashboard
      </Typography>
      <Grid container spacing={3}>
        <Grid item xs={12} md={6} lg={3}>
          <MetricCard
            title="Active Players"
            value="1,234"
            icon={<PeopleIcon />}
            trend={12.5}
            color="#1976d2"
          />
        </Grid>
        <Grid item xs={12} md={6} lg={3}>
          <MetricCard
            title="Total Balance"
            value="$50,234"
            icon={<BalanceIcon />}
            trend={8.3}
            color="#2e7d32"
          />
        </Grid>
        <Grid item xs={12} md={6} lg={3}>
          <MetricCard
            title="Live Bets"
            value="567"
            icon={<BetsIcon />}
            trend={-3.2}
            color="#ed6c02"
          />
        </Grid>
        <Grid item xs={12} md={6} lg={3}>
          <MetricCard
            title="Transactions/Hour"
            value="89"
            icon={<TransactionsIcon />}
            trend={5.7}
            color="#9c27b0"
          />
        </Grid>

        <Grid item xs={12} lg={8}>
          <RevenueChart />
        </Grid>
        <Grid item xs={12} lg={4}>
          <PlayerActivityChart />
        </Grid>

        <Grid item xs={12}>
          <RecentTransactions />
        </Grid>
      </Grid>
    </Box>
  );
};

export default DashboardPage;
