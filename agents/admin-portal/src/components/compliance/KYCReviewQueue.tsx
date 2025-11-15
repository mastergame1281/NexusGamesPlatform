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
  Avatar,
  Button,
  Box,
} from '@mui/material';
import { Visibility, CheckCircle, Cancel, Flag } from '@mui/icons-material';

interface KYCSubmission {
  id: string;
  playerId: string;
  playerName: string;
  email: string;
  submittedDate: string;
  documentType: string;
  status: 'Pending' | 'Under Review' | 'Approved' | 'Rejected';
  riskScore: number;
  priority: 'Low' | 'Medium' | 'High';
}

const submissions: KYCSubmission[] = [
  { id: 'KYC001', playerId: 'P001', playerName: 'John Doe', email: 'john@example.com', submittedDate: '2024-11-15 09:00', documentType: 'ID + Proof of Address', status: 'Pending', riskScore: 25, priority: 'Low' },
  { id: 'KYC002', playerId: 'P002', playerName: 'Jane Smith', email: 'jane@example.com', submittedDate: '2024-11-15 10:30', documentType: 'Passport', status: 'Under Review', riskScore: 65, priority: 'High' },
  { id: 'KYC003', playerId: 'P003', playerName: 'Bob Wilson', email: 'bob@example.com', submittedDate: '2024-11-14 15:20', documentType: 'Driver License', status: 'Pending', riskScore: 45, priority: 'Medium' },
  { id: 'KYC004', playerId: 'P004', playerName: 'Alice Brown', email: 'alice@example.com', submittedDate: '2024-11-14 11:00', documentType: 'ID + Bank Statement', status: 'Approved', riskScore: 15, priority: 'Low' },
  { id: 'KYC005', playerId: 'P005', playerName: 'Charlie Davis', email: 'charlie@example.com', submittedDate: '2024-11-13 14:45', documentType: 'Passport', status: 'Rejected', riskScore: 85, priority: 'High' },
];

const getStatusColor = (status: string) => {
  switch (status) {
    case 'Approved': return 'success';
    case 'Pending': return 'warning';
    case 'Under Review': return 'info';
    case 'Rejected': return 'error';
    default: return 'default';
  }
};

const getPriorityColor = (priority: string) => {
  switch (priority) {
    case 'High': return 'error';
    case 'Medium': return 'warning';
    case 'Low': return 'success';
    default: return 'default';
  }
};

const getRiskColor = (score: number) => {
  if (score >= 70) return 'error';
  if (score >= 40) return 'warning';
  return 'success';
};

const KYCReviewQueue: FC = () => {
  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography variant="h6">KYC Review Queue</Typography>
          <Button variant="outlined" size="small">Filter</Button>
        </Box>

        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Player</TableCell>
                <TableCell>Document Type</TableCell>
                <TableCell>Submitted</TableCell>
                <TableCell>Risk Score</TableCell>
                <TableCell>Priority</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="center">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {submissions.map((sub) => (
                <TableRow key={sub.id} hover>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Avatar sx={{ width: 32, height: 32 }}>{sub.playerName.charAt(0)}</Avatar>
                      <Box>
                        <Typography variant="body2">{sub.playerName}</Typography>
                        <Typography variant="caption" color="text.secondary">{sub.email}</Typography>
                      </Box>
                    </Box>
                  </TableCell>
                  <TableCell>{sub.documentType}</TableCell>
                  <TableCell>{sub.submittedDate}</TableCell>
                  <TableCell>
                    <Chip
                      label={`${sub.riskScore}%`}
                      size="small"
                      color={getRiskColor(sub.riskScore) as any}
                    />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={sub.priority}
                      size="small"
                      color={getPriorityColor(sub.priority) as any}
                      icon={sub.priority === 'High' ? <Flag /> : undefined}
                    />
                  </TableCell>
                  <TableCell>
                    <Chip label={sub.status} size="small" color={getStatusColor(sub.status) as any} />
                  </TableCell>
                  <TableCell align="center">
                    <IconButton size="small" color="primary">
                      <Visibility fontSize="small" />
                    </IconButton>
                    {sub.status === 'Pending' || sub.status === 'Under Review' ? (
                      <>
                        <IconButton size="small" color="success">
                          <CheckCircle fontSize="small" />
                        </IconButton>
                        <IconButton size="small" color="error">
                          <Cancel fontSize="small" />
                        </IconButton>
                      </>
                    ) : null}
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

export default KYCReviewQueue;
