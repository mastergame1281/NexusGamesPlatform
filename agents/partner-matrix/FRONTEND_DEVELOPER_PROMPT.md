# Affiliate Portal Frontend Developer Prompt

## Project Overview
Build a modern, responsive affiliate portal frontend for the NexusGames Partner Matrix platform. The backend APIs are already implemented with comprehensive affiliate management, real-time commission tracking, fraud detection, and performance analytics.

---

## Technical Stack Requirements

### Core Technologies
- **Framework**: React 18+ with TypeScript
- **State Management**: React Query (TanStack Query) for server state + Zustand for client state
- **Routing**: React Router v6
- **Styling**: TailwindCSS + shadcn/ui components
- **Charts**: Recharts or Chart.js
- **WebSocket**: socket.io-client for real-time updates
- **HTTP Client**: Axios with interceptors
- **Form Management**: React Hook Form + Zod validation
- **Date Handling**: date-fns
- **Notifications**: react-hot-toast
- **Icons**: Lucide React

### Build Tools
- Vite for fast development
- TypeScript strict mode
- ESLint + Prettier
- Husky for git hooks

---

## Backend API Endpoints Reference

### Base URL
```
http://localhost:3000/api/v1
```

### Authentication
```typescript
POST /auth/login
POST /auth/register
POST /auth/refresh-token
POST /auth/logout
```

### Dashboard & Analytics
```typescript
GET /dashboard/:affiliateId              // Basic dashboard stats
GET /analytics/kpis?affiliateId=&startDate=&endDate=  // KPIs
GET /analytics/cohorts?affiliateId=      // Cohort analysis
GET /analytics/top-performers?limit=10&metric=revenue  // Leaderboard
GET /analytics/campaign-roi?campaignId=  // Campaign ROI
GET /analytics/leaderboard               // All metrics leaderboard
```

### Real-Time Dashboard (WebSocket)
```typescript
WebSocket: ws://localhost:3000/dashboard

// Events to emit:
- subscribe: { affiliateId: string }
- unsubscribe: { affiliateId: string }
- refreshStats: { affiliateId: string }
- getTrend: { affiliateId: string, days: 7 | 30 }

// Events to listen:
- initialData: { stats, breakdown, conversions }
- statsUpdate: { stats, breakdown, conversions, newCommissions }
- trendData: { dailyData, totalEarnings, avgDailyEarnings }
- error: { message: string }
```

### Commission Management
```typescript
GET /commissions?affiliateId=&status=&startDate=&endDate=&page=1&limit=20
GET /commissions/summary?affiliateId=&period=2024-12
GET /commissions/:id
POST /commissions/approve-batch   // Body: { commissionIds: string[] }
```

### Payout Management
```typescript
GET /payouts?affiliateId=&status=
GET /payouts/status/:affiliateId
GET /payouts/history/:affiliateId
POST /payouts/request              // Request payout
```

### Fraud Alerts
```typescript
GET /fraud/alerts?page=0&limit=20&status=&type=&severity=&affiliateId=
GET /fraud/alerts/:id
PUT /fraud/alerts/:id/status       // Body: { status, resolution?, actionTaken? }
POST /fraud/verify/:alertId        // Body: { action: 'APPROVE'|'BLOCK'|'FLAG', reason? }
GET /fraud/statistics
```

### Campaigns & Marketing
```typescript
GET /campaigns?affiliateId=
POST /campaigns
PUT /campaigns/:id
GET /campaigns/:id/performance
GET /marketing/materials?type=
```

### Reports
```typescript
GET /reports/players?affiliateId=&startDate=&endDate=&status=&page=1
GET /reports/commissions?affiliateId=&period=
GET /reports/performance?affiliateId=&period=
```

---

## Feature Requirements

## 1. Authentication & Onboarding

### Login Page
- Email + password authentication
- "Remember me" checkbox
- Forgot password link
- JWT token management with refresh
- Redirect to dashboard after login
- Error handling with user-friendly messages

### Registration Flow
- Multi-step form:
  1. Basic info (company name, email, password)
  2. Contact details (phone, website)
  3. Payment preferences (method, account details)
  4. Terms & conditions acceptance
