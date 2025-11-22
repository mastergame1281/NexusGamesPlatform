import { useState, useEffect, type FC } from 'react';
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
  Button,
  Box,
  Chip,
  CircularProgress,
  LinearProgress,
  IconButton,
  Tooltip,
} from '@mui/material';
import { Sync, SyncAll, Preview, CheckCircle, Error, Schedule } from '@mui/icons-material';

interface ProductSyncStatus {
  productCode: number;
  productName: string;
  gamesTotal: number;
  gamesActive: number;
  lastSyncAt: string | null;
  syncStatus: 'pending' | 'in_progress' | 'completed' | 'failed';
  errorMessage?: string;
}

const mockProducts: ProductSyncStatus[] = [
  { productCode: 1002, productName: 'Evolution Gaming', gamesTotal: 189, gamesActive: 185, lastSyncAt: '2024-01-15T10:30:00Z', syncStatus: 'completed' },
  { productCode: 1006, productName: 'Pragmatic Play', gamesTotal: 312, gamesActive: 308, lastSyncAt: '2024-01-15T10:30:00Z', syncStatus: 'completed' },
  { productCode: 1007, productName: 'PG Soft', gamesTotal: 145, gamesActive: 142, lastSyncAt: '2024-01-14T08:00:00Z', syncStatus: 'completed' },
  { productCode: 1091, productName: 'JILI', gamesTotal: 98, gamesActive: 95, lastSyncAt: null, syncStatus: 'pending' },
  { productCode: 1009, productName: 'CQ9 Gaming', gamesTotal: 0, gamesActive: 0, lastSyncAt: '2024-01-10T12:00:00Z', syncStatus: 'failed', errorMessage: 'Connection timeout' },
];

const getStatusColor = (status: string) => {
  switch (status) {
    case 'completed': return 'success';
    case 'in_progress': return 'info';
    case 'pending': return 'warning';
    case 'failed': return 'error';
    default: return 'default';
  }
};

const getStatusIcon = (status: string) => {
  switch (status) {
    case 'completed': return <CheckCircle fontSize="small" />;
    case 'in_progress': return <CircularProgress size={16} />;
    case 'pending': return <Schedule fontSize="small" />;
    case 'failed': return <Error fontSize="small" />;
    default: return null;
  }
};

const GscGameSync: FC = () => {
  const [products, setProducts] = useState<ProductSyncStatus[]>(mockProducts);
  const [syncing, setSyncing] = useState<Record<number, boolean>>({});
  const [syncingAll, setSyncingAll] = useState(false);

  const handleSync = async (productCode: number) => {
    setSyncing(prev => ({ ...prev, [productCode]: true }));

    // Update status to in_progress
    setProducts(prev => prev.map(p =>
      p.productCode === productCode ? { ...p, syncStatus: 'in_progress' } : p
    ));

    try {
      // TODO: Call API to sync product
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Update status to completed
      setProducts(prev => prev.map(p =>
        p.productCode === productCode
          ? { ...p, syncStatus: 'completed', lastSyncAt: new Date().toISOString(), gamesTotal: p.gamesTotal + 5, gamesActive: p.gamesActive + 3 }
          : p
      ));
    } catch {
      setProducts(prev => prev.map(p =>
        p.productCode === productCode ? { ...p, syncStatus: 'failed', errorMessage: 'Sync failed' } : p
      ));
    } finally {
      setSyncing(prev => ({ ...prev, [productCode]: false }));
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);

    for (const product of products) {
      await handleSync(product.productCode);
    }

    setSyncingAll(false);
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return 'Never';
    return new Date(dateStr).toLocaleString();
  };

  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography variant="h6">Game Catalog Sync</Typography>
          <Button
            variant="contained"
            startIcon={syncingAll ? <CircularProgress size={16} color="inherit" /> : <SyncAll />}
            onClick={handleSyncAll}
            disabled={syncingAll}
            size="small"
          >
            {syncingAll ? 'Syncing All...' : 'Sync All Products'}
          </Button>
        </Box>

        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Provider</TableCell>
                <TableCell>Code</TableCell>
                <TableCell align="right">Total</TableCell>
                <TableCell align="right">Active</TableCell>
                <TableCell>Last Sync</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="center">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {products.map((product) => (
                <TableRow key={product.productCode} hover>
                  <TableCell>{product.productName}</TableCell>
                  <TableCell>{product.productCode}</TableCell>
                  <TableCell align="right">{product.gamesTotal}</TableCell>
                  <TableCell align="right">{product.gamesActive}</TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary">
                      {formatDate(product.lastSyncAt)}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Tooltip title={product.errorMessage || ''}>
                      <Chip
                        icon={getStatusIcon(product.syncStatus)}
                        label={product.syncStatus}
                        size="small"
                        color={getStatusColor(product.syncStatus)}
                      />
                    </Tooltip>
                  </TableCell>
                  <TableCell align="center">
                    <Box sx={{ display: 'flex', justifyContent: 'center', gap: 0.5 }}>
                      <Tooltip title="Preview Games">
                        <IconButton size="small">
                          <Preview fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Sync Now">
                        <IconButton
                          size="small"
                          onClick={() => handleSync(product.productCode)}
                          disabled={syncing[product.productCode]}
                        >
                          {syncing[product.productCode] ? (
                            <CircularProgress size={16} />
                          ) : (
                            <Sync fontSize="small" />
                          )}
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        <Box sx={{ mt: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            Total: {products.reduce((sum, p) => sum + p.gamesTotal, 0)} games from {products.length} providers
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
};

export default GscGameSync;
