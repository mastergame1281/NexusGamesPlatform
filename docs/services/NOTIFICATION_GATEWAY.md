# NOTIFICATION GATEWAY

## Purpose

Real-time WebSocket notification gateway with persistence, delivering instant push notifications to players for bonus events, deposits, withdrawals, achievements, and system announcements, with REST API for notification history and management.

## Architecture

- **Runtime**: Node.js (TypeScript)
- **Port**: 3007
- **WebSocket**: Socket.IO
- **Database**: PostgreSQL (notifications storage)
- **Event Streaming**: Kafka (consumer)
- **Logging**: Pino (structured logging)
- **Authentication**: JWT validation

## Key Features

### Real-Time Push Notifications
- WebSocket connections via Socket.IO
- Instant notification delivery
- Multi-device support (multiple concurrent connections per player)
- Connection state management
- Automatic reconnection handling
- Room-based broadcasting (player-specific, tenant-specific, system-wide)

### Notification Persistence
- Store all notifications in PostgreSQL
- Read/unread tracking
- Notification history
- Bulk operations (mark all as read)
- Notification deletion
- Retention policies

### Event-Driven Notifications
- Kafka consumer for platform events
- Event-to-notification mapping
- Template-based message generation
- Dynamic message parameters
- Multi-language support (future)

### REST API
- Fetch notification history
- Mark notifications as read
- Delete notifications
- Get unread count
- Notification preferences (future)

### Authentication & Authorization
- JWT-based WebSocket authentication
- Player-specific data isolation
- Prevent cross-player notification access

### Notification Types
- Bonus claimed
- Bonus completed
- Wagering completed
- Tier upgraded
- Cashback credited
- Level up
- Achievement unlocked
- Deposit successful
- Withdrawal approved/rejected
- Account verified
- System announcements

## Database Schema

### Notifications Table
```sql
CREATE TABLE notifications (
  id UUID PRIMARY KEY,
  player_id UUID NOT NULL,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  data JSONB,
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_notifications_player_id ON notifications(player_id);
CREATE INDEX idx_notifications_player_created ON notifications(player_id, created_at DESC);
CREATE INDEX idx_notifications_player_unread ON notifications(player_id, is_read) WHERE is_read = FALSE;
```

## Environment Variables

### Core Configuration
```bash
# Server
PORT=3007
NODE_ENV=production

# Database
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=<db_password>
DB_NAME=notifications
DB_SSL=false

# JWT
JWT_SECRET=<shared_jwt_secret>

# Kafka
KAFKA_BROKER=kafka:9092
KAFKA_GROUP_ID=notification-gateway
KAFKA_CLIENT_ID=notification-gateway

# CORS
CORS_ORIGIN=https://yourdomain.com,https://app.yourdomain.com

# WebSocket
PING_TIMEOUT=60000
PING_INTERVAL=25000

# Logging
LOG_LEVEL=info
```

## Dependencies

### Internal Services
- **All Platform Services**: Event producers (via Kafka)
- **Auth Service**: JWT secret (shared)

### External Services
- **Kafka**: Event streaming
- **PostgreSQL**: Notification storage

## Kafka Topics Consumed

### Bonus Events
- `bonus.bonus.claimed`
- `bonus.bonus.completed`
- `bonus.bonus.expired`
- `bonus.wagering.completed`
- `bonus.loyalty.tier_upgraded`
- `bonus.loyalty.cashback_redeemed`
- `bonus.player.level_up`
- `bonus.achievement.unlocked`

### Payment Events
- `money.deposit.completed`
- `money.withdrawal.approved`
- `money.withdrawal.rejected`

### Player Events
- `gammatrix.player.verified`

### System Events
- `system.announcement`

## Event-to-Notification Mapping

### Bonus Claimed
```typescript
{
  topic: 'bonus.bonus.claimed',
  type: 'BONUS_CLAIMED',
  title: 'Bonus Claimed!',
  getMessage: (data) => `You claimed a bonus${data.amount ? ` of ${data.amount}` : ''}`
}
```

### Deposit Completed
```typescript
{
  topic: 'money.deposit.completed',
  type: 'DEPOSIT_SUCCESS',
  title: 'Deposit Successful',
  getMessage: (data) => `Deposit of ${data.amount || ''} completed`
}
```

### System Announcement (Broadcast)
```typescript
{
  topic: 'system.announcement',
  type: 'SYSTEM_ANNOUNCEMENT',
  title: 'Announcement',
  getMessage: (data) => data.message || 'System announcement'
}
```

## WebSocket API

### Connection
```javascript
const socket = io('http://notification-gateway:3007', {
  auth: {
    token: '<jwt_token>'
  },
  transports: ['websocket']
});
```

