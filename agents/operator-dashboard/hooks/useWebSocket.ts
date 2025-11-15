import { useEffect, useCallback, useState } from 'react';
import { getWebSocketClient } from '@/lib/websocket/client';

export function useWebSocket() {
  const [isConnected, setIsConnected] = useState(false);
  const client = getWebSocketClient();

  useEffect(() => {
    const socket = client.connect();

    const handleConnect = () => setIsConnected(true);
    const handleDisconnect = () => setIsConnected(false);

    socket?.on('connect', handleConnect);
    socket?.on('disconnect', handleDisconnect);

    setIsConnected(client.isConnected());

    return () => {
      socket?.off('connect', handleConnect);
      socket?.off('disconnect', handleDisconnect);
    };
  }, [client]);

  const emit = useCallback(
    (event: string, data: any) => {
      client.emit(event, data);
    },
    [client]
  );

  const on = useCallback(
    (event: string, callback: (...args: any[]) => void) => {
      client.on(event, callback);
      return () => client.off(event, callback);
    },
    [client]
  );

  return { isConnected, emit, on };
}

export function useWebSocketEvent<T = any>(
  event: string,
  callback: (data: T) => void
) {
  const { on } = useWebSocket();

  useEffect(() => {
    return on(event, callback);
  }, [event, callback, on]);
}
