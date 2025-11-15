import type { FC } from 'react';
import { Box, Container, Typography } from '@mui/material';
import LoginForm from '../features/auth/LoginForm';

const LoginPage: FC = () => {
  return (
    <Container maxWidth="sm">
      <Box
        sx={{
          marginTop: 8,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        <Typography component="h1" variant="h4" gutterBottom>
          Nexus Games Admin Portal
        </Typography>
        <LoginForm />
      </Box>
    </Container>
  );
};

export default LoginPage;
