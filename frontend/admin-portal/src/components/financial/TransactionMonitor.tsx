import { FC, useState } from 'react';
import {
  Box,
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
} from '@mui/material';
import { Visibility, CheckCircle, Cancel } from '@mui/icons-material';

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

const mockTransactions: Transaction[] = [
  { id: 'TX001', playerId: 'P001', playerName: 'John Doe', type: 'Deposit', method: 'Credit Card', amount: 500, fee: 15, status: 'Completed', timestamp: '2024-11-15 10:30', reference: 'REF001' },
  { id: 'TX002', playerId: 'P002', playerName: 'Jane Smith', type: 'Withdrawal', method: 'Bank Transfer', amount: 1000, fee: 25, status: 'Pending', timestamp: '2024-11-15 11:15', reference: 'REF002' },
  { id: 'TX003', playerId: 'P003', playerName: 'Bob Wilson', type: 'Deposit', method: 'E-Wallet', amount: 250, fee: 7.5, status: 'Completed', timestamp: '2024-11-15 12:00', reference: 'REF003' },
  { id: 'TX004', playerId: 'P004', playerName: 'Alice Brown', type: 'Withdrawal', method: 'Crypto', amount: 2500, fee: 50, status: 'Processing', timestamp: '2024-11-15 13:45', reference: 'REF004' },
  { id: 'TX005', playerId: 'P005', playerName: 'Charlie Davis', type: 'Deposit', method: 'Credit Card', amount: 100, fee: 3, status: 'Failed', timestamp: '2024-11-15 14:20', reference: 'REF005' },
];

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
  const [filter, setFilter] = useState({ type: '', status: '', search: '' });
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Transaction Monitoring
        </Typography>

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={4}>
            <TextField
              fullWidth
              label="Search"
              placeholder="ID, Player, Reference..."
              value={filter.search}
              onChange={(e) => setFilter({ ...filter, search: e.target.value })}
            />
          </Grid>
          <Grid item xs={12} sm={4}>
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
          <Grid item xs={12} sm={4}>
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
              {mockTransactions.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map((tx) => (
                <TableRow key={tx.id} hover>
                  <TableCell>{tx.id}</TableCell>
                  <TableCell>{tx.playerName}</TableCell>
                  <TableCell>
                    <Chip label={tx.type} size="small" color={getTypeColor(tx.type) as any} />
                  </TableCell>
                  <TableCell>{tx.method}</TableCell>
                  <TableCell align="right">${tx.amount}</TableCell>
                  <TableCell align="right">${tx.fee}</TableCell>
                  <TableCell>
                    <Chip label={tx.status} size="small" color={getStatusColor(tx.status) as any} />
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
          count={mockTransactions.length}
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