### Authentication
- Token provided via `auth.token` in handshake
- Alternatively via `Authorization: Bearer <token>` header
- Token validated on connection
- Player ID extracted from JWT (`sub` claim)
- Tenant ID extracted from JWT (`tenantId` claim)

### Events

#### Client → Server

##### Mark as Read
```javascript
socket.emit('mark_read', { notificationId: 'notif-uuid' });
```

#### Server → Client

##### Notification Received
```javascript
socket.on('notification', (notification) => {
  console.log('New notification:', notification);
  // {
  //   id: 'notif-uuid',
  //   type: 'BONUS_CLAIMED',
  //   title: 'Bonus Claimed!',
  //   message: 'You claimed a bonus of $100',
  //   data: { bonusId: 'bonus-123', amount: 100 },
  //   createdAt: '2025-01-15T10:30:00Z',
  //   isRead: false
  // }
});
```

##### Marked as Read Confirmation
```javascript
socket.on('marked_read', (data) => {
  console.log('Notification marked as read:', data.notificationId);
});
```

### Rooms
- Each player joins room: `player:<playerId>`
- Notifications targeted to player room
- System announcements broadcast to all connected clients

## REST API Endpoints

### Get Player Notifications
```
GET /notifications/player/:playerId
```

**Response:**
```json
{
  "notifications": [
    {
      "id": "notif-uuid",
      "playerId": "player-uuid",
      "type": "BONUS_CLAIMED",
      "title": "Bonus Claimed!",
      "message": "You claimed a bonus of $100",
      "data": { "bonusId": "bonus-123", "amount": 100 },
      "isRead": false,
      "readAt": null,
      "createdAt": "2025-01-15T10:30:00Z"
    }
  ],
  "unreadCount": 5
}
```

### Mark Notification as Read
```
PATCH /notifications/:id/read
```

**Response:**
```json
{
  "success": true
}
```

### Mark All as Read
```
PATCH /notifications/player/:playerId/read-all
```

**Response:**
```json
{
  "markedAsRead": 12
}
```

### Delete Notification
```
DELETE /notifications/:id
```

**Response:**
```json
{
  "deleted": true
}
```

### Health Check
```
GET /health
```

**Response:**
```json
{
  "status": "ok",
  "service": "notification-gateway"
}
```

## Notification Flow

### Player-Specific Notification
```
1. Event occurs (e.g., player deposits)
2. Service publishes to Kafka topic (money.deposit.completed)
3. Notification Gateway consumes event
4. Extract playerId from event data
5. Map event to notification template
6. Generate notification message
7. Store notification in database
8. Check if player connected via WebSocket
9. If connected: Push notification to player's room
10. Player receives real-time notification
```

### System Announcement
```
1. Admin publishes system announcement
2. Notification Gateway consumes event
3. Generate notification (no playerId)
4. Broadcast to all connected players
5. No persistence (ephemeral announcement)
```

## Security Features

### Authentication
- JWT validation on WebSocket handshake
- Extract player ID from token
- Reject invalid/expired tokens
- Player can only access own notifications

### Authorization
- REST API endpoints check player ownership
- Player A cannot read Player B's notifications
- Admin endpoints require admin role (future)

### Data Isolation
- Player ID from JWT enforced on all queries
- Notifications filtered by player ID
- Multi-tenant support via tenant ID

## Connection Management

### Connected Clients Tracking
```typescript
// Map: playerId -> Set<socketId>
const connectedClients = new Map<string, Set<string>>();
```

### Connection Lifecycle
```
1. Player connects with JWT
2. Token validated
3. Player ID extracted
4. Socket joins player room: `player:<playerId>`
5. Track socket ID in connectedClients map
6. On disconnect: Remove socket ID
7. If no more sockets: Remove player from map
```

### Multi-Device Support
- Player can have multiple active connections (desktop, mobile)
- Each connection tracked separately
- Notifications delivered to all player's devices

## Monitoring & Metrics

### Key Metrics
- Active WebSocket connections
- Notifications sent (total, per type)
- Notification delivery rate
- WebSocket connection errors
- Database write latency
- Kafka consumer lag

### Logging
- Connection events (connect, disconnect)
- Notification delivery
- Failed deliveries
- Database errors
- Kafka errors

## Common Operations

### Connect to WebSocket (JavaScript)
```javascript
import io from 'socket.io-client';

const socket = io('http://notification-gateway:3007', {
  auth: { token: '<jwt_token>' },
  transports: ['websocket']
});

socket.on('connect', () => {
  console.log('Connected to notification gateway');
});

socket.on('notification', (notification) => {
  console.log('New notification:', notification);
  // Display notification in UI
});

socket.on('disconnect', () => {
  console.log('Disconnected from notification gateway');
});
```

