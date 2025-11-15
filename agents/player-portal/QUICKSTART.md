# Quick Start Guide

## Prerequisites

- Node.js 20+
- npm/pnpm
- React Native CLI (for mobile)
- Android Studio / Xcode (for mobile)

## Installation

### 1. Install Dependencies

```bash
npm install
```

### 2. Web Application

```bash
# Copy environment file
cp apps/web/.env.example apps/web/.env.local

# Start development server
npm run dev:web
```

Open http://localhost:3100

### 3. Mobile Application

```bash
# Copy environment file
cp apps/mobile/.env.example apps/mobile/.env

# iOS
cd apps/mobile
npx pod-install
npm run ios

# Android
npm run android
```

## Project Structure

```
player-portal/
├── apps/
│   ├── web/              # Next.js web app
│   │   ├── src/
│   │   │   ├── app/      # App router pages
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── lib/
│   │   │   └── styles/
│   │   └── package.json
│   └── mobile/           # React Native app
│       ├── src/
│       │   ├── screens/
│       │   ├── components/
│       │   ├── navigation/
│       │   └── hooks/
│       └── package.json
├── packages/
│   ├── types/            # Shared TypeScript types
│   ├── utils/            # Shared utilities
│   └── ui/               # Shared components (future)
└── docs/
    └── AGENT_SPEC.md     # Full specification
```

## Development

### Web

```bash
# Development
npm run dev:web

# Build
npm run build:web

# Production
npm run start:web
```

### Mobile

```bash
# Start Metro bundler
npm run start

# Run on iOS simulator
npm run ios

# Run on Android emulator
npm run android
```

## Docker

```bash
# Build web app
docker-compose build

# Start services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

## Environment Variables

### Web (.env.local)
```env
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_WS_URL=ws://localhost:3000
NEXT_PUBLIC_CDN_URL=http://localhost:9000
```

### Mobile (.env)
```env
API_URL=http://localhost:3000
WS_URL=ws://localhost:3000
CDN_URL=http://localhost:9000
```

## Features Roadmap

### Week 1 ✅
- [x] Registration & login flow
- [x] Basic account management
- [x] Game lobby foundation
- [ ] Navigation structure

### Week 2
- [ ] Wallet interface
- [ ] Deposit & withdrawal flows
- [ ] Game integration
- [ ] Real-time updates

### Week 3
- [ ] Sports betting UI
- [ ] Promotions center
- [ ] Mobile app complete
- [ ] Responsive design

### Week 4
- [ ] Responsible gambling tools
- [ ] PWA implementation
- [ ] Performance optimization
- [ ] Testing & documentation

## Integration Points

Connect to these Nexus Games services:

- **Casino Engine** (Port 3001) - Games catalog
- **Money Matrix** (Port 4000) - Payments
- **Odds Matrix** (Port 5000) - Sports betting
- **Bonus Engine** (Port 6000) - Promotions
- **Compliance Engine** (Port 7000) - KYC & limits

## Troubleshooting

### Web App Issues

**Port already in use**
```bash
lsof -ti:3100 | xargs kill -9
```

**Build errors**
```bash
rm -rf .next node_modules
npm install
npm run build
```

### Mobile App Issues

**Metro bundler cache**
```bash
npx react-native start --reset-cache
```

**iOS build issues**
```bash
cd apps/mobile/ios
pod deintegrate
pod install
```

**Android build issues**
```bash
cd apps/mobile/android
./gradlew clean
```

## Testing

```bash
# Run all tests
npm test

# Web tests
npm test --filter=web

# Mobile tests
npm test --filter=mobile

# Type checking
npm run type-check
```

## Documentation

- [Agent Specification](docs/AGENT_SPEC.md)
- [API Integration Guide](docs/API_INTEGRATION.md) (coming soon)
- [Component Library](docs/COMPONENTS.md) (coming soon)

## Support

For issues and questions, check the main [Nexus Games documentation](../../README.md).
