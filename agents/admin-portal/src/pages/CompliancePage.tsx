import type { FC } from 'react';
import { Box, Typography, Grid } from '@mui/material';
import KYCReviewQueue from '../components/compliance/KYCReviewQueue';
import ResponsibleGambling from '../components/compliance/ResponsibleGambling';

const CompliancePage: FC = () => {
  return (
    <Box>
      <Typography variant="h4" gutterBottom sx={{ mb: 3 }}>
        Compliance & KYC
      </Typography>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12 }}>
          <KYCReviewQueue />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <ResponsibleGambling />
        </Grid>
      </Grid>
    </Box>
  );
};

export default CompliancePage;
