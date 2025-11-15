# Nexus Games Admin Portal

Comprehensive admin dashboard for managing the Nexus Games platform.

## Tech Stack

- **React 18** with TypeScript
- **Material-UI** for UI components
- **Redux Toolkit** for state management
- **React Query** for server state
- **React Router** for navigation
- **Recharts** for data visualization
- **Vite** for build tooling

## Features Implemented

### Week 1 Deliverables ✅

- ✅ Admin dashboard layout with sidebar navigation
- ✅ Authentication system (login/logout)
- ✅ Protected routes
- ✅ Redux store setup
- ✅ React Query integration
- ✅ Material-UI theming
- ✅ Responsive layout with mobile drawer
- ✅ Basic player management page structure
- ✅ Dashboard metrics cards

## Getting Started

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

## Development Server

The app runs at `http://localhost:5173`

## Project Structure

```
src/
├── components/
│   ├── layout/           # Layout components (DashboardLayout)
│   ├── dashboard/        # Dashboard-specific components
│   ├── players/          # Player management components
│   ├── games/            # Game management components
│   ├── financial/        # Financial components
│   ├── compliance/       # Compliance tools
│   ├── reports/          # Reporting components
│   └── common/           # Shared components (ProtectedRoute)
├── features/
│   ├── auth/             # Authentication feature (slice, LoginForm)
│   ├── dashboard/        # Dashboard feature
│   ├── players/          # Player management feature
│   └── ...
├── pages/                # Route pages
│   ├── LoginPage.tsx
│   ├── DashboardPage.tsx
│   └── PlayersPage.tsx
├── store/                # Redux store configuration
├── hooks/                # Custom hooks (useAppDispatch, useAppSelector)
├── types/                # TypeScript type definitions
├── services/             # API services
└── utils/                # Utility functions
```

## Authentication

Demo login - any email/password combination works.

Production should integrate with:
- Backend auth API
- JWT token management
- Role-based access control

## Next Steps

### Week 2 Focus
- [ ] Financial management interface
- [ ] Game configuration UI
- [ ] Transaction monitoring
- [ ] Enhanced analytics charts

### Week 3 Focus
- [ ] Compliance tools (KYC/AML)
- [ ] Reporting system
- [ ] Communication center
- [ ] Real-time WebSocket integration

### Week 4 Focus
- [ ] Advanced analytics with Recharts
- [ ] System administration
- [ ] Testing & optimization
- [ ] Production deployment

## API Integration

Currently using demo data. To integrate with backend:

1. Create API service in `src/services/`
2. Use React Query hooks for data fetching
3. Configure base URL in environment variables
4. Add auth token to requests

Example:
```typescript
// src/services/api.ts
import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
```

## Environment Variables

Create `.env` file:
```
VITE_API_URL=http://localhost:3000/api
VITE_WS_URL=ws://localhost:3000
```

## Available Routes

- `/login` - Login page
- `/dashboard` - Main dashboard
- `/players` - Player management
- `/games` - Game management
- `/financial` - Financial operations
- `/compliance` - Compliance tools
- `/reports` - Reports center
- `/settings` - System settings
