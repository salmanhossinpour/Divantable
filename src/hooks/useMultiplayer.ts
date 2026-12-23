import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyClientActionToState,
  createInitialRoomGameState,
  generateRoomCode,
  getColorsForGame,
  isTwoPlayerOnlyGame,
  sanitizeStateForSeat,
  stepRoomAI,
} from '../game/roomHostCore.ts';
import { RELAY_TOPIC_PREFIX, WssRelayClient } from '../game/wssRelay.ts';
import type {
  ClientMessage,
  GameType,
  PlayerColor,
  PlayerSeat,
  RoomSummary,
  ServerMessage,
  UnifiedGameState,
} from '../game/types.ts';

export type MultiplayerTransport = 'ws' | 'relay' | null;

function getOrCreatePlayerId(): string {
  if (typeof window === 'undefined') return 'player-ssr';
  const existing = window.sessionStorage.getItem('divan_player_id');
  if (existing) return existing;
  const fresh = 'pl-' + Math.random().toString(36).slice(2, 10);
  window.sessionStorage.setItem('divan_player_id', fresh);
  return fresh;
}

function isLikelyStaticHost(): boolean {
  if (typeof window === 'undefined') return false;
  const envWsUrl = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
  if (envWsUrl) return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith('.github.io') || host.endsWith('.pages.dev') || host.endsWith('.netlify.app');
}

function getRelayHostTopic(code: string): string {
  return `${RELAY_TOPIC_PREFIX}/room/${code}/host`;
}

function getRelayClientTopic(code: string, playerId: string): string {
  return `${RELAY_TOPIC_PREFIX}/room/${code}/client/${playerId}`;
}

interface RelayMember {
  id: string;
  name: string;
  color: PlayerColor;
  connected: boolean;
}

interface RelayRoomState {
  code: string;
  gameType: GameType;
  maxPlayers: number;
  hostId: string;
  hostName: string;
  members: RelayMember[];
  status: 'waiting' | 'playing' | 'finished';
  state: UnifiedGameState | null;
  createdAt: number;
}

function toRelayRoomSummary(room: RelayRoomState): RoomSummary {
  return {
    code: room.code,
    gameType: room.gameType,
    maxPlayers: room.maxPlayers,
    hostName: room.hostName,
    players: room.members.map((m) => ({
      id: m.id,
      name: m.name,
      color: m.color,
      connected: m.connected,
    })),
    status: room.status,
    createdAt: room.createdAt,
  };
}

type GameplayClientMessage = Exclude<
  ClientMessage,
  { type: 'list_rooms' | 'create_room' | 'join_room' | 'leave_room' | 'start_room' }
>;

function isGameplayAction(msg: ClientMessage): msg is GameplayClientMessage {
  return (
    msg.type === 'roll_dice' ||
    msg.type === 'ludo_move' ||
    msg.type === 'backgammon_move' ||
    msg.type === 'chess_move' ||
    msg.type === 'othello_move' ||
    msg.type === 'connect4_drop' ||
    msg.type === 'checkers_move' ||
    msg.type === 'morris_action' ||
    msg.type === 'mancala_sow' ||
    msg.type === 'mastermind_secret' ||
    msg.type === 'mastermind_guess' ||
    msg.type === 'dots_line' ||
    msg.type === 'gomoku_place' ||
    msg.type === 'quoridor_move' ||
    msg.type === 'quoridor_wall'
  );
}

