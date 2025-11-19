import { useState } from 'react';
import type { FC } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Grid,
  TextField,
  MenuItem,
  Button,
  Box,
  Chip,
  FormGroup,
  FormControlLabel,
  Checkbox,
} from '@mui/material';
import { Download, Preview, Schedule } from '@mui/icons-material';

const ReportBuilder: FC = () => {
  const [config, setConfig] = useState({
    reportType: '',
    dateRange: '',
    format: 'PDF',
    metrics: [] as string[],
  });

  const reportTypes = [
    'Daily Revenue Report',
    'Player Activity Report',
    'Transaction Summary',
    'Game Performance',
    'Compliance Report',
    'Financial Reconciliation',
  ];

  const availableMetrics = [
    'Total Revenue',
    'Player Count',
    'Deposits',
    'Withdrawals',
    'Bets Placed',
    'Wins Paid',
    'Active Games',
    'Conversion Rate',
  ];

  const handleMetricToggle = (metric: string) => {
    setConfig(prev => ({
      ...prev,
      metrics: prev.metrics.includes(metric)
        ? prev.metrics.filter(m => m !== metric)
        : [...prev.metrics, metric]
    }));
  };

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Report Builder
        </Typography>

        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField
              fullWidth
              select
              label="Report Type"
              value={config.reportType}
              onChange={(e) => setConfig({ ...config, reportType: e.target.value })}
            >
              {reportTypes.map(type => (
                <MenuItem key={type} value={type}>{type}</MenuItem>
              ))}
            </TextField>
          </Grid>

          <Grid size={{ xs: 12, md: 3 }}>
            <TextField
              fullWidth
              select
              label="Date Range"
              value={config.dateRange}
              onChange={(e) => setConfig({ ...config, dateRange: e.target.value })}
            >
              <MenuItem value="today">Today</MenuItem>
              <MenuItem value="yesterday">Yesterday</MenuItem>
              <MenuItem value="last7days">Last 7 Days</MenuItem>
              <MenuItem value="last30days">Last 30 Days</MenuItem>
              <MenuItem value="thisMonth">This Month</MenuItem>
              <MenuItem value="custom">Custom Range</MenuItem>
            </TextField>
          </Grid>

          <Grid size={{ xs: 12, md: 3 }}>
            <TextField
              fullWidth
              select
              label="Format"
              value={config.format}
              onChange={(e) => setConfig({ ...config, format: e.target.value })}
            >
              <MenuItem value="PDF">PDF</MenuItem>
              <MenuItem value="Excel">Excel</MenuItem>
              <MenuItem value="CSV">CSV</MenuItem>
            </TextField>
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Typography variant="subtitle2" gutterBottom>
              Select Metrics
            </Typography>
            <FormGroup row>
              {availableMetrics.map(metric => (
                <FormControlLabel
                  key={metric}
                  control={
                    <Checkbox
                      checked={config.metrics.includes(metric)}
                      onChange={() => handleMetricToggle(metric)}
                    />
                  }
                  label={metric}
                />
              ))}
            </FormGroup>
          </Grid>

          {config.metrics.length > 0 && (
            <Grid size={{ xs: 12 }}>
              <Box sx={{ mb: 2 }}>
                <Typography variant="subtitle2" gutterBottom>Selected Metrics:</Typography>
                {config.metrics.map(metric => (
                  <Chip
                    key={metric}
                    label={metric}
                    onDelete={() => handleMetricToggle(metric)}
                    sx={{ mr: 1, mb: 1 }}
                  />
                ))}
              </Box>
            </Grid>
          )}

          <Grid size={{ xs: 12 }}>
            <Box sx={{ display: 'flex', gap: 2 }}>
              <Button variant="contained" startIcon={<Download />}>
                Generate Report
              </Button>
              <Button variant="outlined" startIcon={<Preview />}>
                Preview
              </Button>
              <Button variant="outlined" startIcon={<Schedule />}>
                Schedule
              </Button>
            </Box>
          </Grid>
        </Grid>
      </CardContent>
    </Card>
  );
};

export default ReportBuilder;
