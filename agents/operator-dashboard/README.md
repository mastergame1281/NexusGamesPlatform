# NexusGames Operator Dashboard

B2B Platform UI for iGaming operators built with Next.js 14, TypeScript, and Tailwind CSS.

## Features

### White Label Management
- Brand configuration (logo, colors, fonts)
- Drag-and-drop site builder
- Domain and SSL management

### Operational Dashboard
- Real-time performance metrics
- Player acquisition and retention tracking
- Live game monitoring

### Campaign Management
- Promotion creation wizard
- Marketing automation
- A/B testing
- ROI analysis

### Content Control
- Game management and configuration
- CMS features
- Blog and news updates

### Player Insights
- Advanced analytics dashboard
- Behavior analysis
- Risk management tools
- Fraud detection

### Financial Overview
- Revenue tracking
- Settlement reports
- Payment method analysis
- Invoice generation

### API Management
- API key management
- Webhook configuration
- Usage analytics

### Support Tools
- Ticket system
- Knowledge base
- Chat integration

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS v4
- **Analytics**: Tremor
- **Data Fetching**: TanStack Query
- **State Management**: Zustand
- **Real-time**: Socket.io
- **Charts**: Recharts

## Project Structure

```
operator-dashboard/
├── app/                    # Next.js App Router
│   ├── dashboard/         # Main dashboard
│   ├── white-label/       # White label management
│   ├── campaigns/         # Campaign tools
│   ├── content/           # Content management
│   ├── analytics/         # Analytics & insights
│   ├── financial/         # Financial reports
│   ├── api-management/    # API tools
│   └── support/           # Support system
├── components/            # React components
│   ├── layout/           # Layout components
│   ├── ui/               # UI components
│   ├── white-label/      # White label components
│   ├── dashboard/        # Dashboard components
│   ├── campaigns/        # Campaign components
│   ├── content/          # Content components
│   ├── analytics/        # Analytics components
│   ├── financial/        # Financial components
│   ├── api-management/   # API components
│   └── support/          # Support components
├── lib/                   # Utilities
│   ├── api/              # API clients
│   ├── utils/            # Helper functions
│   └── websocket/        # WebSocket client
├── types/                 # TypeScript types
├── hooks/                 # Custom React hooks
├── stores/                # Zustand stores
├── config/                # Configuration
└── public/                # Static assets
```

## Implemented Pages

### `/dashboard`
Main dashboard with revenue stats, active players, conversion rates, and quick action cards.

### `/white-label/branding`
Brand configuration page with:
- Logo and favicon upload
- Color scheme editor (primary, secondary, accent)
- Font family selection
- Live preview in light/dark modes

### `/campaigns/promotions`
Campaign management with:
- Campaign list with budget tracking
- 4-step creation wizard (Details, Configuration, Audience, Review)
- Campaign status management (draft, scheduled, active, paused)
- Performance metrics (conversions, ROI)

### `/content/games`
Game management interface with:
- Game library with search and filters
- Provider management
- Enable/disable and featured toggles
- RTP, volatility, and popularity metrics

### `/analytics/players`
Player insights dashboard with:
- Player growth charts (new vs returning)
- Player segmentation (High Value, Regular, Casual, At Risk)
- Retention curve analysis
- Top players leaderboard
- Recent activity table with LTV and risk scores

### `/financial/revenue`
Revenue tracking with:
- Revenue trend charts (revenue, deposits, withdrawals)
- Product revenue breakdown (Slots, Live Casino, Table Games)
- Payment method analysis
- Top games by revenue performance

### `/api-management`
API tools with:
- API key management (create, rotate, revoke)
- Usage charts and statistics
- Webhook configuration
- Recent API calls log
- Rate limit monitoring

### `/campaigns/marketing`
Marketing automation with:
- Email/SMS/Push campaign management
- Automation rules with triggers and conditions
- Campaign performance charts
- Email template library
- Audience segmentation

