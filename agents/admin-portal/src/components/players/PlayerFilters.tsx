import type { FC } from 'react';
import {
  Box,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Button,
  Grid,
} from '@mui/material';
import { Search as SearchIcon, FilterList as FilterIcon } from '@mui/icons-material';

export interface PlayerFilters {
  search: string;
  status: string;
  kycStatus: string;
  dateFrom: string;
  dateTo: string;
}

interface PlayerFiltersProps {
  filters: PlayerFilters;
  onFilterChange: (filters: PlayerFilters) => void;
  onSearch: () => void;
  onReset: () => void;
}

const PlayerFiltersComponent: FC<PlayerFiltersProps> = ({
  filters,
  onFilterChange,
  onSearch,
  onReset,
}) => {
  const handleChange = (field: keyof PlayerFilters, value: string) => {
    onFilterChange({ ...filters, [field]: value });
  };

  return (
    <Box sx={{ mb: 3 }}>
      <Grid container spacing={2} alignItems="center">
        <Grid size={{ xs: 12, md: 4 }}>
          <TextField
            fullWidth
            label="Search"
            placeholder="Name, Email, ID..."
            value={filters.search}
            onChange={(e) => handleChange('search', e.target.value)}
            InputProps={{
              startAdornment: <SearchIcon sx={{ mr: 1, color: 'action.active' }} />,
            }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
          <FormControl fullWidth>
            <InputLabel>Status</InputLabel>
            <Select
              value={filters.status}
              label="Status"
              onChange={(e) => handleChange('status', e.target.value)}
            >
              <MenuItem value="">All</MenuItem>
              <MenuItem value="Active">Active</MenuItem>
              <MenuItem value="Suspended">Suspended</MenuItem>
              <MenuItem value="Pending">Pending</MenuItem>
            </Select>
          </FormControl>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
          <FormControl fullWidth>
            <InputLabel>KYC Status</InputLabel>
            <Select
              value={filters.kycStatus}
              label="KYC Status"
              onChange={(e) => handleChange('kycStatus', e.target.value)}
            >
              <MenuItem value="">All</MenuItem>
              <MenuItem value="Verified">Verified</MenuItem>
              <MenuItem value="Pending">Pending</MenuItem>
              <MenuItem value="Rejected">Rejected</MenuItem>
            </Select>
          </FormControl>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
          <TextField
            fullWidth
            label="From Date"
            type="date"
            value={filters.dateFrom}
            onChange={(e) => handleChange('dateFrom', e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
          <TextField
            fullWidth
            label="To Date"
            type="date"
            value={filters.dateTo}
            onChange={(e) => handleChange('dateTo', e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
        </Grid>
      </Grid>
      <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
        <Button
          variant="contained"
          startIcon={<FilterIcon />}
          onClick={onSearch}
        >
          Apply Filters
        </Button>
        <Button variant="outlined" onClick={onReset}>
          Reset
        </Button>
      </Box>
    </Box>
  );
};

export default PlayerFiltersComponent;
