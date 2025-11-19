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
  TextField,
  MenuItem,
  Grid,
  TablePagination,
  CircularProgress,
  Alert,
  Box,
} from '@mui/material';
import { Visibility, CheckCircle, Cancel } from '@mui/icons-material';
import adminApiClient from '../../services/apiClient';

interface Transaction {
  id: string;
  playerId: string;
  playerName: string;
  type: 'Deposit' | 'Withdrawal' | 'Bet' | 'Win' | 'Refund';
  method: string;
  amount: number;
  fee: number;
  status: 'Completed' | 'Pending' | 'Failed' | 'Processing';
  timestamp: string;
  reference: string;
}

const getStatusColor = (status: string) => {
  switch (status) {
    case 'Completed': return 'success';
    case 'Pending': return 'warning';
    case 'Processing': return 'info';
    case 'Failed': return 'error';
    default: return 'default';
  }
};

const getTypeColor = (type: string) => {
  switch (type) {
    case 'Deposit': return 'primary';
    case 'Withdrawal': return 'secondary';
    case 'Bet': return 'info';
    case 'Win': return 'success';
    case 'Refund': return 'warning';
    default: return 'default';
  }
};

const TransactionMonitor: FC = () => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [totalCount, setTotalCount] = useState(0);
  const [filter, setFilter] = useState({ type: '', status: '', search: '' });
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  useEffect(() => {
    const fetchTransactions = async () => {
      try {
        setLoading(true);
        setError('');
        const data = await adminApiClient.getTransactions({
          page: page + 1,
          limit: rowsPerPage,
          type: filter.type || undefined,
          status: filter.status || undefined,
        });

        // Transform API response to match Transaction interface
        const transformedTransactions: Transaction[] = data.transactions.map((t: { id: string; playerId: string; type: string; amount: number; currency: string; status: string; createdAt: string }) => ({
          id: t.id,
          playerId: t.playerId,
          playerName: 'Player', // Would come from player lookup
          type: t.type as 'Deposit' | 'Withdrawal' | 'Bet' | 'Win' | 'Refund',
          method: 'Card', // Would come from transaction metadata
          amount: t.amount,
          fee: 0, // Would come from transaction metadata
          status: t.status as 'Completed' | 'Pending' | 'Failed' | 'Processing',
          timestamp: new Date(t.createdAt).toLocaleString(),
          reference: t.id,
        }));

        setTransactions(transformedTransactions);
        setTotalCount(data.total || transformedTransactions.length);
      } catch (err) {
        console.error('[TransactionMonitor] Failed to fetch transactions:', err);
        const errorMessage = err instanceof Error ? err.message : 'Failed to load transactions';
        setError(errorMessage);
        setTransactions([]);
      } finally {
        setLoading(false);
      }
    };

    fetchTransactions();
  }, [page, rowsPerPage, filter.type, filter.status]);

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
          Transaction Monitoring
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
              label="Search"
              placeholder="ID, Player, Reference..."
              value={filter.search}
              onChange={(e) => setFilter({ ...filter, search: e.target.value })}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              select
              label="Type"
              value={filter.type}
              onChange={(e) => setFilter({ ...filter, type: e.target.value })}
            >
              <MenuItem value="">All Types</MenuItem>
              <MenuItem value="Deposit">Deposit</MenuItem>
              <MenuItem value="Withdrawal">Withdrawal</MenuItem>
              <MenuItem value="Bet">Bet</MenuItem>
              <MenuItem value="Win">Win</MenuItem>
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              select
              label="Status"
              value={filter.status}
              onChange={(e) => setFilter({ ...filter, status: e.target.value })}
            >
              <MenuItem value="">All Status</MenuItem>
              <MenuItem value="Completed">Completed</MenuItem>
              <MenuItem value="Pending">Pending</MenuItem>
              <MenuItem value="Processing">Processing</MenuItem>
              <MenuItem value="Failed">Failed</MenuItem>
            </TextField>
          </Grid>
        </Grid>

        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>ID</TableCell>
                <TableCell>Player</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Method</TableCell>
                <TableCell align="right">Amount</TableCell>
                <TableCell align="right">Fee</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Time</TableCell>
                <TableCell align="center">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {transactions.map((tx) => (
                <TableRow key={tx.id} hover>
                  <TableCell>{tx.id}</TableCell>
                  <TableCell>{tx.playerName}</TableCell>
                  <TableCell>
                    <Chip label={tx.type} size="small" color={getTypeColor(tx.type)} />
                  </TableCell>
                  <TableCell>{tx.method}</TableCell>
                  <TableCell align="right">${tx.amount}</TableCell>
                  <TableCell align="right">${tx.fee}</TableCell>
                  <TableCell>
                    <Chip label={tx.status} size="small" color={getStatusColor(tx.status)} />
                  </TableCell>
                  <TableCell>{tx.timestamp}</TableCell>
                  <TableCell align="center">
                    <IconButton size="small"><Visibility fontSize="small" /></IconButton>
                    {tx.status === 'Pending' && (
                      <>
                        <IconButton size="small" color="success"><CheckCircle fontSize="small" /></IconButton>
                        <IconButton size="small" color="error"><Cancel fontSize="small" /></IconButton>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={totalCount}
          page={page}
          onPageChange={(_, newPage) => setPage(newPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10));
            setPage(0);
          }}
        />
      </CardContent>
    </Card>
  );
};

export default TransactionMonitor;
