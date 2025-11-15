import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '@/store/authStore';
import { useWalletStore } from '@/store/walletStore';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3000';

class WebSocketClient {
  private socket: Socket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;

  connect() {
    const token = useAuthStore.getState().token;

    if (!token) {
      console.warn('No auth token, skipping WebSocket connection');
      return;
    }

    this.socket = io(WS_URL, {
      auth: {
        token,
      },
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    this.setupListeners();
  }

  private setupListeners() {
    if (!this.socket) return;

    // Connection events
    this.socket.on('connect', () => {
      console.log('✅ WebSocket connected');
      this.reconnectAttempts = 0;
    });

    this.socket.on('disconnect', (reason) => {
      console.log('❌ WebSocket disconnected:', reason);
    });

    this.socket.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error);
      this.reconnectAttempts++;

      if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        console.error('Max reconnection attempts reached');
        this.disconnect();
      }
    });

    // Balance updates
    this.socket.on('balance:update', (data: { balance: number; bonusBalance: number; currency: string }) => {
      console.log('💰 Balance update received:', data);
      useWalletStore.getState().setBalance({
        currency: data.currency,
        balance: data.balance,
        bonusBalance: data.bonusBalance,
        lockedBalance: 0,
      });
    });

    // Transaction notifications
    this.socket.on('transaction:completed', (data: { type: string; amount: number; status: string }) => {
      console.log('✅ Transaction completed:', data);
      // Could show a toast notification here
    });

    // Game session events
    this.socket.on('game:result', (data: { gameId: string; result: string; amount: number }) => {
      console.log('🎮 Game result:', data);
    });

    // Bonus notifications
    this.socket.on('bonus:awarded', (data: { bonusId: string; amount: number; type: string }) => {
      console.log('🎁 Bonus awarded:', data);
    });

    // System notifications
    this.socket.on('notification', (data: { title: string; message: string; type: string }) => {
      console.log('📢 Notification:', data);
      // Could show a toast notification here
    });
  }

  // Send events
  joinRoom(room: string) {
    this.socket?.emit('join:room', { room });
  }

  leaveRoom(room: string) {
    this.socket?.emit('leave:room', { room });
  }

  // Heartbeat to keep connection alive
  sendHeartbeat() {
    this.socket?.emit('heartbeat', { timestamp: Date.now() });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  isConnected(): boolean {
    return this.socket?.connected ?? false;
  }
}

export const wsClient = new WebSocketClient();

// Auto-connect when user is authenticated
if (typeof window !== 'undefined') {
  const unsubscribe = useAuthStore.subscribe((state) => {
    if (state.isAuthenticated && !wsClient.isConnected()) {
      wsClient.connect();
    } else if (!state.isAuthenticated && wsClient.isConnected()) {
      wsClient.disconnect();
    }
  });
}
