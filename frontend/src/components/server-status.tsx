'use client';

import { useState, useEffect } from 'react';
import { apiClient, getServerStatusWebSocketUrl } from '@/lib/api';
import type { ServerStatus } from '@/types';
import { toast } from 'sonner';
import { Valley } from './valley';
import { RefreshCw, Users } from 'lucide-react';

export function ServerStatus() {
  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchServerStatus = async () => {
    try {
      const status = await apiClient.getServerStatus();
      setServerStatus(status);
    } catch (error) {
      setServerStatus(null);
      console.error('Error fetching server status:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimeout: NodeJS.Timeout | null = null;
    let shouldReconnect = true;

    // The websocket sends an immediate snapshot. Only fall back to HTTP
    // when that first snapshot does not arrive.
    const fallback = setTimeout(() => void fetchServerStatus(), 8000);

    const connectWebSocket = () => {
      socket = new WebSocket(getServerStatusWebSocketUrl());

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          if (message.type === 'server-status') {
            clearTimeout(fallback);
            setServerStatus(message.data);
            setIsLoading(false);
          }

          if (message.type === 'error') {
            setServerStatus(null);
            setIsLoading(false);
          }
        } catch (error) {
          console.error('Invalid WebSocket message:', error);
        }
      };

      socket.onerror = () => {
        console.warn('WebSocket connection error. Waiting for close details.');
      };

      socket.onclose = (event) => {
        if (shouldReconnect) setServerStatus(null);
        console.warn(`WebSocket closed: ${event.code} ${event.reason || 'sem motivo informado'}`);

        if (event.code === 1008) {
          shouldReconnect = false;
          clearTimeout(fallback);
          setIsLoading(false);
          toast.error('Sessão expirada. Entre novamente.');
          return;
        }

        if (shouldReconnect) {
          reconnectTimeout = setTimeout(connectWebSocket, 5000);
        }
      };
    };

    connectWebSocket();

    return () => {
      shouldReconnect = false;
      clearTimeout(fallback);

      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }

      socket?.close();
    };
  }, []);

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchServerStatus();
  };

  const state = isLoading ? 'Consultando…' : !serverStatus ? 'Sem resposta' : serverStatus.online ? 'Online' : 'Offline';
  const players = serverStatus?.players;

  return (
    <section className="world" aria-label="Servidor de jogo">
      <Valley />
      <div className="world-body">
        <div className="world-title">
          <h1>Minecraft Bedrock</h1>
          <button type="button" className="reload" aria-label="Consultar Minecraft novamente"
            title="Consultar Minecraft novamente" disabled={isRefreshing || isLoading} onClick={handleRefresh}>
            <RefreshCw size={15} className={isRefreshing || isLoading ? 'animate-spin' : ''} />
          </button>
        </div>
        <div className="world-meta">
          <span role="status" className={serverStatus?.online ? 'online' : 'unavailable'}>{state}</span>
          {serverStatus && <span>Versão {serverStatus.version}</span>}
          {serverStatus?.online && players && <span><Users size={15} /> {players.online}/{players.max} jogadores</span>}
        </div>
        {players && players.list.length > 0 && <details>
          <summary>Jogadores conectados</summary>
          <p>{players.list.map(p => p.name).join(', ')}</p>
        </details>}
      </div>
    </section>
  );
}
