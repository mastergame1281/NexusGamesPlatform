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

**Core Infrastructure:**
- ✅ Admin dashboard layout with sidebar navigation
- ✅ Authentication system (login/logout)
- ✅ Protected routes
- ✅ Redux store setup
- ✅ React Query integration
- ✅ Material-UI theming
- ✅ Responsive layout with mobile drawer

**Dashboard Analytics:**
- ✅ Real-time metrics with trend indicators
- ✅ Revenue & profit line charts
- ✅ Player activity bar charts
- ✅ Recent transactions table
- ✅ Color-coded status chips

**Player Management:**
- ✅ Advanced search and filter interface
- ✅ Player table with avatars and actions
- ✅ Pagination support
- ✅ View/Edit/Block player functionality
- ✅ KYC and status badges

### Week 2-3 Deliverables ✅

**Financial Management:**
- ✅ Transaction monitoring with real-time filters
- ✅ Payment method configuration (cards, bank, e-wallet, crypto)
- ✅ Financial stats dashboard (deposits, withdrawals, revenue)
- ✅ Transaction approval/rejection workflow
- ✅ Fee and limit management per payment method

**Game Management:**
- ✅ Game catalog with visual cards and filters
- ✅ Provider management (NetEnt, Evolution, Pragmatic, etc.)
- ✅ Game performance analytics charts
- ✅ Enable/disable games and providers
- ✅ RTP and popularity metrics
- ✅ Category-based organization (Slots, Table, Live)

**Compliance & KYC:**
- ✅ KYC review queue with document verification
- ✅ Risk scoring and priority flagging
- ✅ Approve/reject workflow
- ✅ Responsible gambling alerts
- ✅ Limit usage tracking with progress bars
- ✅ Session duration and loss limit warnings
- ✅ Player contact and restriction tools

**Reports Center:**
- ✅ Custom report builder with metric selection
- ✅ Multiple export formats (PDF, Excel, CSV)
- ✅ Date range selection (daily, weekly, monthly)
- ✅ Scheduled reports with automated delivery
- ✅ Preview and download functionality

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

## Next Steps (Week 4)

### Additional Enhancements
- [ ] Real-time WebSocket integration for live updates
- [ ] Advanced analytics dashboards with drill-down
- [ ] System administration and settings page
- [ ] User role and permission management
- [ ] Audit log viewer
- [ ] Email/SMS notification templates
- [ ] Bulk player operations
- [ ] Data export and import tools
- [ ] API integration with backend services
- [ ] Unit and integration testing
- [ ] Performance optimization
- [ ] Production deployment configuration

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