- Form validation with real-time feedback
- Password strength indicator
- Email verification

### Forgot Password
- Email input → Reset link sent
- Token-based password reset
- Password confirmation validation

---

## 2. Main Dashboard (Priority: HIGH)

### Overview Cards
Display key metrics with animated counters:
- **Today's Earnings**: Real-time commission total
- **Pending Commissions**: Amount awaiting approval
- **Active Players**: Count of players active in last 30 days
- **Conversion Rate**: Click-to-registration percentage

### Real-Time Commission Chart
- Line chart showing hourly earnings for today
- Toggle between 7-day and 30-day trend views
- Multiple series: Total, Pending, Approved, Paid
- Hover tooltips with detailed breakdowns
- WebSocket integration for live updates

### Commission Breakdown Widget
Three cards showing:
- **Pending**: Amount + count with orange accent
- **Approved**: Amount + count with yellow accent
- **Paid**: Amount + count with green accent
- Animated progress bars

### Live Conversion Feed
- Real-time list of recent conversions
- Show: Masked player ID, amount, timestamp, status
- Auto-scroll with smooth animations
- WebSocket updates
- Max 10 visible items

### Quick Actions
- Request Payout (if balance > threshold)
- Create Campaign
- Generate Tracking Link
- View Reports

### Connection Status Indicator
- Live/Disconnected status with colored dot
- Show reconnecting state
- Manual refresh button

---

## 3. Commission Management

### Commission List
**Table columns:**
- Date
- Player ID (masked)
- Commission Type (CPA, Rev Share, Hybrid)
- Gross Revenue
- Net Revenue
- Commission Amount
- Status (badge)
- Actions (view details)

**Filters:**
- Status: All, Pending, Approved, Paid
- Date range picker
- Commission type
- Min/max amount

**Bulk Actions:**
- Select multiple (for admin)
- Export to CSV/Excel
- Print statement

### Commission Details Modal
Show complete breakdown:
- Player attribution info
- Deal details
- Product breakdown (Casino, Sports, Poker)
- Deductions
- Payment info (if paid)
- Timeline/history

### Commission Summary
- Period selector (This month, Last month, Custom)
- Total earned
- Breakdown by type
- Breakdown by status
- Chart showing trend

---

## 4. Analytics & Reports (Priority: HIGH)

### Performance Dashboard

**KPI Cards:**
- Clicks (last 30 days)
- Registrations
- FTDs (First Time Deposits)
- Total Revenue
- Average Player Value
- Lifetime Value Estimate
- Active Players

**Conversion Funnel:**
- Visual funnel chart showing:
  - Clicks → Registrations (%)
  - Registrations → FTDs (%)
  - FTDs → Active Players (%)

**Traffic Sources:**
- Pie chart of click sources
- Table with source, clicks, conversions, CR%

**Top Campaigns:**
- List of campaigns sorted by performance
- Show: Name, clicks, conversions, revenue, ROI
- Visual ROI indicator (profit/loss)

### Cohort Analysis
**Retention Chart:**
- Heatmap showing cohorts by registration month
- Columns: M0, M1, M2, M3... (months since registration)
- Color intensity based on retention %
- Show revenue per cohort

**Cohort Details Table:**
- Cohort month
- Player count
- Total revenue
- Avg revenue per player
- Retention curve graph

### Player Reports
**Filters:**
- Date range
- Status: Active, Inactive
- Min/max deposit
- Search by player ID

**Table columns:**
- Player ID (masked)
- Registration date
- First deposit date & amount
- Total bets
- Total wins
- GGR (Gross Gaming Revenue)
- Status
- Last activity

**Summary:**
- Total players
- Active vs Inactive
- Total deposits
- Total GGR

**Export:**
- Excel, CSV, PDF options

---

## 5. Campaign Management

### Campaign List
**Card view with:**
- Campaign name
- Status badge (Active, Paused, Ended)
- Date range
- Budget vs Spent
- Progress bar
- Key metrics: Clicks, Conversions, Revenue, ROI

**Actions:**
- Create new campaign
- Edit/Pause/Resume
- Duplicate
- View detailed analytics

