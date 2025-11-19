import type { FC } from 'react';
import { Box, Typography, Grid } from '@mui/material';
import FinancialStats from '../components/financial/FinancialStats';
import TransactionMonitor from '../components/financial/TransactionMonitor';
import PaymentMethods from '../components/financial/PaymentMethods';
import RevenueChart from '../components/dashboard/RevenueChart';

const FinancialPage: FC = () => {
  return (
    <Box>
      <Typography variant="h4" gutterBottom sx={{ mb: 3 }}>
        Financial Management
      </Typography>

      <FinancialStats />

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12 }}>
          <RevenueChart />
        </Grid>
      </Grid>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12 }}>
          <TransactionMonitor />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <PaymentMethods />
        </Grid>
      </Grid>
    </Box>
  );
};

export default FinancialPage;