### `/white-label/site-builder`
Visual page builder with:
- Drag-and-drop component library
- Page management (Home, Promotions, etc.)
- Component previews (Hero, Features, Games, CTA)
- SEO settings (title, description, meta tags)
- Properties panel for customization

### `/content/cms`
Content management system with:
- Blog posts, news, and pages
- Rich content editor
- Categories and tags
- Draft/Published status
- Featured images and excerpts
- View analytics

### `/analytics/risk`
Risk management dashboard with:
- Fraud detection alerts
- Risk score distribution charts
- Fraud type breakdown
- Configurable risk rules
- High-risk player monitoring
- Investigation workflows

### `/support/tickets`
Support ticket system with:
- Ticket queue with priority filtering
- Unassigned/My Tickets views
- Real-time ticket status updates
- Message thread conversations
- Assign to agents
- Priority management (Low, Medium, High, Urgent)
- Status workflow (Open, In Progress, Waiting Customer, Resolved, Closed)

### `/support/knowledge-base`
Knowledge base with:
- Searchable article library
- Category browsing
- Article views and helpfulness tracking
- Most viewed articles section
- Rich article content display
- Draft/Published status management

## Getting Started

### Prerequisites

- Node.js 20+
- npm or yarn

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the dashboard.

### Build

```bash
npm run build
npm start
```

### Docker

```bash
docker build -t operator-dashboard .
docker run -p 3000:3000 operator-dashboard
```

## Environment Variables

Create a `.env.local` file:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
```

## Development Timeline

### Week 1 ✅ COMPLETED
- ✅ Dashboard framework
- ✅ Navigation and layout
- ✅ TypeScript configuration

### Week 2 ✅ COMPLETED
- ✅ Campaign management (Promotions page with wizard)
- ✅ Content control (Games management)
- ✅ White label branding (Logo, colors, fonts)
- ✅ Player insights (Analytics dashboard with Tremor charts)
- ✅ Financial overview (Revenue tracking)
- ✅ API management (Keys, webhooks, usage monitoring)

### Week 3 ✅ COMPLETED
- ✅ Marketing automation (Email, SMS, Push campaigns)
- ✅ Site builder (Drag-drop page builder)
- ✅ CMS content management (Blog, News, Pages)
- ✅ Risk management (Fraud detection, Risk scoring)

### Week 4 ✅ COMPLETED
- ✅ Support ticket system (Priority queue, assignments, conversations)
- ✅ Knowledge base (Searchable articles, categories, helpfulness tracking)
- ✅ Mobile optimization (Responsive design with Tailwind breakpoints)
- ✅ WebSocket real-time integration (Connection status, event hooks)
- ✅ Production deployment (Docker, Docker Compose, Nginx, SSL)

## Tech Stack Summary

**Frontend**: Next.js 14 (App Router), React 19, TypeScript
**Styling**: Tailwind CSS v4, Custom theme with light/dark modes
**Charts**: Tremor (Area, Bar, Donut, Line charts)
**Data Fetching**: TanStack Query v5
**State Management**: Zustand, React hooks
**Real-time**: Socket.io-client with custom hooks
**Deployment**: Docker, Docker Compose, Nginx reverse proxy

## Production Features

- **15+ Full-Featured Pages** - All core operator workflows covered
- **Real-time Updates** - WebSocket integration for live data
- **Responsive Design** - Mobile-optimized with Tailwind breakpoints
- **Production Ready** - Docker, Nginx, SSL, health checks
- **Type Safe** - Full TypeScript coverage
- **Analytics Ready** - Tremor charts, custom dashboards
- **Scalable Architecture** - Component-based, modular design

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for complete deployment guide including:
- Docker and Docker Compose setup
- Nginx reverse proxy configuration
- SSL/TLS certificate setup
- Environment variables
- Scaling and monitoring
- Backup and rollback procedures

## License

Proprietary - NexusGames
