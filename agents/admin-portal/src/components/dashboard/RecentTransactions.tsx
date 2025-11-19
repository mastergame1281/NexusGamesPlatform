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
  CircularProgress,
  Alert,
  Box,
} from '@mui/material';
import adminApiClient from '../../services/apiClient';

interface Transaction {
  id: string;
  player: string;
  type: 'Deposit' | 'Withdrawal' | 'Bet' | 'Win';
  amount: number;
  status: 'Completed' | 'Pending' | 'Failed';
  timestamp: string;
}

const getStatusColor = (status: string) => {
  switch (status) {
    case 'Completed':
      return 'success';
    case 'Pending':
      return 'warning';
    case 'Failed':
      return 'error';
    default:
      return 'default';
  }
};

const getTypeColor = (type: string) => {
  switch (type) {
    case 'Deposit':
      return 'primary';
    case 'Withdrawal':
      return 'secondary';
    case 'Bet':
      return 'info';
    case 'Win':
      return 'success';
    default:
      return 'default';
  }
};

const RecentTransactions: FC = () => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchRecentTransactions = async () => {
      try {
        setLoading(true);
        setError('');
        const data = await adminApiClient.getTransactions({ limit: 5 });

        // Transform API response to match Transaction interface
        const transformedTransactions: Transaction[] = data.transactions.map((t: { id: string; playerId: string; type: string; amount: number; status: string; createdAt: string }) => ({
          id: t.id.slice(0, 8).toUpperCase(),
          player: `Player ${t.playerId.slice(-4)}`,
          type: t.type as 'Deposit' | 'Withdrawal' | 'Bet' | 'Win',
          amount: t.amount,
          status: t.status as 'Completed' | 'Pending' | 'Failed',
          timestamp: getRelativeTime(new Date(t.createdAt)),
        }));

        setTransactions(transformedTransactions);
      } catch (err) {
        console.error('[RecentTransactions] Failed to fetch transactions:', err);
        const errorMessage = err instanceof Error ? err.message : 'Failed to load transactions';
        setError(errorMessage);
        setTransactions([]);
      } finally {
        setLoading(false);
      }
    };

    fetchRecentTransactions();
  }, []);

  // Helper function to get relative time
  const getRelativeTime = (date: Date): string => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins} min ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} hr ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} day ago`;
  };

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
          Recent Transactions
        </Typography>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>ID</TableCell>
                <TableCell>Player</TableCell>
                <TableCell>Type</TableCell>
                <TableCell align="right">Amount</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Time</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {transactions.map((tx) => (
                <TableRow key={tx.id} hover>
                  <TableCell>{tx.id}</TableCell>
                  <TableCell>{tx.player}</TableCell>
                  <TableCell>
                    <Chip label={tx.type} size="small" color={getTypeColor(tx.type)} />
                  </TableCell>
                  <TableCell align="right">${tx.amount}</TableCell>
                  <TableCell>
                    <Chip label={tx.status} size="small" color={getStatusColor(tx.status)} />
                  </TableCell>
                  <TableCell>{tx.timestamp}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </CardContent>
    </Card>
  );
};

export default RecentTransactions;