### Create/Edit Campaign Form
**Fields:**
- Campaign name
- Description
- Start/End date
- Budget (optional)
- UTM parameters (source, medium, campaign)
- Target CPA (optional)

**Preview:**
- Show generated tracking URL
- QR code generator

### Campaign Analytics
- Performance over time (line chart)
- Geographic distribution (map or table)
- Device breakdown (pie chart)
- Top converting creatives
- Hour-of-day heatmap
- ROI calculation vs target

---

## 6. Marketing Materials

### Material Library
**Grid view of:**
- Banners (various sizes)
- Landing pages
- Email templates
- Social media assets

**Each item shows:**
- Preview thumbnail
- Name & description
- Dimensions (for banners)
- Performance stats (impressions, clicks, conversions)
- Tracking URL

**Actions:**
- Copy tracking URL
- Download asset
- Preview in new tab
- View stats

**Filters:**
- Type (Banner, Landing Page, etc.)
- Size (for banners)
- Performance (high, medium, low)

### Link Generator
**Form:**
- Base URL (operator site)
- Campaign selector
- Custom parameters
- Sub-ID input

**Output:**
- Generated tracking link
- Short URL option
- QR code
- Copy button with confirmation toast

---

## 7. Payout Management

### Payout Status Card
Show current status:
- **Pending Balance**: Amount available for payout
- **Minimum Threshold**: Amount needed to request payout
- **Progress bar** to threshold
- **Next Payout Date**: Estimated
- **Last Payout**: Amount and date

**Request Payout Button:**
- Enabled only if balance >= threshold
- Opens confirmation modal

### Payout Request Modal
**Steps:**
1. **Confirm Amount**: Show amount, fees, net amount
2. **Select Method**: Bank Transfer, PayPal, Crypto, etc.
3. **Account Details**: Form based on selected method
   - Bank: Account number, routing, SWIFT, etc.
   - PayPal: Email
   - Crypto: Wallet address, network
4. **Review & Submit**: Summary with T&Cs checkbox

**Validation:**
- Real-time account detail validation
- Duplicate request prevention

### Payout History
**Table with:**
- Date requested
- Amount
- Method
- Status (Pending, Processing, Completed, Failed)
- Transaction ID (if completed)
- Actions (view details, download receipt)

**Filters:**
- Status
- Date range
- Method

---

## 8. Fraud Alerts (Admin/High-Risk Affiliates)

### Alert Dashboard
**Summary Cards:**
- Total alerts (last 7 days)
- By severity: Critical, High, Medium, Low
- By status: Pending, Investigating, Resolved
- By type: Click Fraud, Velocity, etc.

### Alert List
**Table columns:**
- Alert ID
- Type (badge with icon)
- Severity (color-coded)
- Description
- Risk Score (0-100 with progress bar)
- Affiliate ID (if applicable)
- Created date
- Status
- Actions (view, verify)

**Filters:**
- Status
- Type
- Severity
- Date range
- Search

**Real-time updates:**
- WebSocket integration for new alerts
- Toast notifications for high-severity alerts

### Alert Details Modal
**Information:**
- Full description
- Risk score breakdown
- Detection details (from each detector)
- Related data (IP, device fingerprint, etc.)
- Timeline of status changes

**Actions (for admin):**
- Change status
- Verify transaction (Approve/Block/Flag)
- Add notes
- Assign to user

---

## 9. Profile & Settings

### Profile Tab
**Sections:**
- Company information
- Contact details
- Affiliate code & tier level
- KYC status with documents upload

### Payment Settings
**Sections:**
- Preferred payment method
- Account details management
- Minimum payout threshold (if configurable)
- Payment history link

### Security Tab
- Change password form
- Two-factor authentication toggle
- API key generation (for advanced users)
- Active sessions list

### Notification Preferences
**Toggles for:**
- Commission approved
- Payment processed
- New player registered
- Campaign performance alerts
- Fraud alerts
- System announcements

### API Integration (Advanced)
- API documentation link
- Webhooks configuration
- Postback URLs for events

---

## 10. Reports & Downloads

