import { useState, type FC } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Button,
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  TextField,
  Alert,
  LinearProgress,
  Tabs,
  Tab,
} from '@mui/material';
import { PlayArrow, CheckCircle, Warning, Error as ErrorIcon } from '@mui/icons-material';

interface ReconciliationStats {
  total: number;
  reconciled: number;
  unreconciled: number;
  reconciliationRate: string;
}

interface MismatchedWager {
  wagerCode: string;
  gsc: { betAmount: number; prizeAmount: number; status: string };
  local: { betAmount: number; prizeAmount: number; status: string };
}

const GscReconciliation: FC = () => {
  const [activeTab, setActiveTab] = useState(0);
  const [running, setRunning] = useState(false);
  const [hours, setHours] = useState('24');
  const [stats, setStats] = useState<ReconciliationStats | null>(null);
  const [mismatches, setMismatches] = useState<MismatchedWager[]>([]);

  const handleRunReconciliation = async () => {
    setRunning(true);

    try {
      // TODO: Call reconciliation API
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Mock results
      setStats({
        total: 1543,
        reconciled: 1538,
        unreconciled: 5,
        reconciliationRate: '99.68'
      });

      setMismatches([
        {
          wagerCode: 'WGR-123456',
          gsc: { betAmount: 100, prizeAmount: 250, status: 'SETTLED' },
          local: { betAmount: 100, prizeAmount: 0, status: 'BET' }
        },
        {
          wagerCode: 'WGR-123457',
          gsc: { betAmount: 50, prizeAmount: 0, status: 'SETTLED' },
          local: { betAmount: 45, prizeAmount: 0, status: 'SETTLED' }
        },
      ]);
    } finally {
      setRunning(false);
    }
  };

  const getReconciliationColor = (rate: number) => {
    if (rate >= 99.9) return 'success';
    if (rate >= 99) return 'warning';
    return 'error';
  };

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" sx={{ mb: 2 }}>Transaction Reconciliation</Typography>

        <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
          <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)}>
            <Tab label="Run Reconciliation" />
            <Tab label="Discrepancies" />
          </Tabs>
        </Box>

        {activeTab === 0 && (
          <Box>
            <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-end', mb: 3 }}>
              <TextField
                label="Hours"
                type="number"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                size="small"
                sx={{ width: 100 }}
              />
              <Button
                variant="contained"
                startIcon={<PlayArrow />}
                onClick={handleRunReconciliation}
                disabled={running}
              >
                {running ? 'Running...' : 'Run Reconciliation'}
              </Button>
            </Box>

            {running && <LinearProgress sx={{ mb: 2 }} />}

            {stats && (
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 2, mb: 3 }}>
                <Card variant="outlined">
                  <CardContent sx={{ textAlign: 'center', py: 2 }}>
                    <Typography variant="h4">{stats.total}</Typography>
                    <Typography variant="body2" color="text.secondary">Total</Typography>
                  </CardContent>
                </Card>
                <Card variant="outlined">
                  <CardContent sx={{ textAlign: 'center', py: 2 }}>
                    <Typography variant="h4" color="success.main">{stats.reconciled}</Typography>
                    <Typography variant="body2" color="text.secondary">Reconciled</Typography>
                  </CardContent>
                </Card>
                <Card variant="outlined">
                  <CardContent sx={{ textAlign: 'center', py: 2 }}>
                    <Typography variant="h4" color="error.main">{stats.unreconciled}</Typography>
                    <Typography variant="body2" color="text.secondary">Unreconciled</Typography>
                  </CardContent>
                </Card>
                <Card variant="outlined">
                  <CardContent sx={{ textAlign: 'center', py: 2 }}>
                    <Chip
                      label={`${stats.reconciliationRate}%`}
                      color={getReconciliationColor(parseFloat(stats.reconciliationRate))}
                      sx={{ fontSize: '1.2rem', height: 40 }}
                    />
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Rate</Typography>
                  </CardContent>
                </Card>
              </Box>
            )}

            {stats && parseFloat(stats.reconciliationRate) < 99.9 && (
              <Alert severity="warning" icon={<Warning />}>
                Reconciliation rate is below target (99.9%). Review discrepancies for potential issues.
              </Alert>
            )}

            {stats && parseFloat(stats.reconciliationRate) >= 99.9 && (
              <Alert severity="success" icon={<CheckCircle />}>
                Reconciliation completed successfully. All transactions within acceptable tolerance.
              </Alert>
            )}
          </Box>
        )}

        {activeTab === 1 && (
          <Box>
            {mismatches.length === 0 ? (
              <Alert severity="info">No discrepancies found. Run reconciliation to check for mismatches.</Alert>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Wager Code</TableCell>
                      <TableCell align="right">GSC Bet</TableCell>
                      <TableCell align="right">Local Bet</TableCell>
                      <TableCell align="right">GSC Prize</TableCell>
                      <TableCell align="right">Local Prize</TableCell>
                      <TableCell>GSC Status</TableCell>
                      <TableCell>Local Status</TableCell>
                      <TableCell align="center">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {mismatches.map((mismatch) => (
                      <TableRow key={mismatch.wagerCode} hover>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
                            {mismatch.wagerCode}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">{mismatch.gsc.betAmount}</TableCell>
                        <TableCell align="right">
                          <Typography
                            color={mismatch.gsc.betAmount !== mismatch.local.betAmount ? 'error' : 'inherit'}
                          >
                            {mismatch.local.betAmount}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">{mismatch.gsc.prizeAmount}</TableCell>
                        <TableCell align="right">
                          <Typography
                            color={mismatch.gsc.prizeAmount !== mismatch.local.prizeAmount ? 'error' : 'inherit'}
                          >
                            {mismatch.local.prizeAmount}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Chip label={mismatch.gsc.status} size="small" />
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={mismatch.local.status}
                            size="small"
                            color={mismatch.gsc.status !== mismatch.local.status ? 'error' : 'default'}
                          />
                        </TableCell>
                        <TableCell align="center">
                          <Button size="small" variant="outlined">
                            Resolve
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>
        )}
      </CardContent>
    </Card>
  );
};

export default GscReconciliation;
