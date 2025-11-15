# Player Portal

Modern player-facing portal with web (Next.js) and mobile (React Native) applications.

## Architecture

Monorepo structure with shared packages:

```
player-portal/
├── apps/
│   ├── web/          # Next.js web app
│   └── mobile/       # React Native app
├── packages/
│   ├── ui/           # Shared components
│   ├── types/        # TypeScript types
│   └── utils/        # Shared utilities
└── docs/             # Documentation
```

## Features

✅ Multi-step registration & social login
✅ Game lobby with search & filters
✅ Wallet management (deposit/withdrawal)
✅ Sports betting interface
✅ Promotions & loyalty program
✅ Responsible gambling tools
✅ Real-time updates (Socket.io)
✅ PWA support
✅ Biometric authentication (mobile)

## Quick Start

### Prerequisites
- Node.js 20+
- pnpm or npm
- React Native CLI (for mobile)

### Installation

```bash
# Install dependencies
npm install

# Start web app
npm run dev:web

# Start mobile app
npm run dev:mobile
```

### Web App
Open http://localhost:3100

### Mobile App
```bash
# iOS
cd apps/mobile && npx react-native run-ios

# Android
cd apps/mobile && npx react-native run-android
```

## Tech Stack

**Web**
- Next.js 14 (App Router)
- React 18
- Tailwind CSS
- Framer Motion
- Socket.io Client
- Zustand

**Mobile**
- React Native
- React Navigation
- React Native Reanimated
- React Native MMKV
- Biometric Auth

**Shared**
- TypeScript
- Zod (validation)
- date-fns
- Axios

## Development

```bash
# Run all apps
npm run dev

# Build all
npm run build

# Lint
npm run lint

# Type check
npm run type-check
```

## Integration

Connects to:
- Casino Engine (games)
- Money Matrix (payments)
- Odds Matrix (sports betting)
- Bonus Engine (promotions)
- Compliance Engine (KYC, limits)
- Analytics Platform (tracking)

## Environment Variables

See `apps/web/.env.example` and `apps/mobile/.env.example`

## Documentation

See [AGENT_SPEC.md](docs/AGENT_SPEC.md) for full specification.

## License

MIT