### Report Builder
**Select:**
- Report type (Players, Commissions, Performance, Traffic)
- Date range
- Filters specific to report type
- Format (Excel, CSV, PDF)
- Email option (schedule or one-time)

### Scheduled Reports
**List of:**
- Report name
- Type
- Schedule (Daily, Weekly, Monthly)
- Recipients
- Last sent date
- Actions (edit, pause, delete)

**Create Schedule:**
- Report configuration
- Frequency selector
- Time picker
- Email recipients (comma-separated)

---

## Design System Specifications

### Color Palette
```css
/* Primary - Blue */
--primary-50: #eff6ff;
--primary-500: #3b82f6;
--primary-600: #2563eb;
--primary-700: #1d4ed8;

/* Success - Green */
--success-50: #f0fdf4;
--success-500: #22c55e;
--success-600: #16a34a;

/* Warning - Yellow/Orange */
--warning-50: #fff7ed;
--warning-500: #f59e0b;
--warning-600: #d97706;

/* Error - Red */
--error-50: #fef2f2;
--error-500: #ef4444;
--error-600: #dc2626;

/* Neutral - Gray */
--gray-50: #f9fafb;
--gray-100: #f3f4f6;
--gray-200: #e5e7eb;
--gray-500: #6b7280;
--gray-700: #374151;
--gray-900: #111827;
```

### Typography
```css
/* Font Family */
font-family: 'Inter', -apple-system, system-ui, sans-serif;

/* Font Sizes */
--text-xs: 0.75rem;    /* 12px */
--text-sm: 0.875rem;   /* 14px */
--text-base: 1rem;     /* 16px */
--text-lg: 1.125rem;   /* 18px */
--text-xl: 1.25rem;    /* 20px */
--text-2xl: 1.5rem;    /* 24px */
--text-3xl: 1.875rem;  /* 30px */
```

### Spacing
Use Tailwind's spacing scale (4px base unit)

### Shadows
```css
--shadow-sm: 0 1px 2px 0 rgb(0 0 0 / 0.05);
--shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1);
--shadow-md: 0 4px 6px -1px rgb(0 0 0 / 0.1);
--shadow-lg: 0 10px 15px -3px rgb(0 0 0 / 0.1);
```

### Components Styling Guide

**Cards:**
- White background
- Rounded corners (8px)
- Shadow-sm
- Padding: 24px
- Hover: shadow-md transition

**Buttons:**
- Primary: Blue background, white text
- Secondary: Gray border, gray text
- Success: Green background, white text
- Danger: Red background, white text
- Heights: sm (32px), md (40px), lg (48px)
- Rounded: 6px
- Font weight: 500

**Badges:**
- Small, rounded-full
- Status colors:
  - PENDING: orange
  - APPROVED: blue
  - PAID: green
  - ACTIVE: green
  - SUSPENDED: red
  - CANCELLED: gray

**Tables:**
- Striped rows (even: gray-50)
- Hover: gray-100
- Header: sticky, gray-100 background
- Cell padding: 12px 16px
- Border: 1px solid gray-200

**Forms:**
- Label: gray-700, font-medium, mb-2
- Input: border gray-300, focus:border-blue-500
- Error: red-500 text below input
- Required indicator: red asterisk

---

## State Management Architecture

### React Query (Server State)
```typescript
// Example queries
const useDashboardStats = (affiliateId: string) =>
  useQuery({
    queryKey: ['dashboard', affiliateId],
    queryFn: () => api.getDashboardStats(affiliateId),
    refetchInterval: 60000, // Refetch every minute
  });

const useCommissions = (filters: CommissionFilters) =>
  useQuery({
    queryKey: ['commissions', filters],
    queryFn: () => api.getCommissions(filters),
    keepPreviousData: true,
  });

// Example mutations
const useRequestPayout = () =>
  useMutation({
    mutationFn: api.requestPayout,
    onSuccess: () => {
      queryClient.invalidateQueries(['payouts']);
      toast.success('Payout requested successfully');
    },
  });
```

### Zustand (Client State)
```typescript
interface AppStore {
  user: User | null;
  setUser: (user: User | null) => void;

  sidebarOpen: boolean;
  toggleSidebar: () => void;

  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;

  notifications: Notification[];
  addNotification: (notification: Notification) => void;
  removeNotification: (id: string) => void;
}
```

