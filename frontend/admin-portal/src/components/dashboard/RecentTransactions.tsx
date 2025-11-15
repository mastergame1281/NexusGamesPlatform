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
} from '@mui/material';

interface Transaction {
  id: string;
  player: string;
  type: 'Deposit' | 'Withdrawal' | 'Bet' | 'Win';
  amount: number;
  status: 'Completed' | 'Pending' | 'Failed';
  timestamp: string;
}

const transactions: Transaction[] = [
  { id: 'TX001', player: 'John Doe', type: 'Deposit', amount: 100, status: 'Completed', timestamp: '2 min ago' },
  { id: 'TX002', player: 'Jane Smith', type: 'Withdrawal', amount: 250, status: 'Pending', timestamp: '5 min ago' },
  { id: 'TX003', player: 'Bob Wilson', type: 'Bet', amount: 50, status: 'Completed', timestamp: '8 min ago' },
  { id: 'TX004', player: 'Alice Brown', type: 'Win', amount: 500, status: 'Completed', timestamp: '12 min ago' },
  { id: 'TX005', player: 'Charlie Davis', type: 'Deposit', amount: 75, status: 'Failed', timestamp: '15 min ago' },
];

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
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Recent Transactions
        </Typography>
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
                    <Chip label={tx.type} size="small" color={getTypeColor(tx.type) as any} />
                  </TableCell>
                  <TableCell align="right">${tx.amount}</TableCell>
                  <TableCell>
                    <Chip label={tx.status} size="small" color={getStatusColor(tx.status) as any} />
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
