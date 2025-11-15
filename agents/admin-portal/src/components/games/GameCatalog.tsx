import { FC, useState } from 'react';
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
} from '@mui/material';
import { Edit, BarChart } from '@mui/icons-material';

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

const mockGames: Game[] = [
  { id: '1', name: 'Mega Fortune', provider: 'NetEnt', category: 'Slots', rtp: 96.5, enabled: true, thumbnail: 'https://via.placeholder.com/300x200/1976d2/fff?text=Mega+Fortune', popularity: 95 },
  { id: '2', name: 'Blackjack Pro', provider: 'Evolution', category: 'Table', rtp: 99.5, enabled: true, thumbnail: 'https://via.placeholder.com/300x200/2e7d32/fff?text=Blackjack+Pro', popularity: 88 },
  { id: '3', name: 'Roulette Live', provider: 'Pragmatic', category: 'Live', rtp: 97.3, enabled: true, thumbnail: 'https://via.placeholder.com/300x200/d32f2f/fff?text=Roulette+Live', popularity: 92 },
  { id: '4', name: 'Book of Dead', provider: 'Play\'n GO', category: 'Slots', rtp: 94.2, enabled: false, thumbnail: 'https://via.placeholder.com/300x200/ed6c02/fff?text=Book+of+Dead', popularity: 85 },
  { id: '5', name: 'Lightning Roulette', provider: 'Evolution', category: 'Live', rtp: 97.3, enabled: true, thumbnail: 'https://via.placeholder.com/300x200/9c27b0/fff?text=Lightning+Roulette', popularity: 98 },
  { id: '6', name: 'Starburst', provider: 'NetEnt', category: 'Slots', rtp: 96.1, enabled: true, thumbnail: 'https://via.placeholder.com/300x200/0288d1/fff?text=Starburst', popularity: 90 },
];

const GameCatalog: FC = () => {
  const [filter, setFilter] = useState({ category: '', provider: '', search: '' });

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Game Catalog
        </Typography>

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={4}>
            <TextField
              fullWidth
              label="Search Games"
              value={filter.search}
              onChange={(e) => setFilter({ ...filter, search: e.target.value })}
            />
          </Grid>
          <Grid item xs={12} sm={4}>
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
          <Grid item xs={12} sm={4}>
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
          {mockGames.map((game) => (
            <Grid item xs={12} sm={6} md={4} key={game.id}>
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