---

## WebSocket Integration

### Connection Manager
```typescript
class WebSocketManager {
  private socket: Socket | null = null;

  connect(affiliateId: string) {
    this.socket = io('ws://localhost:3000/dashboard', {
      transports: ['websocket'],
    });

    this.socket.on('connect', () => {
      this.socket?.emit('subscribe', { affiliateId });
    });

    this.socket.on('statsUpdate', (data) => {
      // Update React Query cache
      queryClient.setQueryData(['realtimeStats', affiliateId], data);
    });
  }

  disconnect() {
    this.socket?.disconnect();
  }
}
```

### Real-Time Updates Hook
```typescript
const useRealtimeStats = (affiliateId: string) => {
  const queryClient = useQueryClient();

  useEffect(() => {
    const ws = new WebSocketManager();
    ws.connect(affiliateId);

    return () => ws.disconnect();
  }, [affiliateId]);

  return useQuery({
    queryKey: ['realtimeStats', affiliateId],
    queryFn: () => api.getRealtimeStats(affiliateId),
  });
};
```

---

## Routing Structure

```typescript
/                          → Redirect to /dashboard or /login
/login                     → Login page
/register                  → Registration flow
/forgot-password           → Password reset
/reset-password/:token     → Password reset form

/dashboard                 → Main dashboard (authenticated)
/commissions               → Commission list
/commissions/:id           → Commission details

/analytics                 → Analytics dashboard
/analytics/cohorts         → Cohort analysis
/analytics/campaigns       → Campaign analytics

/campaigns                 → Campaign list
/campaigns/new             → Create campaign
/campaigns/:id             → Campaign details
/campaigns/:id/edit        → Edit campaign

/marketing                 → Marketing materials library
/marketing/link-generator  → Tracking link generator

/payouts                   → Payout management
/payouts/request           → Request payout flow
/payouts/history           → Payout history

/reports                   → Report builder
/reports/players           → Player report
/reports/schedule          → Scheduled reports

/fraud-alerts              → Fraud alert dashboard (if applicable)
/fraud-alerts/:id          → Alert details

/profile                   → User profile & settings
/profile/security          → Security settings
/profile/payment           → Payment settings
/profile/notifications     → Notification preferences
```

---

## Error Handling

### HTTP Error Interceptor
```typescript
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Redirect to login
      window.location.href = '/login';
    } else if (error.response?.status === 403) {
      toast.error('Access denied');
    } else if (error.response?.status === 500) {
      toast.error('Server error. Please try again later.');
    } else {
      toast.error(error.response?.data?.message || 'An error occurred');
    }
    return Promise.reject(error);
  }
);
```

### Error Boundaries
Wrap main sections in error boundaries with fallback UI

### Loading States
- Skeleton loaders for content
- Spinner for actions/mutations
- Progressive loading for heavy components

---

## Performance Optimizations

### Code Splitting
```typescript
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Commissions = lazy(() => import('./pages/Commissions'));
// etc.
```

### Memoization
- Use `useMemo` for expensive calculations
- Use `useCallback` for function props
- Use `React.memo` for pure components

### Virtual Scrolling
- For long lists (commissions, players, alerts)
- Use `react-window` or `react-virtual`

### Image Optimization
- Lazy loading images
- Use appropriate formats (WebP with fallback)
- Responsive images

---

## Testing Requirements

### Unit Tests (Jest + React Testing Library)
- Component rendering
- User interactions
- Form validation
- State updates
- API mocking

### Integration Tests
- User flows (login → dashboard → action)
- WebSocket integration
- Form submissions
- Navigation

### E2E Tests (Playwright or Cypress)
- Critical user journeys
- Payment flows
- Report generation

---

## Accessibility (WCAG 2.1 Level AA)

- Semantic HTML
- ARIA labels where needed
- Keyboard navigation support
- Focus indicators
- Color contrast ratio >= 4.5:1
- Screen reader testing
- Alt text for images

---

## Responsive Design Breakpoints

