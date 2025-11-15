import { useState } from 'react';
import type { FC } from 'react';
import { Box, Typography, Paper, TablePagination } from '@mui/material';
import PlayerTable from '../components/players/PlayerTable';
import type { Player } from '../components/players/PlayerTable';
import PlayerFiltersComponent from '../components/players/PlayerFilters';
import type { PlayerFilters } from '../components/players/PlayerFilters';

// Mock data
const mockPlayers: Player[] = [
  {
    id: '1',
    name: 'John Doe',
    email: 'john.doe@example.com',
    status: 'Active',
    balance: 1250,
    totalDeposits: 5000,
    totalWithdrawals: 3750,
    joinedDate: '2024-01-15',
    kycStatus: 'Verified',
  },
  {
    id: '2',
    name: 'Jane Smith',
    email: 'jane.smith@example.com',
    status: 'Active',
    balance: 3420,
    totalDeposits: 10000,
    totalWithdrawals: 6580,
    joinedDate: '2024-02-20',
    kycStatus: 'Verified',
  },
  {
    id: '3',
    name: 'Bob Wilson',
    email: 'bob.wilson@example.com',
    status: 'Suspended',
    balance: 0,
    totalDeposits: 2000,
    totalWithdrawals: 2000,
    joinedDate: '2024-03-10',
    kycStatus: 'Pending',
  },
  {
    id: '4',
    name: 'Alice Brown',
    email: 'alice.brown@example.com',
    status: 'Active',
    balance: 5670,
    totalDeposits: 15000,
    totalWithdrawals: 9330,
    joinedDate: '2024-01-05',
    kycStatus: 'Verified',
  },
  {
    id: '5',
    name: 'Charlie Davis',
    email: 'charlie.davis@example.com',
    status: 'Pending',
    balance: 100,
    totalDeposits: 100,
    totalWithdrawals: 0,
    joinedDate: '2024-11-14',
    kycStatus: 'Pending',
  },
];

const PlayersPage: FC = () => {
  const [filters, setFilters] = useState<PlayerFilters>({
    search: '',
    status: '',
    kycStatus: '',
    dateFrom: '',
    dateTo: '',
  });
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const handleFilterChange = (newFilters: PlayerFilters) => {
    setFilters(newFilters);
  };

  const handleSearch = () => {
    // Implement search logic
    console.log('Searching with filters:', filters);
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

  return (
    <Box>
      <Typography variant="h4" gutterBottom sx={{ mb: 3 }}>
        Player Management
      </Typography>

      <Paper sx={{ p: 3, mb: 3 }}>
        <PlayerFiltersComponent
          filters={filters}
          onFilterChange={handleFilterChange}
          onSearch={handleSearch}
          onReset={handleReset}
        />
      </Paper>

      <PlayerTable
        players={mockPlayers.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)}
        onView={handleView}
        onEdit={handleEdit}
        onBlock={handleBlock}
      />

      <Paper sx={{ mt: 2 }}>
        <TablePagination
          component="div"
          count={mockPlayers.length}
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
