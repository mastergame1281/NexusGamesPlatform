import type { FC } from 'react';
import { Box, Typography, Grid } from '@mui/material';
import ReportBuilder from '../components/reports/ReportBuilder';
import ScheduledReports from '../components/reports/ScheduledReports';

const ReportsPage: FC = () => {
  return (
    <Box>
      <Typography variant="h4" gutterBottom sx={{ mb: 3 }}>
        Reports Center
      </Typography>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12 }}>
          <ReportBuilder />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <ScheduledReports />
        </Grid>
      </Grid>
    </Box>
  );
};

export default ReportsPage;