```css
/* Mobile First Approach */
sm: 640px   /* Small devices */
md: 768px   /* Tablets */
lg: 1024px  /* Laptops */
xl: 1280px  /* Desktops */
2xl: 1536px /* Large screens */
```

**Mobile (< 768px):**
- Single column layout
- Hamburger menu
- Stacked cards
- Simplified tables (card view)
- Bottom navigation for key actions

**Tablet (768px - 1024px):**
- Two-column layout where appropriate
- Sidebar collapses to icons
- Tables with horizontal scroll

**Desktop (> 1024px):**
- Full sidebar
- Multi-column layouts
- Full tables
- Side-by-side modals

---

## Deployment Checklist

- [ ] Environment variables configured
- [ ] API base URL updated for production
- [ ] WebSocket URL updated for production
- [ ] Error tracking setup (Sentry)
- [ ] Analytics integration (Google Analytics / Mixpanel)
- [ ] Security headers configured
- [ ] HTTPS enforced
- [ ] Build optimization verified
- [ ] Browser compatibility tested (Chrome, Firefox, Safari, Edge)
- [ ] Performance audit passed (Lighthouse score > 90)

---

## Sample TypeScript Interfaces

```typescript
interface User {
  id: string;
  email: string;
  affiliateCode: string;
  companyName: string;
  type: 'AFFILIATE' | 'AGENT' | 'MASTER_AGENT';
  status: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'TERMINATED';
  tierLevel: number;
  kycStatus: string;
}

interface Commission {
  id: string;
  affiliateId: string;
  playerId: string;
  calculationDate: Date;
  period: string;
  commissionType: string;
  grossRevenue: number;
  netRevenue: number;
  deductions: number;
  commissionRate: number;
  commissionAmount: number;
  currency: string;
  status: 'PENDING' | 'APPROVED' | 'PAID' | 'CANCELLED';
  paymentId?: string;
  paidAt?: Date;
}

interface Campaign {
  id: string;
  affiliateId: string;
  name: string;
  description?: string;
  startDate: Date;
  endDate?: Date;
  budget?: number;
  currency?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  impressions: number;
  clicks: number;
  conversions: number;
  revenue: number;
  isActive: boolean;
}

interface DashboardStats {
  clicks30Days: number;
  totalPlayers: number;
  pendingCommissions: number;
  paidCommissions: number;
}

interface RealtimeStats {
  todayEarnings: number;
  hourlyBreakdown: Array<{
    hour: number;
    earnings: number;
    conversions: number;
  }>;
  liveConversionCount: number;
  todayClicks: number;
  todayConversions: number;
  conversionRate: number;
}

interface CommissionBreakdown {
  pending: { amount: number; count: number };
  approved: { amount: number; count: number };
  paid: { amount: number; count: number };
}

interface KPIs {
  clicks: number;
  registrations: number;
  ftds: number;
  deposits: number;
  revenue: number;
  conversionRates: {
    clickToReg: number;
    regToFTD: number;
    clickToFTD: number;
  };
  averagePlayerValue: number;
  lifetimeValueEstimate: number;
  activePlayersCount: number;
}
```

---

## Folder Structure

