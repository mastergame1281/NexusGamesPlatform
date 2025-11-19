import type { FC } from 'react';
import { Grid } from '@mui/material';
import { AccountBalance, TrendingUp, TrendingDown, SwapHoriz } from '@mui/icons-material';
import MetricCard from '../dashboard/MetricCard';

const FinancialStats: FC = () => {
  return (
    <Grid container spacing={3} sx={{ mb: 3 }}>
      <Grid size={{ xs: 12, md: 6, lg: 3 }}>
        <MetricCard
          title="Total Deposits"
          value="$125,430"
          icon={<TrendingUp />}
          trend={15.2}
          color="#2e7d32"
        />
      </Grid>
      <Grid size={{ xs: 12, md: 6, lg: 3 }}>
        <MetricCard
          title="Total Withdrawals"
          value="$89,250"
          icon={<TrendingDown />}
          trend={8.5}
          color="#d32f2f"
        />
      </Grid>
      <Grid size={{ xs: 12, md: 6, lg: 3 }}>
        <MetricCard
          title="Net Revenue"
          value="$36,180"
          icon={<AccountBalance />}
          trend={22.3}
          color="#1976d2"
        />
      </Grid>
      <Grid size={{ xs: 12, md: 6, lg: 3 }}>
        <MetricCard
          title="Pending Transactions"
          value="47"
          icon={<SwapHoriz />}
          trend={-5.1}
          color="#ed6c02"
        />
      </Grid>
    </Grid>
  );
};

export default FinancialStats;
