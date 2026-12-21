import { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { type DataConnection } from 'peerjs';
import {
  applyClientActionToState,
  createInitialRoomGameState,
  generateRoomCode,
  getColorsForGame,
  isTwoPlayerOnlyGame,
  sanitizeStateForSeat,
  stepRoomAI,
} from '../game/roomHostCore.ts';
import type {
  ClientMessage,
  GameType,
  PlayerColor,
  PlayerSeat,
  RoomSummary,
  ServerMessage,
  UnifiedGameState,
} from '../game/types.ts';

export type MultiplayerTransport = 'ws' | 'p2p' | null;

const PEER_PREFIX = 'divantable-room-';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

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

interface P2PMember {
  id: string;
  name: string;
  color: PlayerColor;
  connected: boolean;
  conn: DataConnection | null;
}

interface P2PRoomState {
  code: string;
  gameType: GameType;
  maxPlayers: number;
  hostId: string;
  hostName: string;
  members: P2PMember[];
  status: 'waiting' | 'playing' | 'finished';
  state: UnifiedGameState | null;
  createdAt: number;
}

function toP2PRoomSummary(room: P2PRoomState): RoomSummary {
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
    msg.type === 'gomoku_place'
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
  const peerRef = useRef<Peer | null>(null);
  const guestConnRef = useRef<DataConnection | null>(null);
  const hostRoomRef = useRef<P2PRoomState | null>(null);
  const aiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transportRef = useRef<MultiplayerTransport>(null);
  const callbackRef = useRef(onGameStateReceived);
  callbackRef.current = onGameStateReceived;

  const setActiveTransport = useCallback((next: MultiplayerTransport) => {
    transportRef.current = next;
    setTransport(next);
  }, []);

  const cleanupP2P = useCallback(() => {
    if (aiTimerRef.current) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (guestConnRef.current) {
      try {
        guestConnRef.current.close();
      } catch {
        // ignore
      }
      guestConnRef.current = null;
    }
    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch {
        // ignore
      }
      peerRef.current = null;
    }
    hostRoomRef.current = null;
  }, []);

  const enableP2PMode = useCallback(() => {
    setActiveTransport('p2p');
    setConnected(true);
    setErrorMessage(null);
  }, [setActiveTransport]);

  const sendToPeerMember = useCallback((conn: DataConnection | null, msg: ServerMessage) => {
    if (conn && conn.open) {
      conn.send(msg);
    }
  }, []);

  const broadcastP2PRoom = useCallback(
    (room: P2PRoomState, msg: ServerMessage) => {
      if (msg.type === 'room_updated') {
        setActiveRoom(msg.room);
      }
      for (const m of room.members) {
        if (m.id !== playerId) {
          sendToPeerMember(m.conn, msg);
        }
      }
    },
    [playerId, sendToPeerMember]
  );

  const broadcastP2PGameState = useCallback(
    (room: P2PRoomState) => {
      if (!room.state) return;
      room.members.forEach((m, idx) => {
        const sanitized = sanitizeStateForSeat(room.state!, idx);
        if (m.id === playerId) {
          callbackRef.current(sanitized, room.code);
        } else {
          sendToPeerMember(m.conn, {
            type: 'game_state',
            state: sanitized,
            roomCode: room.code,
          });
        }
      });
    },
    [playerId, sendToPeerMember]
  );

  const scheduleP2PAI = useCallback(
    (room: P2PRoomState) => {
      if (aiTimerRef.current) {
        clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
      if (!room.state || room.state.phase === 'finished') {
        if (room.state?.phase === 'finished') {
          room.status = 'finished';
          broadcastP2PRoom(room, { type: 'room_updated', room: toP2PRoomSummary(room) });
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
          broadcastP2PGameState(hostRoomRef.current);
          scheduleP2PAI(hostRoomRef.current);
        }
      }, 750);
    },
    [broadcastP2PGameState, broadcastP2PRoom]
  );

  const handleP2PHostMessage = useCallback(
    (msg: ClientMessage, senderConn: DataConnection | null) => {
      const room = hostRoomRef.current;
      if (!room) return;

      if (msg.type === 'join_room') {
        const existingIdx = room.members.findIndex((m) => m.id === msg.playerId);
        if (existingIdx !== -1) {
          room.members[existingIdx].conn = senderConn;
          room.members[existingIdx].connected = true;
          if (room.state) room.state.players[existingIdx].connected = true;
          sendToPeerMember(senderConn, {
            type: 'room_joined',
            room: toP2PRoomSummary(room),
            seatIndex: existingIdx,
          });
          broadcastP2PRoom(room, { type: 'room_updated', room: toP2PRoomSummary(room) });
          if (room.state) {
            sendToPeerMember(senderConn, {
              type: 'game_state',
              state: sanitizeStateForSeat(room.state, existingIdx),
              roomCode: room.code,
            });
          }
          return;
        }

        if (room.status !== 'waiting') {
          sendToPeerMember(senderConn, { type: 'error', message: 'این بازی هم‌اکنون در حال اجراست.' });
          return;
        }
        if (room.members.length >= room.maxPlayers) {
          sendToPeerMember(senderConn, { type: 'error', message: 'ظرفیت اتاق تکمیل است.' });
          return;
        }

        const colors = getColorsForGame(room.gameType, room.maxPlayers);
        const seatIndex = room.members.length;
        room.members.push({
          id: msg.playerId,
          name: msg.playerName.trim() || `بازیکن ${seatIndex + 1}`,
          color: colors[seatIndex],
          connected: true,
          conn: senderConn,
        });

        sendToPeerMember(senderConn, {
          type: 'room_joined',
          room: toP2PRoomSummary(room),
          seatIndex,
        });
        broadcastP2PRoom(room, { type: 'room_updated', room: toP2PRoomSummary(room) });
        return;
      }

      if (msg.type === 'leave_room') {
        if (msg.playerId === room.hostId) {
          cleanupP2P();
          setActiveRoom(null);
          setMySeatIndex(null);
          return;
        }
        room.members = room.members.filter((m) => m.id !== msg.playerId);
        broadcastP2PRoom(room, { type: 'room_updated', room: toP2PRoomSummary(room) });
        return;
      }

      if (msg.type === 'start_room') {
        if (msg.playerId !== room.hostId) {
          sendToPeerMember(senderConn, { type: 'error', message: 'فقط میزبان می‌تواند بازی را شروع کند.' });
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
        broadcastP2PRoom(room, { type: 'room_updated', room: toP2PRoomSummary(room) });
        broadcastP2PGameState(room);
        scheduleP2PAI(room);
        return;
      }

      if (isGameplayAction(msg)) {
        if (!room.state || room.state.phase === 'finished') return;
        const currentSeat = room.state.players[room.state.turnIndex];
        if (!currentSeat || currentSeat.id !== msg.playerId) {
          if (senderConn) {
            sendToPeerMember(senderConn, { type: 'error', message: 'اکنون نوبت شما نیست.' });
          } else {
            setErrorMessage('اکنون نوبت شما نیست.');
          }
          return;
        }
        const nextState = applyClientActionToState(room.state, msg);
        room.state = nextState;
        broadcastP2PGameState(room);
        scheduleP2PAI(room);
      }
    },
    [broadcastP2PGameState, broadcastP2PRoom, cleanupP2P, scheduleP2PAI, sendToPeerMember]
  );

  const connect = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (transportRef.current === 'p2p') {
      setConnected(true);
      return;
    }
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    // On GitHub Pages / static hosts without VITE_WS_URL, switch directly to serverless WebRTC P2P mode
    if (isLikelyStaticHost() || wsFailedRef.current) {
      enableP2PMode();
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
      enableP2PMode();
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
        enableP2PMode();
      }
    }, 2200);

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
        enableP2PMode();
      }
    };

    ws.onclose = () => {
      window.clearTimeout(fallbackTimer);
      if (transportRef.current === 'ws') {
        setConnected(false);
      }
    };
  }, [enableP2PMode, setActiveTransport]);

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      cleanupP2P();
    };
  }, [cleanupP2P]);

  const sendMessage = useCallback(
    (msg: ClientMessage) => {
      if (transportRef.current === 'p2p') {
        if (hostRoomRef.current) {
          handleP2PHostMessage(msg, null);
        } else if (guestConnRef.current && guestConnRef.current.open) {
          guestConnRef.current.send(msg);
        } else {
          setErrorMessage('اتصال مستقیم P2P هنوز آماده نشده است.');
        }
        return;
      }

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(msg));
      } else {
        connect();
      }
    },
    [connect, handleP2PHostMessage]
  );

  const refreshRooms = useCallback(() => {
    if (transportRef.current === 'p2p') {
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

      // Serverless WebRTC P2P host creation (works directly on GitHub Pages!)
      enableP2PMode();
      cleanupP2P();
      setErrorMessage('در حال ساخت اتاق آنلاین P2P...');

      const code = generateRoomCode();
      const maxP = isTwoPlayerOnlyGame(gameType) ? 2 : Math.min(4, Math.max(2, maxPlayers));
      const colors = getColorsForGame(gameType, maxP);
      const hostName = playerName.trim() || 'میزبان';

      const peer = new Peer(`${PEER_PREFIX}${code}`, {
        config: { iceServers: ICE_SERVERS },
      });
      peerRef.current = peer;

      peer.on('open', () => {
        const room: P2PRoomState = {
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
              conn: null,
            },
          ],
          status: 'waiting',
          state: null,
          createdAt: Date.now(),
        };
        hostRoomRef.current = room;
        setActiveRoom(toP2PRoomSummary(room));
        setMySeatIndex(0);
        setConnected(true);
        setErrorMessage(null);
      });

      peer.on('connection', (conn) => {
        conn.on('data', (raw) => {
          handleP2PHostMessage(raw as ClientMessage, conn);
        });
        conn.on('close', () => {
          const room = hostRoomRef.current;
          if (!room) return;
          const member = room.members.find((m) => m.conn === conn);
          if (member) {
            member.connected = false;
            member.conn = null;
            if (room.state) {
              const seat = room.state.players.find((p) => p.id === member.id);
              if (seat) seat.connected = false;
            }
            broadcastP2PRoom(room, { type: 'room_updated', room: toP2PRoomSummary(room) });
          }
        });
      });

      peer.on('error', () => {
        setErrorMessage('خطا در اتصال به شبکه P2P. اینترنت را بررسی کرده و دوباره تلاش کنید.');
      });
    },
    [broadcastP2PRoom, cleanupP2P, enableP2PMode, handleP2PHostMessage, playerId, sendMessage]
  );

  const joinRoom = useCallback(
    (codeRaw: string, playerName: string) => {
      const code = codeRaw.trim().toUpperCase();
      if (transportRef.current === 'ws' && wsRef.current?.readyState === WebSocket.OPEN) {
        sendMessage({ type: 'join_room', code, playerName, playerId });
        return;
      }

      // Serverless WebRTC P2P guest join (works directly on GitHub Pages!)
      enableP2PMode();
      cleanupP2P();
      setErrorMessage('در حال اتصال به اتاق...');

      const peer = new Peer({
        config: { iceServers: ICE_SERVERS },
      });
      peerRef.current = peer;

      const joinTimeout = window.setTimeout(() => {
        if (!guestConnRef.current?.open) {
          setErrorMessage('اتاق با این کد پیدا نشد یا میزبان آنلاین نیست.');
          cleanupP2P();
        }
      }, 9000);

      peer.on('open', () => {
        const conn = peer.connect(`${PEER_PREFIX}${code}`, { reliable: true });
        guestConnRef.current = conn;

        conn.on('open', () => {
          window.clearTimeout(joinTimeout);
          setConnected(true);
          setErrorMessage(null);
          conn.send({
            type: 'join_room',
            code,
            playerName: playerName.trim() || 'بازیکن',
            playerId,
          } satisfies ClientMessage);
        });

        conn.on('data', (raw) => {
          const msg = raw as ServerMessage;
          if (msg.type === 'room_joined') {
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
        });

        conn.on('close', () => {
          window.clearTimeout(joinTimeout);
          setErrorMessage('ارتباط با میزبان اتاق قطع شد.');
        });

        conn.on('error', () => {
          window.clearTimeout(joinTimeout);
          setErrorMessage('اتصال مستقیم به اتاق برقرار نشد.');
        });
      });

      peer.on('error', () => {
        window.clearTimeout(joinTimeout);
        setErrorMessage('اتاق با این کد پیدا نشد یا میزبان آفلاین است.');
      });
    },
    [cleanupP2P, enableP2PMode, playerId, sendMessage]
  );

  const leaveRoom = useCallback(() => {
    if (transportRef.current === 'p2p') {
      if (activeRoom && guestConnRef.current?.open) {
        guestConnRef.current.send({ type: 'leave_room', code: activeRoom.code, playerId } satisfies ClientMessage);
      }
      cleanupP2P();
      setActiveRoom(null);
      setMySeatIndex(null);
      return;
    }
    if (activeRoom) {
      sendMessage({ type: 'leave_room', code: activeRoom.code, playerId });
    }
    setActiveRoom(null);
    setMySeatIndex(null);
  }, [activeRoom, cleanupP2P, sendMessage, playerId]);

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
  };
}
