import { useState, useEffect } from 'react';
import type { FC } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Grid,
  CardMedia,
  CardActions,
  Button,
  Chip,
  Switch,
  FormControlLabel,
  TextField,
  MenuItem,
  Box,
  CircularProgress,
  Alert,
} from '@mui/material';
import { Edit, BarChart } from '@mui/icons-material';
import adminApiClient from '../../services/apiClient';

interface Game {
  id: string;
  name: string;
  provider: string;
  category: string;
  rtp: number;
  enabled: boolean;
  thumbnail: string;
  popularity: number;
}

const GameCatalog: FC = () => {
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState({ category: '', provider: '', search: '' });

  useEffect(() => {
    const fetchGames = async () => {
      try {
        setLoading(true);
        setError('');
        const data = await adminApiClient.getGames({
          provider: filter.provider || undefined,
        });

        // Transform API response to match Game interface
        const transformedGames: Game[] = data.games.map((g: { id: string; name: string; provider: { name: string }; categories: string[]; status: string; thumbnail: string; featured: boolean }) => ({
          id: g.id,
          name: g.name,
          provider: g.provider.name,
          category: g.categories[0] || 'Other',
          rtp: 96.0, // Default RTP, real value would come from game config
          enabled: g.status === 'ACTIVE',
          thumbnail: g.thumbnail || 'https://via.placeholder.com/300x200/1976d2/fff?text=Game',
          popularity: g.featured ? 95 : 75,
        }));

        setGames(transformedGames);
      } catch (err) {
        console.error('[GameCatalog] Failed to fetch games:', err);
        const errorMessage = err instanceof Error ? err.message : 'Failed to load games';
        setError(errorMessage);
        setGames([]);
      } finally {
        setLoading(false);
      }
    };

    fetchGames();
  }, [filter.provider]);

  if (loading) {
    return (
      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '200px' }}>
            <CircularProgress />
          </Box>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Game Catalog
        </Typography>

        {error && (
          <Alert severity="error" sx={{ mb: 3 }}>
            {error}
          </Alert>
        )}

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              label="Search Games"
              value={filter.search}
              onChange={(e) => setFilter({ ...filter, search: e.target.value })}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              select
              label="Category"
              value={filter.category}
              onChange={(e) => setFilter({ ...filter, category: e.target.value })}
            >
              <MenuItem value="">All Categories</MenuItem>
              <MenuItem value="Slots">Slots</MenuItem>
              <MenuItem value="Table">Table Games</MenuItem>
              <MenuItem value="Live">Live Casino</MenuItem>
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              select
              label="Provider"
              value={filter.provider}
              onChange={(e) => setFilter({ ...filter, provider: e.target.value })}
            >
              <MenuItem value="">All Providers</MenuItem>
              <MenuItem value="NetEnt">NetEnt</MenuItem>
              <MenuItem value="Evolution">Evolution</MenuItem>
              <MenuItem value="Pragmatic">Pragmatic Play</MenuItem>
              <MenuItem value="Play'n GO">Play'n GO</MenuItem>
            </TextField>
          </Grid>
        </Grid>

        <Grid container spacing={3}>
          {games.map((game) => (
            <Grid size={{ xs: 12, sm: 6, md: 4 }} key={game.id}>
              <Card variant="outlined">
                <CardMedia
                  component="img"
                  height="140"
                  image={game.thumbnail}
                  alt={game.name}
                />
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    {game.name}
                  </Typography>
                  <Box sx={{ mb: 1 }}>
                    <Chip label={game.category} size="small" color="primary" sx={{ mr: 0.5 }} />
                    <Chip label={game.provider} size="small" variant="outlined" />
                  </Box>
                  <Typography variant="body2" color="text.secondary">
                    RTP: {game.rtp}% | Popularity: {game.popularity}%
                  </Typography>
                </CardContent>
                <CardActions sx={{ justifyContent: 'space-between', px: 2 }}>
                  <FormControlLabel
                    control={<Switch checked={game.enabled} size="small" />}
                    label="Active"
                  />
                  <Box>
                    <Button size="small" startIcon={<BarChart />}>Stats</Button>
                    <Button size="small" startIcon={<Edit />}>Edit</Button>
                  </Box>
                </CardActions>
              </Card>
            </Grid>
          ))}
        </Grid>
      </CardContent>
    </Card>
  );
};

export default GameCatalog;
