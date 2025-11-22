import { useState, type FC } from 'react';
import {
  Card,
  CardContent,
  Typography,
  TextField,
  Button,
  Box,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  Chip,
  IconButton,
  InputAdornment,
} from '@mui/material';
import { Save, Visibility, VisibilityOff, CheckCircle, Error } from '@mui/icons-material';

interface GscConfig {
  environment: 'staging' | 'production';
  operatorCode: string;
  secretKey: string;
  callbackUrl: string;
  defaultCurrency: string;
  ipWhitelist: string;
}

const GscConfiguration: FC = () => {
  const [config, setConfig] = useState<GscConfig>({
    environment: 'staging',
    operatorCode: '',
    secretKey: '',
    callbackUrl: '',
    defaultCurrency: 'USD',
    ipWhitelist: '',
  });
  const [showSecret, setShowSecret] = useState(false);
  const [saving, setSaving] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'disconnected' | 'unknown'>('unknown');

  const handleSave = async () => {
    setSaving(true);
    try {
      // TODO: Call API to save configuration
      await new Promise(resolve => setTimeout(resolve, 1000));
      setConnectionStatus('connected');
    } catch {
      setConnectionStatus('disconnected');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    try {
      // TODO: Call API to test GSC connection
      await new Promise(resolve => setTimeout(resolve, 500));
      setConnectionStatus('connected');
    } catch {
      setConnectionStatus('disconnected');
    }
  };

  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Typography variant="h6">GSC Aggregator Configuration</Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {connectionStatus === 'connected' && (
              <Chip icon={<CheckCircle />} label="Connected" color="success" size="small" />
            )}
            {connectionStatus === 'disconnected' && (
              <Chip icon={<Error />} label="Disconnected" color="error" size="small" />
            )}
          </Box>
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <FormControl fullWidth size="small">
            <InputLabel>Environment</InputLabel>
            <Select
              value={config.environment}
              label="Environment"
              onChange={(e) => setConfig({ ...config, environment: e.target.value as 'staging' | 'production' })}
            >
              <MenuItem value="staging">Staging</MenuItem>
              <MenuItem value="production">Production</MenuItem>
            </Select>
          </FormControl>

          <TextField
            label="Operator Code"
            value={config.operatorCode}
            onChange={(e) => setConfig({ ...config, operatorCode: e.target.value })}
            size="small"
            fullWidth
            inputProps={{ maxLength: 4 }}
            helperText="4-character alphanumeric code from GSC"
          />

          <TextField
            label="Secret Key"
            type={showSecret ? 'text' : 'password'}
            value={config.secretKey}
            onChange={(e) => setConfig({ ...config, secretKey: e.target.value })}
            size="small"
            fullWidth
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton onClick={() => setShowSecret(!showSecret)} edge="end" size="small">
                    {showSecret ? <VisibilityOff /> : <Visibility />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />

          <TextField
            label="Callback URL"
            value={config.callbackUrl}
            onChange={(e) => setConfig({ ...config, callbackUrl: e.target.value })}
            size="small"
            fullWidth
            placeholder="https://api.yourdomain.com/v1/api/seamless"
            helperText="Base URL for GSC callback endpoints"
          />

          <FormControl fullWidth size="small">
            <InputLabel>Default Currency</InputLabel>
            <Select
              value={config.defaultCurrency}
              label="Default Currency"
              onChange={(e) => setConfig({ ...config, defaultCurrency: e.target.value })}
            >
              <MenuItem value="USD">USD</MenuItem>
              <MenuItem value="EUR">EUR</MenuItem>
              <MenuItem value="GBP">GBP</MenuItem>
              <MenuItem value="THB">THB</MenuItem>
              <MenuItem value="IDR">IDR</MenuItem>
              <MenuItem value="VND">VND</MenuItem>
              <MenuItem value="MYR">MYR</MenuItem>
              <MenuItem value="PHP">PHP</MenuItem>
            </Select>
          </FormControl>

          <TextField
            label="IP Whitelist"
            value={config.ipWhitelist}
            onChange={(e) => setConfig({ ...config, ipWhitelist: e.target.value })}
            size="small"
            fullWidth
            multiline
            rows={3}
            placeholder="Enter IP addresses, one per line"
            helperText="GSC server IPs allowed to make callbacks"
          />

          {config.environment === 'production' && (
            <Alert severity="warning">
              You are configuring production environment. Please ensure all settings are correct before saving.
            </Alert>
          )}

          <Box sx={{ display: 'flex', gap: 2, mt: 1 }}>
            <Button
              variant="outlined"
              onClick={handleTestConnection}
              disabled={!config.operatorCode || !config.secretKey}
            >
              Test Connection
            </Button>
            <Button
              variant="contained"
              startIcon={<Save />}
              onClick={handleSave}
              disabled={saving || !config.operatorCode || !config.secretKey}
            >
              {saving ? 'Saving...' : 'Save Configuration'}
            </Button>
          </Box>
        </Box>
      </CardContent>
    </Card>
  );
};

export default GscConfiguration;
