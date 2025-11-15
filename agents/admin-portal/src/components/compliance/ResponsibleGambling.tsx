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

const alerts: Alert[] = [
  { id: 'A001', playerId: 'P001', playerName: 'John Doe', alertType: 'Deposit Limit Exceeded', severity: 'High', description: 'Reached 90% of monthly deposit limit', timestamp: '2024-11-15 10:00', limitUsage: 90 },
  { id: 'A002', playerId: 'P002', playerName: 'Jane Smith', alertType: 'Session Duration', severity: 'Medium', description: 'Playing for 5+ hours continuously', timestamp: '2024-11-15 11:30', limitUsage: 75 },
  { id: 'A003', playerId: 'P003', playerName: 'Bob Wilson', alertType: 'Loss Limit Warning', severity: 'Critical', description: 'Exceeded weekly loss limit', timestamp: '2024-11-15 12:15', limitUsage: 100 },
  { id: 'A004', playerId: 'P004', playerName: 'Alice Brown', alertType: 'Multiple Failed Deposits', severity: 'Medium', description: '3 failed deposit attempts', timestamp: '2024-11-15 13:00', limitUsage: 60 },
];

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
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Responsible Gambling Alerts
        </Typography>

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
                      color={getSeverityColor(alert.severity) as any}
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
      </CardContent>
    </Card>
  );
};

export default ResponsibleGambling;
