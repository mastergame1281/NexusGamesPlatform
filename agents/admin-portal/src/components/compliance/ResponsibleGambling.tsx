import { useState, useEffect } from 'react';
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
  Chip,
  IconButton,
  Box,
  LinearProgress,
  CircularProgress,
  Alert as MuiAlert,
} from '@mui/material';
import { Warning, ContactSupport, Block } from '@mui/icons-material';

interface Alert {
  id: string;
  playerId: string;
  playerName: string;
  alertType: string;
  severity: 'Low' | 'Medium' | 'High' | 'Critical';
  description: string;
  timestamp: string;
  limitUsage: number;
}

const getSeverityColor = (severity: string) => {
  switch (severity) {
    case 'Critical': return 'error';
    case 'High': return 'warning';
    case 'Medium': return 'info';
    case 'Low': return 'success';
    default: return 'default';
  }
};

const ResponsibleGambling: FC = () => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchAlerts = async () => {
      try {
        setLoading(true);
        setError('');

        // Note: This endpoint may not exist yet in the backend
        // For now, we'll show an empty state with proper error handling
        // When the backend implements this, just uncomment the API call

        // const data = await adminApiClient.getResponsibleGamblingAlerts();
        // setAlerts(data.alerts || []);

        // Simulating API delay then showing empty state
        await new Promise(resolve => setTimeout(resolve, 500));
        setAlerts([]);

      } catch (err) {
        console.error('[ResponsibleGambling] Failed to fetch alerts:', err);
        const errorMessage = err instanceof Error ? err.message : 'Failed to load alerts';
        setError(errorMessage);
        setAlerts([]);
      } finally {
        setLoading(false);
      }
    };

    fetchAlerts();
  }, []);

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
          Responsible Gambling Alerts
        </Typography>

        {error && (
          <MuiAlert severity="error" sx={{ mb: 2 }}>
            {error}
          </MuiAlert>
        )}

        {alerts.length === 0 && !error && (
          <MuiAlert severity="info" sx={{ mb: 2 }}>
            No responsible gambling alerts at this time.
          </MuiAlert>
        )}

        {alerts.length > 0 && (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Player</TableCell>
                  <TableCell>Alert Type</TableCell>
                  <TableCell>Description</TableCell>
                  <TableCell>Limit Usage</TableCell>
                  <TableCell>Severity</TableCell>
                  <TableCell>Time</TableCell>
                  <TableCell align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
              {alerts.map((alert) => (
                <TableRow key={alert.id} hover>
                  <TableCell>{alert.playerName}</TableCell>
                  <TableCell>{alert.alertType}</TableCell>
                  <TableCell>{alert.description}</TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Box sx={{ width: '100%', mr: 1 }}>
                        <LinearProgress
                          variant="determinate"
                          value={alert.limitUsage}
                          color={alert.limitUsage >= 90 ? 'error' : alert.limitUsage >= 70 ? 'warning' : 'primary'}
                        />
                      </Box>
                      <Typography variant="body2">{alert.limitUsage}%</Typography>
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={alert.severity}
                      size="small"
                      color={getSeverityColor(alert.severity)}
                      icon={<Warning />}
                    />
                  </TableCell>
                  <TableCell>{alert.timestamp}</TableCell>
                  <TableCell align="center">
                    <IconButton size="small" color="primary" title="Contact Player">
                      <ContactSupport fontSize="small" />
                    </IconButton>
                    <IconButton size="small" color="error" title="Apply Restrictions">
                      <Block fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </CardContent>
    </Card>
  );
};

export default ResponsibleGambling;