export function useMultiplayer(onGameStateReceived: (state: UnifiedGameState, roomCode: string) => void) {
  const [playerId] = useState<string>(() => getOrCreatePlayerId());
  const [connected, setConnected] = useState(false);
  const [transport, setTransport] = useState<MultiplayerTransport>(null);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomSummary | null>(null);
  const [mySeatIndex, setMySeatIndex] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const wsFailedRef = useRef(false);
  const relayRef = useRef<WssRelayClient | null>(null);
  const hostRoomRef = useRef<RelayRoomState | null>(null);
  const guestCodeRef = useRef<string | null>(null);
  const joinedRef = useRef(false);
  const joinRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transportRef = useRef<MultiplayerTransport>(null);
  const callbackRef = useRef(onGameStateReceived);
  callbackRef.current = onGameStateReceived;

  const setActiveTransport = useCallback((next: MultiplayerTransport) => {
    transportRef.current = next;
    setTransport(next);
  }, []);

  const clearJoinTimers = useCallback(() => {
    if (joinRetryTimerRef.current) {
      clearTimeout(joinRetryTimerRef.current);
      joinRetryTimerRef.current = null;
    }
  }, []);

  const cleanupRelay = useCallback(() => {
    clearJoinTimers();
    if (aiTimerRef.current) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (relayRef.current) {
      relayRef.current.close();
      relayRef.current = null;
    }
    hostRoomRef.current = null;
    guestCodeRef.current = null;
    joinedRef.current = false;
  }, [clearJoinTimers]);

  const enableRelayMode = useCallback(() => {
    setActiveTransport('relay');
    setConnected(true);
    setErrorMessage(null);
  }, [setActiveTransport]);

  const publishToGuest = useCallback((roomCode: string, guestPlayerId: string, msg: ServerMessage) => {
    relayRef.current?.publish(getRelayClientTopic(roomCode, guestPlayerId), JSON.stringify(msg));
  }, []);

  const broadcastRelayRoom = useCallback(
    (room: RelayRoomState, msg: ServerMessage) => {
      if (msg.type === 'room_updated') {
        setActiveRoom(msg.room);
      }
      for (const m of room.members) {
        if (m.id !== playerId) {
          publishToGuest(room.code, m.id, msg);
        }
      }
    },
    [playerId, publishToGuest]
  );

  const broadcastRelayGameState = useCallback(
    (room: RelayRoomState) => {
      if (!room.state) return;
      room.members.forEach((m, idx) => {
        const sanitized = sanitizeStateForSeat(room.state!, idx);
        if (m.id === playerId) {
          callbackRef.current(sanitized, room.code);
        } else {
          publishToGuest(room.code, m.id, {
            type: 'game_state',
            state: sanitized,
            roomCode: room.code,
          });
        }
      });
    },
    [playerId, publishToGuest]
  );

  const scheduleRelayAI = useCallback(
    (room: RelayRoomState) => {
      if (aiTimerRef.current) {
        clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
      if (!room.state || room.state.phase === 'finished') {
        if (room.state?.phase === 'finished') {
          room.status = 'finished';
          broadcastRelayRoom(room, { type: 'room_updated', room: toRelayRoomSummary(room) });
        }
        return;
      }
      const activeSeat = room.state.players[room.state.turnIndex];
      if (!activeSeat || !activeSeat.isAI) return;

      aiTimerRef.current = setTimeout(() => {
        aiTimerRef.current = null;
        if (!hostRoomRef.current || !hostRoomRef.current.state || hostRoomRef.current.state.phase === 'finished') return;
        const nextState = stepRoomAI(hostRoomRef.current.state);
        if (nextState !== hostRoomRef.current.state) {
          hostRoomRef.current.state = nextState;
          broadcastRelayGameState(hostRoomRef.current);
          scheduleRelayAI(hostRoomRef.current);
        }
      }, 750);
    },
    [broadcastRelayGameState, broadcastRelayRoom]
  );

  const handleRelayHostMessage = useCallback(
    (msg: ClientMessage, fromRemotePlayerId: string | null) => {
      const room = hostRoomRef.current;
      if (!room) return;

      if (msg.type === 'join_room') {
        const existingIdx = room.members.findIndex((m) => m.id === msg.playerId);
        if (existingIdx !== -1) {
          room.members[existingIdx].connected = true;
          if (room.state) room.state.players[existingIdx].connected = true;
          publishToGuest(room.code, msg.playerId, {
            type: 'room_joined',
            room: toRelayRoomSummary(room),
            seatIndex: existingIdx,
          });
          broadcastRelayRoom(room, { type: 'room_updated', room: toRelayRoomSummary(room) });
          if (room.state) {
            publishToGuest(room.code, msg.playerId, {
              type: 'game_state',
              state: sanitizeStateForSeat(room.state, existingIdx),
              roomCode: room.code,
            });
          }
          return;
        }

        if (room.status !== 'waiting') {
          publishToGuest(room.code, msg.playerId, {
            type: 'error',
            message: 'این بازی هم‌اکنون در حال اجراست.',
          });
          return;
        }
        if (room.members.length >= room.maxPlayers) {
          publishToGuest(room.code, msg.playerId, {
            type: 'error',
            message: 'ظرفیت اتاق تکمیل است.',
          });
          return;
        }

        const colors = getColorsForGame(room.gameType, room.maxPlayers);
        const seatIndex = room.members.length;
        room.members.push({
          id: msg.playerId,
          name: msg.playerName.trim() || `بازیکن ${seatIndex + 1}`,
          color: colors[seatIndex],
          connected: true,
        });

        publishToGuest(room.code, msg.playerId, {
          type: 'room_joined',
          room: toRelayRoomSummary(room),
          seatIndex,
        });
        broadcastRelayRoom(room, { type: 'room_updated', room: toRelayRoomSummary(room) });
        return;
      }

      if (msg.type === 'leave_room') {
        if (msg.playerId === room.hostId) {
          cleanupRelay();
          setActiveRoom(null);
          setMySeatIndex(null);
          return;
        }
        room.members = room.members.filter((m) => m.id !== msg.playerId);
        broadcastRelayRoom(room, { type: 'room_updated', room: toRelayRoomSummary(room) });
        return;
      }

      if (msg.type === 'start_room') {
        if (msg.playerId !== room.hostId) {
          if (fromRemotePlayerId) {
            publishToGuest(room.code, fromRemotePlayerId, {
              type: 'error',
              message: 'فقط میزبان می‌تواند بازی را شروع کند.',
            });
          }
          return;
        }
        const colors = getColorsForGame(room.gameType, room.maxPlayers);
        const seats: PlayerSeat[] = room.members.map((m, idx) => ({
          seatIndex: idx,
          id: m.id,
          name: m.name,
          color: colors[idx],
          isAI: false,
          connected: m.connected,
        }));
        const targetCount = msg.fillWithAI ? room.maxPlayers : Math.max(2, seats.length);
        if (seats.length < 2 && !msg.fillWithAI) {
          setErrorMessage('حداقل ۲ بازیکن برای شروع نیاز است یا گزینه ربات را فعال کنید.');
          return;
        }
        while (seats.length < targetCount) {
          const idx = seats.length;
          seats.push({
            seatIndex: idx,
            id: `ai-${idx}`,
            name: `ربات ${idx + 1}`,
            color: colors[idx],
            isAI: true,
            connected: true,
          });
        }

        room.state = createInitialRoomGameState(room.gameType, seats);
        room.status = 'playing';
        setErrorMessage(null);
        broadcastRelayRoom(room, { type: 'room_updated', room: toRelayRoomSummary(room) });
        broadcastRelayGameState(room);
        scheduleRelayAI(room);
        return;
      }

      if (isGameplayAction(msg)) {
        if (!room.state || room.state.phase === 'finished') return;
        const currentSeat = room.state.players[room.state.turnIndex];
        if (!currentSeat || currentSeat.id !== msg.playerId) {
          if (fromRemotePlayerId) {
            publishToGuest(room.code, fromRemotePlayerId, {
              type: 'error',
              message: 'اکنون نوبت شما نیست.',
            });
          } else {
            setErrorMessage('اکنون نوبت شما نیست.');
          }
          return;
        }
        const nextState = applyClientActionToState(room.state, msg);
        room.state = nextState;
        broadcastRelayGameState(room);
        scheduleRelayAI(room);
      }
    },
    [broadcastRelayGameState, broadcastRelayRoom, cleanupRelay, publishToGuest, scheduleRelayAI]
  );

  const connect = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (transportRef.current === 'relay') {
      setConnected(true);
      return;
    }
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    if (isLikelyStaticHost() || wsFailedRef.current) {
      enableRelayMode();
      return;
    }

    const envWsUrl = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = envWsUrl || `${proto}//${window.location.host}/ws`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      wsFailedRef.current = true;
      enableRelayMode();
      return;
    }
    wsRef.current = ws;

    const fallbackTimer = window.setTimeout(() => {
      if (ws.readyState !== WebSocket.OPEN && transportRef.current !== 'ws') {
        wsFailedRef.current = true;
        try {
          ws.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
        enableRelayMode();
      }
    }, 2000);

    ws.onopen = () => {
      window.clearTimeout(fallbackTimer);
      setActiveTransport('ws');
      setConnected(true);
      setErrorMessage(null);
      ws.send(JSON.stringify({ type: 'list_rooms' } satisfies ClientMessage));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as ServerMessage;
        if (msg.type === 'rooms_list') {
          setRooms(msg.rooms);
        } else if (msg.type === 'room_joined') {
          setActiveRoom(msg.room);
          setMySeatIndex(msg.seatIndex);
          setErrorMessage(null);
        } else if (msg.type === 'room_updated') {
          setActiveRoom(msg.room);
        } else if (msg.type === 'game_state') {
          callbackRef.current(msg.state, msg.roomCode);
        } else if (msg.type === 'error') {
          setErrorMessage(msg.message);
        }
      } catch {
        // ignore malformed packets
      }
    };

    ws.onerror = () => {
      window.clearTimeout(fallbackTimer);
      if (transportRef.current !== 'ws') {
        wsFailedRef.current = true;
        wsRef.current = null;
        enableRelayMode();
      }
    };

    ws.onclose = () => {
      window.clearTimeout(fallbackTimer);
      if (transportRef.current === 'ws') {
        setConnected(false);
      }
    };
  }, [enableRelayMode, setActiveTransport]);

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      cleanupRelay();
    };
  }, [cleanupRelay]);

  const sendMessage = useCallback(
    (msg: ClientMessage) => {
      if (transportRef.current === 'relay') {
        if (hostRoomRef.current) {
          handleRelayHostMessage(msg, null);
        } else if (guestCodeRef.current && relayRef.current?.isOpen) {
          relayRef.current.publish(getRelayHostTopic(guestCodeRef.current), JSON.stringify(msg));
        } else {
          setErrorMessage('اتصال آنلاین هنوز آماده نشده است.');
        }
        return;
      }

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(msg));
      } else {
        connect();
      }
    },
    [connect, handleRelayHostMessage]
  );

  const refreshRooms = useCallback(() => {
    if (transportRef.current === 'relay') {
      setConnected(true);
      return;
    }
    connect();
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'list_rooms' } satisfies ClientMessage));
    }
  }, [connect]);

  const createRoom = useCallback(
    (gameType: GameType, maxPlayers: number, playerName: string) => {
      if (transportRef.current === 'ws' && wsRef.current?.readyState === WebSocket.OPEN) {
        sendMessage({ type: 'create_room', gameType, maxPlayers, playerName, playerId });
        return;
      }

      // Serverless WSS Relay Host (works on GitHub Pages, mobile data, VPNs & strict NATs!)
      enableRelayMode();
      cleanupRelay();
      setErrorMessage('در حال ساخت اتاق آنلاین...');

      const code = generateRoomCode();
      const maxP = isTwoPlayerOnlyGame(gameType) ? 2 : Math.min(4, Math.max(2, maxPlayers));
      const colors = getColorsForGame(gameType, maxP);
      const hostName = playerName.trim() || 'میزبان';

      const client = new WssRelayClient({
        clientId: `dv_h_${playerId}_${Math.random().toString(36).slice(2, 6)}`,
        roomCode: code,
        preferredMode: 'itty',
        allowModeFallback: true,
        onOpen: () => {
          if (relayRef.current !== client) return;
          client.subscribe(getRelayHostTopic(code));
          const room: RelayRoomState = {
            code,
            gameType,
            maxPlayers: maxP,
            hostId: playerId,
            hostName,
            members: [
              {
                id: playerId,
                name: hostName,
                color: colors[0],
                connected: true,
              },
            ],
            status: 'waiting',
            state: null,
            createdAt: Date.now(),
          };
          hostRoomRef.current = room;
          setActiveRoom(toRelayRoomSummary(room));
          setMySeatIndex(0);
          setConnected(true);
          setErrorMessage(null);
        },
        onMessage: (_topic, payload) => {
          if (relayRef.current !== client) return;
          try {
            const msg = JSON.parse(payload) as ClientMessage;
            const fromId = 'playerId' in msg ? msg.playerId : null;
            handleRelayHostMessage(msg, fromId);
          } catch {
            // ignore malformed JSON
          }
        },
        onError: () => {
          if (relayRef.current !== client) return;
          setErrorMessage('اتصال به سرور رله آنلاین برقرار نشد. اینترنت را بررسی و دوباره تلاش کنید.');
        },
        onClose: () => {
          if (relayRef.current !== client) return;
          setErrorMessage('ارتباط با رله آنلاین قطع شد.');
        },
      });
      relayRef.current = client;
    },
    [cleanupRelay, enableRelayMode, handleRelayHostMessage, playerId, sendMessage]
  );

  const joinRoom = useCallback(
    (codeRaw: string, playerName: string) => {
      const code = codeRaw.trim().toUpperCase();
      if (transportRef.current === 'ws' && wsRef.current?.readyState === WebSocket.OPEN) {
        sendMessage({ type: 'join_room', code, playerName, playerId });
        return;
      }

      // Serverless WSS Relay Guest (primary: pure port 443 itty.ws, automatic fallback: MQTT-over-WSS)
      enableRelayMode();
      cleanupRelay();
      setErrorMessage('در حال اتصال به اتاق...');
      guestCodeRef.current = code;
      joinedRef.current = false;

      const sendJoinPacket = (c: WssRelayClient) => {
        c.publish(
          getRelayHostTopic(code),
          JSON.stringify({
            type: 'join_room',
            code,
            playerName: playerName.trim() || 'بازیکن',
            playerId,
          } satisfies ClientMessage)
        );
      };

      const startJoinAttempt = (mode: 'itty' | 'mqtt') => {
        if (joinedRef.current) return;
        clearJoinTimers();
        if (relayRef.current) {
          const prev = relayRef.current;
          relayRef.current = null;
          prev.close();
        }

        const client = new WssRelayClient({
          clientId: `dv_g_${playerId}_${Math.random().toString(36).slice(2, 6)}`,
          roomCode: code,
          preferredMode: mode,
          allowModeFallback: mode === 'mqtt',
          onOpen: (openedMode) => {
            if (relayRef.current !== client || joinedRef.current) return;
            client.subscribe(getRelayClientTopic(code, playerId));
            // For MQTT, give the broker a brief moment to register SUBSCRIBE before host replies
            const initialDelay = openedMode === 'mqtt' ? 250 : 60;
            joinRetryTimerRef.current = setTimeout(() => {
              if (relayRef.current !== client || joinedRef.current) return;
              sendJoinPacket(client);
              joinRetryTimerRef.current = setTimeout(() => {
                if (relayRef.current !== client || joinedRef.current) return;
                sendJoinPacket(client);
                joinRetryTimerRef.current = setTimeout(() => {
                  if (relayRef.current !== client || joinedRef.current) return;
                  if (mode === 'itty') {
                    // Host may have fallen back to MQTT brokers — try MQTT automatically
                    startJoinAttempt('mqtt');
                  } else {
                    setErrorMessage('اتاق با این کد پیدا نشد یا میزبان آفلاین است.');
                    cleanupRelay();
                  }
                }, mode === 'itty' ? 2400 : 4000);
              }, mode === 'itty' ? 1200 : 2200);
            }, initialDelay);
          },
          onMessage: (_topic, payload) => {
            if (relayRef.current !== client) return;
            try {
              const msg = JSON.parse(payload) as ServerMessage;
              if (msg.type === 'room_joined') {
                joinedRef.current = true;
                clearJoinTimers();
                setActiveRoom(msg.room);
                setMySeatIndex(msg.seatIndex);
                setConnected(true);
                setErrorMessage(null);
              } else if (msg.type === 'room_updated') {
                setActiveRoom(msg.room);
              } else if (msg.type === 'game_state') {
                callbackRef.current(msg.state, msg.roomCode);
              } else if (msg.type === 'error') {
                clearJoinTimers();
                setErrorMessage(msg.message);
              }
            } catch {
              // ignore malformed JSON
            }
          },
          onError: () => {
            if (relayRef.current !== client || joinedRef.current) return;
            clearJoinTimers();
            if (mode === 'itty') {
              startJoinAttempt('mqtt');
            } else {
              setErrorMessage('اتصال به سرور رله آنلاین برقرار نشد. اینترنت را بررسی کنید.');
            }
          },
          onClose: () => {
            if (relayRef.current !== client || joinedRef.current) return;
            clearJoinTimers();
            setErrorMessage('ارتباط با اتاق قطع شد.');
          },
        });
        relayRef.current = client;
      };

      startJoinAttempt('itty');
    },
    [cleanupRelay, clearJoinTimers, enableRelayMode, playerId, sendMessage]
  );

  const leaveRoom = useCallback(() => {
    if (transportRef.current === 'relay') {
      if (activeRoom && guestCodeRef.current && relayRef.current?.isOpen) {
        relayRef.current.publish(
          getRelayHostTopic(guestCodeRef.current),
          JSON.stringify({ type: 'leave_room', code: activeRoom.code, playerId } satisfies ClientMessage)
        );
      }
      cleanupRelay();
      setActiveRoom(null);
      setMySeatIndex(null);
      return;
    }
    if (activeRoom) {
      sendMessage({ type: 'leave_room', code: activeRoom.code, playerId });
    }
    setActiveRoom(null);
    setMySeatIndex(null);
  }, [activeRoom, cleanupRelay, sendMessage, playerId]);

  const startRoom = useCallback(
    (fillWithAI: boolean) => {
      if (!activeRoom) return;
      sendMessage({ type: 'start_room', code: activeRoom.code, playerId, fillWithAI });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendRollDice = useCallback(() => {
    if (!activeRoom) return;
    sendMessage({ type: 'roll_dice', code: activeRoom.code, playerId });
  }, [activeRoom, sendMessage, playerId]);

  const sendLudoMove = useCallback(
    (pawnId: number) => {
      if (!activeRoom) return;
      sendMessage({ type: 'ludo_move', code: activeRoom.code, playerId, pawnId });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendBackgammonMove = useCallback(
    (from: number, to: number) => {
      if (!activeRoom) return;
      sendMessage({ type: 'backgammon_move', code: activeRoom.code, playerId, from, to });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendChessMove = useCallback(
    (fromRow: number, fromCol: number, toRow: number, toCol: number) => {
      if (!activeRoom) return;
      sendMessage({ type: 'chess_move', code: activeRoom.code, playerId, fromRow, fromCol, toRow, toCol });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendOthelloMove = useCallback(
    (row: number, col: number) => {
      if (!activeRoom) return;
      sendMessage({ type: 'othello_move', code: activeRoom.code, playerId, row, col });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendConnect4Drop = useCallback(
    (col: number) => {
      if (!activeRoom) return;
      sendMessage({ type: 'connect4_drop', code: activeRoom.code, playerId, col });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendCheckersMove = useCallback(
    (fromRow: number, fromCol: number, toRow: number, toCol: number) => {
      if (!activeRoom) return;
      sendMessage({ type: 'checkers_move', code: activeRoom.code, playerId, fromRow, fromCol, toRow, toCol });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendMorrisAction = useCallback(
    (to: number, from?: number) => {
      if (!activeRoom) return;
      sendMessage({ type: 'morris_action', code: activeRoom.code, playerId, to, from });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendMancalaSow = useCallback(
    (pitIndex: number) => {
      if (!activeRoom) return;
      sendMessage({ type: 'mancala_sow', code: activeRoom.code, playerId, pitIndex });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendMastermindSecret = useCallback(
    (secret: [number, number, number, number]) => {
      if (!activeRoom) return;
      sendMessage({ type: 'mastermind_secret', code: activeRoom.code, playerId, secret });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendMastermindGuess = useCallback(
    (guess: [number, number, number, number]) => {
      if (!activeRoom) return;
      sendMessage({ type: 'mastermind_guess', code: activeRoom.code, playerId, guess });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendDotsLine = useCallback(
    (edgeIndex: number) => {
      if (!activeRoom) return;
      sendMessage({ type: 'dots_line', code: activeRoom.code, playerId, edgeIndex });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendGomokuPlace = useCallback(
    (row: number, col: number) => {
      if (!activeRoom) return;
      sendMessage({ type: 'gomoku_place', code: activeRoom.code, playerId, row, col });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendQuoridorMove = useCallback(
    (row: number, col: number) => {
      if (!activeRoom) return;
      sendMessage({ type: 'quoridor_move', code: activeRoom.code, playerId, row, col });
    },
    [activeRoom, sendMessage, playerId]
  );

  const sendQuoridorWall = useCallback(
    (row: number, col: number, orientation: 'h' | 'v') => {
      if (!activeRoom) return;
      sendMessage({ type: 'quoridor_wall', code: activeRoom.code, playerId, row, col, orientation });
    },
    [activeRoom, sendMessage, playerId]
  );

  return {
    playerId,
    connected,
    transport,
    rooms,
    activeRoom,
    mySeatIndex,
    errorMessage,
    setErrorMessage,
    connect,
    refreshRooms,
    createRoom,
    joinRoom,
    leaveRoom,
    startRoom,
    sendRollDice,
    sendLudoMove,
    sendBackgammonMove,
    sendChessMove,
    sendOthelloMove,
    sendConnect4Drop,
    sendCheckersMove,
    sendMorrisAction,
    sendMancalaSow,
    sendMastermindSecret,
    sendMastermindGuess,
    sendDotsLine,
    sendGomokuPlace,
    sendQuoridorMove,
    sendQuoridorWall,
  };
}
