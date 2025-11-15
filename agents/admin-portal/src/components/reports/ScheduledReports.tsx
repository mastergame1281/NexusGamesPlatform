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
  Switch,
} from '@mui/material';
import { Edit, Delete, Download } from '@mui/icons-material';

interface ScheduledReport {
  id: string;
  name: string;
  type: string;
  frequency: string;
  recipients: number;
  lastRun: string;
  nextRun: string;
  enabled: boolean;
}

const reports: ScheduledReport[] = [
  { id: '1', name: 'Daily Revenue Summary', type: 'Financial', frequency: 'Daily', recipients: 5, lastRun: '2024-11-15 08:00', nextRun: '2024-11-16 08:00', enabled: true },
  { id: '2', name: 'Weekly Player Report', type: 'Players', frequency: 'Weekly', recipients: 3, lastRun: '2024-11-13 09:00', nextRun: '2024-11-20 09:00', enabled: true },
  { id: '3', name: 'Monthly Compliance Report', type: 'Compliance', frequency: 'Monthly', recipients: 8, lastRun: '2024-11-01 10:00', nextRun: '2024-12-01 10:00', enabled: true },
  { id: '4', name: 'Game Performance Analytics', type: 'Games', frequency: 'Weekly', recipients: 4, lastRun: '2024-11-14 07:00', nextRun: '2024-11-21 07:00', enabled: false },
];

const ScheduledReports: FC = () => {
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Scheduled Reports
        </Typography>

        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Report Name</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Frequency</TableCell>
                <TableCell align="center">Recipients</TableCell>
                <TableCell>Last Run</TableCell>
                <TableCell>Next Run</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="center">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {reports.map((report) => (
                <TableRow key={report.id} hover>
                  <TableCell>{report.name}</TableCell>
                  <TableCell>
                    <Chip label={report.type} size="small" variant="outlined" />
                  </TableCell>
                  <TableCell>{report.frequency}</TableCell>
                  <TableCell align="center">{report.recipients}</TableCell>
                  <TableCell>{report.lastRun}</TableCell>
                  <TableCell>{report.nextRun}</TableCell>
                  <TableCell>
                    <Switch checked={report.enabled} size="small" />
                  </TableCell>
                  <TableCell align="center">
                    <IconButton size="small" color="primary">
                      <Download fontSize="small" />
                    </IconButton>
                    <IconButton size="small">
                      <Edit fontSize="small" />
                    </IconButton>
                    <IconButton size="small" color="error">
                      <Delete fontSize="small" />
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

export default ScheduledReports;