```
src/
├── api/
│   ├── axios.ts              # Axios instance with interceptors
│   ├── endpoints/
│   │   ├── auth.ts
│   │   ├── dashboard.ts
│   │   ├── commissions.ts
│   │   ├── analytics.ts
│   │   ├── campaigns.ts
│   │   └── payouts.ts
│   └── websocket.ts
├── components/
│   ├── common/
│   │   ├── Button.tsx
│   │   ├── Card.tsx
│   │   ├── Badge.tsx
│   │   ├── Table.tsx
│   │   ├── Modal.tsx
│   │   └── Loader.tsx
│   ├── layout/
│   │   ├── Sidebar.tsx
│   │   ├── Header.tsx
│   │   ├── Footer.tsx
│   │   └── Layout.tsx
│   ├── dashboard/
│   │   ├── OverviewCards.tsx
│   │   ├── CommissionChart.tsx
│   │   ├── CommissionBreakdown.tsx
│   │   └── LiveFeed.tsx
│   ├── commissions/
│   │   ├── CommissionList.tsx
│   │   ├── CommissionFilters.tsx
│   │   └── CommissionDetails.tsx
│   └── charts/
│       ├── LineChart.tsx
│       ├── PieChart.tsx
│       └── BarChart.tsx
├── pages/
│   ├── Auth/
│   │   ├── Login.tsx
│   │   ├── Register.tsx
│   │   └── ForgotPassword.tsx
│   ├── Dashboard.tsx
│   ├── Commissions.tsx
│   ├── Analytics.tsx
│   ├── Campaigns.tsx
│   ├── Payouts.tsx
│   └── Profile.tsx
├── hooks/
│   ├── useAuth.ts
│   ├── useWebSocket.ts
│   ├── useCommissions.ts
│   ├── useAnalytics.ts
│   └── usePagination.ts
├── store/
│   └── appStore.ts           # Zustand store
├── types/
│   └── index.ts              # TypeScript interfaces
├── utils/
│   ├── formatters.ts         # Date, currency formatting
│   ├── validators.ts         # Form validation schemas
│   └── constants.ts          # App constants
├── styles/
│   └── globals.css           # Global styles & Tailwind
└── App.tsx
```

---

## Development Workflow

1. **Setup**: Clone repo, install dependencies
2. **Environment**: Copy `.env.example` to `.env.local`
3. **Backend**: Ensure backend is running at `localhost:3000`
4. **Development**: Run `npm run dev`
5. **Testing**: Run `npm test` for unit tests
6. **Build**: Run `npm run build` for production
7. **Preview**: Run `npm run preview` to test build locally

---

## Additional Features (Nice to Have)

- Dark mode toggle
- Multi-language support (i18n)
- Custom dashboard widgets (drag & drop)
- Advanced filters with saved presets
- Comparison mode (compare periods)
- Affiliate sub-account management
- Referral program (invite other affiliates)
- In-app chat/support widget
- Achievement badges/gamification
- Mobile app (React Native)

---

## Questions for Backend Team

1. Are there rate limits on API endpoints?
2. What's the pagination strategy? (offset vs cursor)
3. WebSocket reconnection strategy?
4. How are API keys generated and managed?
5. Are there webhooks for external integrations?
6. What's the JWT token expiration time?
7. Is there API versioning strategy?
8. CORS configuration for production domains?

---

## Success Metrics

- **Performance**: Page load < 2s, FCP < 1.5s
- **Engagement**: Session duration > 5 min
- **Conversion**: Payout request completion rate > 80%
- **Satisfaction**: User feedback score > 4.5/5
- **Reliability**: Error rate < 0.1%

---

## Deliverables

1. **Source Code**: Git repository with clear commit history
2. **Documentation**: README with setup instructions
3. **Component Library**: Storybook for UI components
4. **API Documentation**: Swagger/OpenAPI for integration
5. **User Guide**: Screenshots and video walkthroughs
6. **Deployment Guide**: Step-by-step production deployment

---

## Timeline Estimate

- **Week 1-2**: Project setup, authentication, basic layout
- **Week 3-4**: Dashboard with real-time features
- **Week 5-6**: Commission management, payouts
- **Week 7-8**: Analytics, reports, campaigns
- **Week 9-10**: Fraud alerts, profile, settings
- **Week 11-12**: Testing, polish, deployment

**Total**: 12 weeks for MVP with all features

---

## Contact & Support

Backend API documentation: `http://localhost:3000/api/docs`
WebSocket documentation: See `dashboard.gateway.ts`
Sample React component: `dashboard-widget.tsx.example` in project root

**Backend Lead**: [Contact Info]
**Project Manager**: [Contact Info]
**Design Team**: [Figma/Design System Link]

---

## Final Notes

- Prioritize user experience and performance
- Write clean, maintainable, and well-documented code
- Follow React best practices and hooks guidelines
- Ensure mobile-first responsive design
- Implement proper error handling and loading states
- Use TypeScript strictly - no `any` types
- Write meaningful commit messages
- Create reusable components
- Test thoroughly before deployment

**Good luck building an amazing affiliate portal! 🚀**