### Fetch Notification History
```bash
curl -X GET http://notification-gateway:3007/notifications/player/player-uuid \
  -H "Authorization: Bearer <token>"
```

### Mark Notification as Read
```bash
curl -X PATCH http://notification-gateway:3007/notifications/notif-uuid/read \
  -H "Authorization: Bearer <token>"
```

### Mark All as Read
```bash
curl -X PATCH http://notification-gateway:3007/notifications/player/player-uuid/read-all \
  -H "Authorization: Bearer <token>"
```

## Error Handling

### WebSocket Errors
- `Authentication required`: Missing token
- `Invalid token`: Expired or malformed JWT
- Connection timeout: Client reconnect logic

### REST API Errors
- `400 Bad Request`: Invalid player ID format
- `401 Unauthorized`: Missing/invalid token
- `403 Forbidden`: Accessing another player's notifications
- `404 Not Found`: Notification not found
- `500 Internal Server Error`: Database error

## Deployment Notes

### Database Setup
- Schema auto-created on startup
- Indexes created for performance
- PostgreSQL connection pooling (max 20 connections)

### Kafka Dependency
- Service starts without Kafka (logs error)
- Reconnects automatically when Kafka available
- Subscriptions re-established on reconnect

### High Availability
- Deploy multiple instances
- Socket.IO sticky sessions required (use Redis adapter for multi-instance)
- Database connection pooling shared

### Scaling
- Horizontally scalable with Socket.IO Redis adapter
- Each instance handles subset of connections
- Kafka consumer group ensures single processing

## Graceful Shutdown

```
1. Receive SIGTERM/SIGINT
2. Stop accepting new connections
3. Close WebSocket server
4. Disconnect Kafka consumer
5. Close database pool
6. Exit process
```

## Future Enhancements

### Notification Preferences
- Player-configurable notification types
- Opt-in/opt-out per notification category
- Notification frequency settings
- Quiet hours support

### Multi-Channel Delivery
- Email notifications
- SMS notifications
- Push notifications (mobile apps)
- In-app notifications
- Notification center UI

### Rich Notifications
- Images and icons
- Action buttons (claim bonus, view transaction)
- Deep links to app sections
- Interactive notifications

### Advanced Features
- Notification scheduling
- Notification campaigns
- A/B testing for messages
- Notification analytics
- Delivery confirmation tracking

### Performance
- Socket.IO Redis adapter for clustering
- Notification batching
- Lazy loading notification history
- Notification archival

### Security
- Rate limiting per player
- Abuse detection (spam)
- Notification encryption (end-to-end)

## Integration Example (Frontend)

### React Component
```jsx
import { useEffect, useState } from 'react';
import io from 'socket.io-client';

function NotificationCenter({ token }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    // Fetch notification history
    fetch('/notifications/player/me', {
      headers: { 'Authorization': `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(data => {
        setNotifications(data.notifications);
        setUnreadCount(data.unreadCount);
      });

    // Connect to WebSocket
    const socket = io('http://notification-gateway:3007', {
      auth: { token }
    });

    socket.on('notification', (notification) => {
      setNotifications(prev => [notification, ...prev]);
      setUnreadCount(prev => prev + 1);
      // Show toast notification
    });

    return () => socket.disconnect();
  }, [token]);

  const markAsRead = (notificationId) => {
    fetch(`/notifications/${notificationId}/read`, {
      method: 'PATCH',
      headers: { 'Authorization': `Bearer ${token}` }
    }).then(() => {
      setNotifications(prev =>
        prev.map(n => n.id === notificationId ? { ...n, isRead: true } : n)
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    });
  };

  return (
    <div>
      <h2>Notifications ({unreadCount})</h2>
      {notifications.map(notif => (
        <div key={notif.id} onClick={() => markAsRead(notif.id)}>
          <h3>{notif.title}</h3>
          <p>{notif.message}</p>
          {!notif.isRead && <span>NEW</span>}
        </div>
      ))}
    </div>
  );
}
```

## Testing

### Test WebSocket Connection
```bash
# Using wscat
npm install -g wscat
wscat -c "ws://localhost:3007?token=<jwt_token>"
```

### Simulate Notification Event
```bash
# Publish test event to Kafka
kafka-console-producer --broker-list localhost:9092 --topic bonus.bonus.claimed
{"playerId":"player-123","bonusId":"bonus-456","amount":100}
```

## Compliance & Privacy

### GDPR
- Player data deletion supported
- Notification export for data portability
- Consent management (future)

### Data Retention
- Notifications retained for 90 days (configurable)
- Auto-cleanup of old notifications
- Compliance with regional regulations
