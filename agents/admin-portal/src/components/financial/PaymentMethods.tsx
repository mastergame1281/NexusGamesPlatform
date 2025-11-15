import type { FC } from 'react';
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
  Switch,
  Chip,
  IconButton,
  Button,
} from '@mui/material';
import { Settings, Add } from '@mui/icons-material';

interface PaymentMethod {
  id: string;
  name: string;
  type: 'Deposit' | 'Withdrawal' | 'Both';
  provider: string;
  fee: string;
  minAmount: number;
  maxAmount: number;
  enabled: boolean;
  currencies: string[];
}

const methods: PaymentMethod[] = [
  { id: '1', name: 'Credit/Debit Card', type: 'Both', provider: 'Stripe', fee: '3%', minAmount: 10, maxAmount: 10000, enabled: true, currencies: ['USD', 'EUR'] },
  { id: '2', name: 'Bank Transfer', type: 'Both', provider: 'Plaid', fee: '2.5%', minAmount: 50, maxAmount: 50000, enabled: true, currencies: ['USD', 'EUR', 'GBP'] },
  { id: '3', name: 'E-Wallet', type: 'Both', provider: 'PayPal', fee: '3.5%', minAmount: 5, maxAmount: 5000, enabled: true, currencies: ['USD'] },
  { id: '4', name: 'Cryptocurrency', type: 'Both', provider: 'Coinbase', fee: '2%', minAmount: 20, maxAmount: 100000, enabled: false, currencies: ['BTC', 'ETH', 'USDT'] },
];

const PaymentMethods: FC = () => {
  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography variant="h6">Payment Methods</Typography>
          <Button variant="contained" startIcon={<Add />}>
            Add Method
          </Button>
        </Box>

        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Method</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Provider</TableCell>
                <TableCell>Fee</TableCell>
                <TableCell align="right">Min</TableCell>
                <TableCell align="right">Max</TableCell>
                <TableCell>Currencies</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="center">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {methods.map((method) => (
                <TableRow key={method.id} hover>
                  <TableCell>{method.name}</TableCell>
                  <TableCell>
                    <Chip
                      label={method.type}
                      size="small"
                      color={method.type === 'Both' ? 'primary' : 'default'}
                    />
                  </TableCell>
                  <TableCell>{method.provider}</TableCell>
                  <TableCell>{method.fee}</TableCell>
                  <TableCell align="right">${method.minAmount}</TableCell>
                  <TableCell align="right">${method.maxAmount.toLocaleString()}</TableCell>
                  <TableCell>
                    {method.currencies.map(c => (
                      <Chip key={c} label={c} size="small" sx={{ mr: 0.5 }} />
                    ))}
                  </TableCell>
                  <TableCell>
                    <Switch checked={method.enabled} size="small" />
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

export default PaymentMethods;
