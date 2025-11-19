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
  Avatar,
  Button,
  Box,
  CircularProgress,
  Alert,
} from '@mui/material';
import { Visibility, CheckCircle, Cancel, Flag } from '@mui/icons-material';
import adminApiClient from '../../services/apiClient';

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
  const [submissions, setSubmissions] = useState<KYCSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchKYCSubmissions = async () => {
      try {
        setLoading(true);
        setError('');
        const data = await adminApiClient.getPendingKYC();

        // Transform API response to match KYCSubmission interface
        const transformedSubmissions: KYCSubmission[] = data.submissions?.map((s: { id: string; playerId: string; playerName?: string; email?: string; submittedAt: string; documentType?: string; status: string }) => ({
          id: s.id,
          playerId: s.playerId,
          playerName: s.playerName || 'Unknown',
          email: s.email || 'N/A',
          submittedDate: new Date(s.submittedAt).toLocaleString(),
          documentType: s.documentType || 'ID Document',
          status: s.status as 'Pending' | 'Under Review' | 'Approved' | 'Rejected',
          riskScore: 50, // Default risk score
          priority: 'Medium' as 'Low' | 'Medium' | 'High',
        })) || [];

        setSubmissions(transformedSubmissions);
      } catch (err) {
        console.error('[KYCReviewQueue] Failed to fetch KYC submissions:', err);
        const errorMessage = err instanceof Error ? err.message : 'Failed to load KYC submissions';
        setError(errorMessage);
        setSubmissions([]);
      } finally {
        setLoading(false);
      }
    };

    fetchKYCSubmissions();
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
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography variant="h6">KYC Review Queue</Typography>
          <Button variant="outlined" size="small">Filter</Button>
        </Box>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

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
                      color={getRiskColor(sub.riskScore)}
                    />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={sub.priority}
                      size="small"
                      color={getPriorityColor(sub.priority)}
                      icon={sub.priority === 'High' ? <Flag /> : undefined}
                    />
                  </TableCell>
                  <TableCell>
                    <Chip label={sub.status} size="small" color={getStatusColor(sub.status)} />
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
