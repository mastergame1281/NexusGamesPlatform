import type { FC } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Switch,
  Chip,
  IconButton,
  Button,
  Box,
} from '@mui/material';
import { Settings, Add } from '@mui/icons-material';

interface Provider {
  id: string;
  name: string;
  gamesCount: number;
  enabled: boolean;
  status: 'Active' | 'Maintenance' | 'Disabled';
  integration: string;
}

const providers: Provider[] = [
  { id: '1', name: 'NetEnt', gamesCount: 245, enabled: true, status: 'Active', integration: 'API' },
  { id: '2', name: 'Evolution Gaming', gamesCount: 189, enabled: true, status: 'Active', integration: 'API' },
  { id: '3', name: 'Pragmatic Play', gamesCount: 312, enabled: true, status: 'Active', integration: 'Seamless' },
  { id: '4', name: 'Play\'n GO', gamesCount: 178, enabled: false, status: 'Maintenance', integration: 'API' },
  { id: '5', name: 'Microgaming', gamesCount: 421, enabled: true, status: 'Active', integration: 'Transfer' },
];

const getStatusColor = (status: string) => {
  switch (status) {
    case 'Active': return 'success';
    case 'Maintenance': return 'warning';
    case 'Disabled': return 'error';
    default: return 'default';
  }
};

const GameProviders: FC = () => {
  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography variant="h6">Game Providers</Typography>
          <Button variant="contained" startIcon={<Add />} size="small">
            Add Provider
          </Button>
        </Box>

        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Provider</TableCell>
                <TableCell align="right">Games</TableCell>
                <TableCell>Integration</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Enabled</TableCell>
                <TableCell align="center">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {providers.map((provider) => (
                <TableRow key={provider.id} hover>
                  <TableCell>{provider.name}</TableCell>
                  <TableCell align="right">{provider.gamesCount}</TableCell>
                  <TableCell>{provider.integration}</TableCell>
                  <TableCell>
                    <Chip label={provider.status} size="small" color={getStatusColor(provider.status) as any} />
                  </TableCell>
                  <TableCell>
                    <Switch checked={provider.enabled} size="small" />
                  </TableCell>
                  <TableCell align="center">
                    <IconButton size="small">
                      <Settings fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </CardContent>
    </Card>
  );
};

export default GameProviders;
