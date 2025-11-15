import { useEffect } from 'react';
import { wsClient } from '@/lib/websocket';
import { useAuthStore } from '@/store/authStore';

export function useWebSocket() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  useEffect(() => {
    if (isAuthenticated && !wsClient.isConnected()) {
      wsClient.connect();
    }

    return () => {
      // Don't disconnect on component unmount, only when user logs out
    };
  }, [isAuthenticated]);

  return {
    isConnected: wsClient.isConnected(),
    joinRoom: wsClient.joinRoom.bind(wsClient),
    leaveRoom: wsClient.leaveRoom.bind(wsClient),
  };
}
