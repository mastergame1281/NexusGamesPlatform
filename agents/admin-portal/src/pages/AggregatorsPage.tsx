import type { FC } from 'react';
import { Box, Typography, Grid } from '@mui/material';
import GscConfiguration from '../components/aggregators/GscConfiguration';
import GscGameSync from '../components/aggregators/GscGameSync';
import GscReconciliation from '../components/aggregators/GscReconciliation';

const AggregatorsPage: FC = () => {
  return (
    <Box>
      <Typography variant="h4" sx={{ mb: 3 }}>
        Aggregator Management
      </Typography>

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <GscConfiguration />
        </Grid>

        <Grid item xs={12} md={6}>
          <GscReconciliation />
        </Grid>

        <Grid item xs={12}>
          <GscGameSync />
        </Grid>
      </Grid>
    </Box>
  );
};

export default AggregatorsPage;
