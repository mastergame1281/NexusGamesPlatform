import { useState, useEffect } from 'react';
import type { FC } from 'react';
import { Grid, Typography, CircularProgress, Alert } from '@mui/material';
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
import adminApiClient, { type DashboardStats } from '../services/apiClient';

const DashboardPage: FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchDashboardStats = async () => {
      try {
        setLoading(true);
        const data = await adminApiClient.getDashboardStats();
        setStats(data);
        setError('');
      } catch (err) {
        console.error('[DashboardPage] Failed to fetch stats:', err);
        const errorMessage = err instanceof Error ? err.message : 'Failed to load dashboard data';
        setError(errorMessage);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardStats();
  }, []);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '400px' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box>
        <Typography variant="h4" gutterBottom sx={{ mb: 3 }}>
          Dashboard
        </Typography>
        <Alert severity="error">{error}</Alert>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom sx={{ mb: 3 }}>
        Dashboard
      </Typography>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 6, lg: 3 }}>
          <MetricCard
            title="Active Players"
            value={stats?.activePlayers.toLocaleString() || '0'}
            icon={<PeopleIcon />}
            trend={12.5}
            color="#1976d2"
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6, lg: 3 }}>
          <MetricCard
            title="Total Players"
            value={stats?.totalPlayers.toLocaleString() || '0'}
            icon={<BalanceIcon />}
            trend={8.3}
            color="#2e7d32"
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6, lg: 3 }}>
          <MetricCard
            title="Total Revenue"
            value={`$${stats?.totalRevenue.toLocaleString() || '0'}`}
            icon={<BetsIcon />}
            trend={5.2}
            color="#ed6c02"
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6, lg: 3 }}>
          <MetricCard
            title="Total Transactions"
            value={stats?.totalTransactions.toLocaleString() || '0'}
            icon={<TransactionsIcon />}
            trend={5.7}
            color="#9c27b0"
          />
        </Grid>

        <Grid size={{ xs: 12, lg: 8 }}>
          <RevenueChart />
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <PlayerActivityChart />
        </Grid>

        <Grid size={{ xs: 12 }}>
          <RecentTransactions />
        </Grid>
      </Grid>
    </Box>
  );
};

export default DashboardPage;
