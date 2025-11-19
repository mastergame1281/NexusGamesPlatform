import type { FC } from 'react';
import { Box, Typography, Grid } from '@mui/material';
import GameCatalog from '../components/games/GameCatalog';
import GameProviders from '../components/games/GameProviders';
import GamePerformance from '../components/games/GamePerformance';

const GamesPage: FC = () => {
  return (
    <Box>
      <Typography variant="h4" gutterBottom sx={{ mb: 3 }}>
        Game Management
      </Typography>

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12 }}>
          <GamePerformance />
        </Grid>
      </Grid>

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12 }}>
          <GameProviders />
        </Grid>
      </Grid>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12 }}>
          <GameCatalog />
        </Grid>
      </Grid>
    </Box>
  );
};

export default GamesPage;
