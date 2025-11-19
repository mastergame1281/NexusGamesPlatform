import { useState, useEffect } from 'react';
import type { FC } from 'react';
import { Box, Typography, Paper, TablePagination, CircularProgress, Alert } from '@mui/material';
import PlayerTable from '../components/players/PlayerTable';
import type { Player } from '../components/players/PlayerTable';
import PlayerFiltersComponent from '../components/players/PlayerFilters';
import type { PlayerFilters } from '../components/players/PlayerFilters';
import adminApiClient from '../services/apiClient';

const PlayersPage: FC = () => {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [totalCount, setTotalCount] = useState(0);
  const [filters, setFilters] = useState<PlayerFilters>({
    search: '',
    status: '',
    kycStatus: '',
    dateFrom: '',
    dateTo: '',
  });
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const fetchPlayers = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await adminApiClient.getPlayers({
        page: page + 1,
        limit: rowsPerPage,
        status: filters.status || undefined,
        search: filters.search || undefined,
      });

      // Transform API response to match Player interface
      const playersData = data.data || data.players || [];
      const transformedPlayers: Player[] = playersData.map((p: { id: string; firstName: string; lastName: string; email: string; status: string; createdAt: string }) => ({
        id: p.id,
        name: `${p.firstName} ${p.lastName}`,
        email: p.email,
        status: p.status as 'Active' | 'Suspended' | 'Pending',
        balance: 0, // Will be fetched from wallet service
        totalDeposits: 0,
        totalWithdrawals: 0,
        joinedDate: new Date(p.createdAt).toLocaleDateString(),
        kycStatus: 'Pending' as 'Verified' | 'Pending' | 'Rejected',
      }));

      setPlayers(transformedPlayers);
      setTotalCount(data.total || transformedPlayers.length);
    } catch (err) {
      console.error('[PlayersPage] Failed to fetch players:', err);
      const errorMessage = err instanceof Error ? err.message : 'Failed to load players';
      setError(errorMessage);
      setPlayers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlayers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, rowsPerPage]);

  const handleFilterChange = (newFilters: PlayerFilters) => {
    setFilters(newFilters);
  };

  const handleSearch = () => {
    setPage(0);
    fetchPlayers();
  };

  const handleReset = () => {
    setFilters({
      search: '',
      status: '',
      kycStatus: '',
      dateFrom: '',
      dateTo: '',
    });
  };

  const handleView = (id: string) => {
    console.log('View player:', id);
  };

  const handleEdit = (id: string) => {
    console.log('Edit player:', id);
  };

  const handleBlock = (id: string) => {
    console.log('Block player:', id);
  };

  const handleChangePage = (_event: unknown, newPage: number) => {
    setPage(newPage);
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRowsPerPage(parseInt(event.target.value, 10));
    setPage(0);
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '400px' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom sx={{ mb: 3 }}>
        Player Management
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      <Paper sx={{ p: 3, mb: 3 }}>
        <PlayerFiltersComponent
          filters={filters}
          onFilterChange={handleFilterChange}
          onSearch={handleSearch}
          onReset={handleReset}
        />
      </Paper>

      <PlayerTable
        players={players}
        onView={handleView}
        onEdit={handleEdit}
        onBlock={handleBlock}
      />

      <Paper sx={{ mt: 2 }}>
        <TablePagination
          component="div"
          count={totalCount}
          page={page}
          onPageChange={handleChangePage}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={handleChangeRowsPerPage}
          rowsPerPageOptions={[5, 10, 25]}
        />
      </Paper>
    </Box>
  );
};

export default PlayersPage;
