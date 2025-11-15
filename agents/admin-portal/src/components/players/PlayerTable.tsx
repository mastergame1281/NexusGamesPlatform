import type { FC } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Avatar,
  Chip,
  IconButton,
  Tooltip,
} from '@mui/material';
import {
  Visibility as ViewIcon,
  Edit as EditIcon,
  Block as BlockIcon,
} from '@mui/icons-material';

export interface Player {
  id: string;
  name: string;
  email: string;
  status: 'Active' | 'Suspended' | 'Pending';
  balance: number;
  totalDeposits: number;
  totalWithdrawals: number;
  joinedDate: string;
  kycStatus: 'Verified' | 'Pending' | 'Rejected';
}

interface PlayerTableProps {
  players: Player[];
  onView: (id: string) => void;
  onEdit: (id: string) => void;
  onBlock: (id: string) => void;
}

const getStatusColor = (status: string) => {
  switch (status) {
    case 'Active':
      return 'success';
    case 'Suspended':
      return 'error';
    case 'Pending':
      return 'warning';
    default:
      return 'default';
  }
};

const getKYCColor = (status: string) => {
  switch (status) {
    case 'Verified':
      return 'success';
    case 'Pending':
      return 'warning';
    case 'Rejected':
      return 'error';
    default:
      return 'default';
  }
};

const PlayerTable: FC<PlayerTableProps> = ({ players, onView, onEdit, onBlock }) => {
  return (
    <TableContainer component={Paper}>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell>Player</TableCell>
            <TableCell>Email</TableCell>
            <TableCell>Status</TableCell>
            <TableCell align="right">Balance</TableCell>
            <TableCell align="right">Deposits</TableCell>
            <TableCell align="right">Withdrawals</TableCell>
            <TableCell>KYC</TableCell>
            <TableCell>Joined</TableCell>
            <TableCell align="center">Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {players.map((player) => (
            <TableRow key={player.id} hover>
              <TableCell>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Avatar sx={{ width: 32, height: 32 }}>
                    {player.name.charAt(0)}
                  </Avatar>
                  {player.name}
                </div>
              </TableCell>
              <TableCell>{player.email}</TableCell>
              <TableCell>
                <Chip label={player.status} size="small" color={getStatusColor(player.status) as any} />
              </TableCell>
              <TableCell align="right">${player.balance.toLocaleString()}</TableCell>
              <TableCell align="right">${player.totalDeposits.toLocaleString()}</TableCell>
              <TableCell align="right">${player.totalWithdrawals.toLocaleString()}</TableCell>
              <TableCell>
                <Chip label={player.kycStatus} size="small" color={getKYCColor(player.kycStatus) as any} />
              </TableCell>
              <TableCell>{player.joinedDate}</TableCell>
              <TableCell align="center">
                <Tooltip title="View Details">
                  <IconButton size="small" onClick={() => onView(player.id)}>
                    <ViewIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Edit Player">
                  <IconButton size="small" onClick={() => onEdit(player.id)}>
                    <EditIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Block/Suspend">
                  <IconButton size="small" onClick={() => onBlock(player.id)}>
                    <BlockIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
};

export default PlayerTable;
