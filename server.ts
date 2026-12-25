import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { Chess } from 'chess.js';
import { replayPieceIdentities } from './src/shared/roster.ts';
import type {
  ClientMessage,
  GameStatus,
  MoveRecord,
  PendingRequest,
  PieceColor,
  PlayerSlot,
  PromotionPiece,
  RoomSnapshot,
  SeatRole,
  ServerMessage,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseCliArgs(argv: string[]): { port?: number; host?: string } {
  let port: number | undefined;
  let host: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if ((arg === '--port' || arg === '-p') && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) {
        port = parsed;
      }
      i += 1;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) {
        port = parsed;
      }
    } else if (arg === '--host' && argv[i + 1]) {
      host = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--host=')) {
      host = arg.slice('--host='.length);
    }
  }

  return { port, host };
}

const cliArgs = parseCliArgs(process.argv.slice(2));
const isProduction = process.env.NODE_ENV === 'production';
const PORT = cliArgs.port ?? (isProduction ? Number(process.env.PORT || 3000) : 3000);
const HOST = cliArgs.host ?? '0.0.0.0';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_RE = /^[A-Z0-9]{4}$/;
const SQUARE_RE = /^[a-h][1-8]$/;
const MAX_ROOMS = 500;
const ROOM_IDLE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const MAX_SPECTATORS = 20;

interface ConnectedClient {
  ws: WebSocket;
  playerId: string;
  roomCode: string | null;
  role: SeatRole;
  isAlive: boolean;
}

interface RoomPlayer extends PlayerSlot {
  playerId: string | null;
}

interface GameRoom {
  roomCode: string;
  chess: Chess;
  players: { w: RoomPlayer; b: RoomPlayer };
  status: GameStatus;
  winner: PieceColor | null;
  pendingRequest: PendingRequest | null;
  clients: Set<ConnectedClient>;
  createdAt: number;
  updatedAt: number;
}

const rooms = new Map<string, GameRoom>();

function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20);
  return cleaned || fallback;
}

function sanitizePlayerId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 8 || trimmed.length > 64) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) return null;
  return trimmed;
}

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 6).toUpperCase();
}

function pruneStaleRooms() {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (room.clients.size === 0 && now - room.updatedAt > ROOM_IDLE_TTL_MS) {
      rooms.delete(code);
    }
  }
}

setInterval(pruneStaleRooms, 1000 * 60 * 15).unref?.();

function computeChessStatus(chess: Chess): { status: GameStatus; winner: PieceColor | null } {
  if (chess.isCheckmate()) {
    const winner: PieceColor = chess.turn() === 'w' ? 'b' : 'w';
    return { status: 'checkmate', winner };
  }
  if (chess.isStalemate()) return { status: 'stalemate', winner: null };
  if (chess.isThreefoldRepetition()) return { status: 'draw_threefold', winner: null };
  if (chess.isInsufficientMaterial()) return { status: 'draw_insufficient', winner: null };
  if (chess.isDraw()) return { status: 'draw_fifty', winner: null };
  return { status: 'active', winner: null };
}

function buildSnapshot(room: GameRoom, yourRole: SeatRole): RoomSnapshot {
  const verbose = room.chess.history({ verbose: true });
  const { piecesBySquare, captured } = replayPieceIdentities(
    verbose.map((m) => ({
      from: m.from,
      to: m.to,
      flags: m.flags,
      color: m.color,
      promotion: m.promotion as PromotionPiece | undefined,
    }))
  );

  // Build move records with deterministic monument ids by stepping through initial map
  const history: MoveRecord[] = [];
  const trackMap = replayPieceIdentities([]).piecesBySquare;
  for (const m of verbose) {
    const moving = trackMap[m.from];
    let capturedId: string | undefined;

    if (m.flags.includes('e')) {
      const epSq = `${m.to[0]}${m.from[1]}`;
      capturedId = trackMap[epSq]?.id;
      delete trackMap[epSq];
    } else if (trackMap[m.to]) {
      capturedId = trackMap[m.to].id;
    }

    history.push({
      from: m.from,
      to: m.to,
      san: m.san,
      color: m.color,
      piece: m.piece,
      captured: m.captured,
      promotion: m.promotion as PromotionPiece | undefined,
      pieceId: moving?.id || `${m.color}_${m.piece}_${m.from}`,
      capturedId,
    });

    if (moving) {
      delete trackMap[m.from];
      trackMap[m.to] = moving;
    }
    if (m.flags.includes('k')) {
      const rank = m.from[1];
      if (trackMap[`h${rank}`]) {
        trackMap[`f${rank}`] = trackMap[`h${rank}`];
        delete trackMap[`h${rank}`];
      }
    } else if (m.flags.includes('q')) {
      const rank = m.from[1];
      if (trackMap[`a${rank}`]) {
        trackMap[`d${rank}`] = trackMap[`a${rank}`];
        delete trackMap[`a${rank}`];
      }
    }
  }

  const last = verbose.length > 0 ? verbose[verbose.length - 1] : null;
  let spectatorCount = 0;
  for (const client of room.clients) {
    if (client.role === 'spectator') spectatorCount++;
  }

  return {
    roomCode: room.roomCode,
    fen: room.chess.fen(),
    turn: room.chess.turn(),
    status: room.status,
    winner: room.winner,
    inCheck: room.chess.inCheck(),
    history,
    lastMove: last ? { from: last.from, to: last.to } : null,
    piecesBySquare,
    captured,
    players: {
      w: {
        name: room.players.w.name,
        connected: room.players.w.connected,
        joined: room.players.w.joined,
      },
      b: {
        name: room.players.b.name,
        connected: room.players.b.connected,
        joined: room.players.b.joined,
      },
    },
    spectatorCount,
    pendingRequest: room.pendingRequest,
    yourRole,
    updatedAt: room.updatedAt,
  };
}

function sendJson(ws: WebSocket, payload: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(
  room: GameRoom,
  event: NonNullable<Extract<ServerMessage, { type: 'room_state' }>['event']>
) {
  room.updatedAt = Date.now();
  for (const client of room.clients) {
    sendJson(client.ws, {
      type: 'room_state',
      snapshot: buildSnapshot(room, client.role),
      event,
    });
  }
}

function leaveCurrentRoom(client: ConnectedClient) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  if (!room) {
    client.roomCode = null;
    client.role = 'spectator';
    return;
  }

  room.clients.delete(client);
  if (client.role === 'w' || client.role === 'b') {
    const slot = room.players[client.role];
    const stillConnected = Array.from(room.clients).some(
      (c) => c.role === client.role && c.playerId === slot.playerId
    );
    if (!stillConnected) {
      slot.connected = false;
    }
  }
  client.roomCode = null;
  client.role = 'spectator';
  broadcastRoom(room, 'presence');
}

function isGameFinished(status: GameStatus): boolean {
  return status !== 'waiting' && status !== 'active';
}

function getOpponent(color: PieceColor): PieceColor {
  return color === 'w' ? 'b' : 'w';
}

function startRematch(room: GameRoom) {
  room.chess = new Chess();
  // Swap colors fairly on rematch
  const oldW = { ...room.players.w };
  const oldB = { ...room.players.b };
  room.players.w = {
    playerId: oldB.playerId,
    name: oldB.name,
    joined: oldB.joined,
    connected: oldB.connected,
  };
  room.players.b = {
    playerId: oldW.playerId,
    name: oldW.name,
    joined: oldW.joined,
    connected: oldW.connected,
  };

  for (const c of room.clients) {
    if (c.playerId && c.playerId === room.players.w.playerId) c.role = 'w';
    else if (c.playerId && c.playerId === room.players.b.playerId) c.role = 'b';
    else c.role = 'spectator';
  }

  room.status = room.players.w.joined && room.players.b.joined ? 'active' : 'waiting';
  room.winner = null;
  room.pendingRequest = null;
  broadcastRoom(room, 'reset');
}

function handleMessage(client: ConnectedClient, raw: string) {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw) as ClientMessage;
  } catch {
    sendJson(client.ws, { type: 'error', code: 'BAD_JSON', message: 'Invalid message format.' });
    return;
  }

  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
    return;
  }

  if (msg.type === 'ping') {
    sendJson(client.ws, { type: 'pong' });
    return;
  }

  if (msg.type === 'create_room') {
    const playerId = sanitizePlayerId(msg.playerId);
    if (!playerId) {
      sendJson(client.ws, { type: 'error', code: 'BAD_PLAYER', message: 'Invalid player session.' });
      return;
    }

    if (rooms.size >= MAX_ROOMS) {
      pruneStaleRooms();
      if (rooms.size >= MAX_ROOMS) {
        sendJson(client.ws, {
          type: 'error',
          code: 'SERVER_FULL',
          message: 'Server has reached maximum active rooms.',
        });
        return;
      }
    }

    leaveCurrentRoom(client);

    const code = generateRoomCode();
    const pref = msg.colorPreference;
    const assignedColor: PieceColor =
      pref === 'w' ? 'w' : pref === 'b' ? 'b' : Math.random() < 0.5 ? 'w' : 'b';
    const playerName = sanitizeName(
      msg.name,
      assignedColor === 'w' ? 'Player 1 (Bone)' : 'Player 1 (Obsidian)'
    );

    const room: GameRoom = {
      roomCode: code,
      chess: new Chess(),
      players: {
        w: {
          playerId: assignedColor === 'w' ? playerId : null,
          name: assignedColor === 'w' ? playerName : 'Waiting...',
          joined: assignedColor === 'w',
          connected: assignedColor === 'w',
        },
        b: {
          playerId: assignedColor === 'b' ? playerId : null,
          name: assignedColor === 'b' ? playerName : 'Waiting...',
          joined: assignedColor === 'b',
          connected: assignedColor === 'b',
        },
      },
      status: 'waiting',
      winner: null,
      pendingRequest: null,
      clients: new Set(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    rooms.set(code, room);
    client.playerId = playerId;
    client.roomCode = code;
    client.role = assignedColor;
    room.clients.add(client);

    sendJson(client.ws, {
      type: 'room_state',
      snapshot: buildSnapshot(room, assignedColor),
      event: 'created',
    });
    return;
  }

  if (msg.type === 'join_room') {
    const code = typeof msg.roomCode === 'string' ? msg.roomCode.trim().toUpperCase() : '';
    const playerId = sanitizePlayerId(msg.playerId);
    if (!ROOM_CODE_RE.test(code) || !playerId) {
      sendJson(client.ws, {
        type: 'error',
        code: 'BAD_ROOM_CODE',
        message: 'Enter a valid 4-character room code.',
      });
      return;
    }

    const room = rooms.get(code);
    if (!room) {
      sendJson(client.ws, {
        type: 'error',
        code: 'ROOM_NOT_FOUND',
        message: `Room ${code} was not found. Check the code or start a new game.`,
      });
      return;
    }

    // If reconnecting to the same room on same socket, detach cleanly first
    if (client.roomCode !== code) {
      leaveCurrentRoom(client);
    } else {
      room.clients.delete(client);
    }

    const incomingName = sanitizeName(msg.name, '');
    let role: SeatRole = 'spectator';

    if (room.players.w.playerId === playerId) {
      role = 'w';
      room.players.w.connected = true;
      room.players.w.joined = true;
      if (incomingName) room.players.w.name = incomingName;
    } else if (room.players.b.playerId === playerId) {
      role = 'b';
      room.players.b.connected = true;
      room.players.b.joined = true;
      if (incomingName) room.players.b.name = incomingName;
    } else if (!room.players.w.joined) {
      role = 'w';
      room.players.w.playerId = playerId;
      room.players.w.joined = true;
      room.players.w.connected = true;
      room.players.w.name = incomingName || 'Player 2 (Bone)';
    } else if (!room.players.b.joined) {
      role = 'b';
      room.players.b.playerId = playerId;
      room.players.b.joined = true;
      room.players.b.connected = true;
      room.players.b.name = incomingName || 'Player 2 (Obsidian)';
    } else {
      let spectators = 0;
      for (const c of room.clients) {
        if (c.role === 'spectator') spectators++;
      }
      if (spectators >= MAX_SPECTATORS) {
        sendJson(client.ws, {
          type: 'error',
          code: 'ROOM_FULL',
          message: 'This game already has the maximum number of spectators.',
        });
        return;
      }
      role = 'spectator';
    }

    if (room.status === 'waiting' && room.players.w.joined && room.players.b.joined) {
      room.status = 'active';
    }

    client.playerId = playerId;
    client.roomCode = code;
    client.role = role;
    room.clients.add(client);

    broadcastRoom(room, 'joined');
    return;
  }

  // All subsequent messages require an active room & player seat
  const code = typeof msg.roomCode === 'string' ? msg.roomCode.trim().toUpperCase() : '';
  const playerId = sanitizePlayerId(msg.playerId);
  if (!ROOM_CODE_RE.test(code) || !playerId) return;

  const room = rooms.get(code);
  if (!room || !room.clients.has(client)) return;

  if (client.role !== 'w' && client.role !== 'b') {
    sendJson(client.ws, {
      type: 'error',
      code: 'SPECTATOR',
      message: 'Spectators cannot modify the game.',
    });
    return;
  }

  const role: PieceColor = client.role;
  const slot = room.players[role];
  if (slot.playerId !== playerId) return;

  if (msg.type === 'move') {
    if (room.status !== 'active') {
      sendJson(client.ws, {
        type: 'error',
        code: 'GAME_NOT_ACTIVE',
        message: room.status === 'waiting' ? 'Waiting for your opponent to join.' : 'Game is already over.',
      });
      return;
    }

    if (room.chess.turn() !== role) {
      sendJson(client.ws, {
        type: 'error',
        code: 'NOT_YOUR_TURN',
        message: 'It is your opponent’s turn.',
      });
      return;
    }

    if (!SQUARE_RE.test(msg.from) || !SQUARE_RE.test(msg.to)) {
      sendJson(client.ws, { type: 'error', code: 'BAD_SQUARE', message: 'Invalid move coordinates.' });
      return;
    }

    const promo =
      msg.promotion === 'q' || msg.promotion === 'r' || msg.promotion === 'b' || msg.promotion === 'n'
        ? msg.promotion
        : undefined;

    let moveResult;
    try {
      moveResult = room.chess.move({
        from: msg.from,
        to: msg.to,
        promotion: promo,
      });
    } catch {
      moveResult = null;
    }

    if (!moveResult) {
      sendJson(client.ws, { type: 'error', code: 'ILLEGAL_MOVE', message: 'That move is not legal.' });
      return;
    }

    room.pendingRequest = null;
    const outcome = computeChessStatus(room.chess);
    room.status = outcome.status;
    room.winner = outcome.winner;

    let event: 'move' | 'capture' | 'check' | 'gameover' = 'move';
    if (outcome.status !== 'active') event = 'gameover';
    else if (room.chess.inCheck()) event = 'check';
    else if (moveResult.captured) event = 'capture';

    broadcastRoom(room, event);
    return;
  }

  if (msg.type === 'resign') {
    if (room.status !== 'active' && room.status !== 'waiting') return;
    room.status = 'resigned';
    room.winner = getOpponent(role);
    room.pendingRequest = null;
    broadcastRoom(room, 'gameover');
    return;
  }

  if (msg.type === 'offer_draw') {
    if (room.status !== 'active') return;
    room.pendingRequest = { type: 'draw', from: role };
    broadcastRoom(room, 'request');
    return;
  }

  if (msg.type === 'respond_draw') {
    if (room.status !== 'active') return;
    if (!room.pendingRequest || room.pendingRequest.type !== 'draw' || room.pendingRequest.from === role) {
      return;
    }
    if (msg.accept) {
      room.status = 'draw_agreement';
      room.winner = null;
      room.pendingRequest = null;
      broadcastRoom(room, 'gameover');
    } else {
      room.pendingRequest = null;
      broadcastRoom(room, 'request');
    }
    return;
  }

  if (msg.type === 'request_undo') {
    if (room.status !== 'active') return;
    if (room.chess.history().length === 0) return;
    room.pendingRequest = { type: 'undo', from: role };
    broadcastRoom(room, 'request');
    return;
  }

  if (msg.type === 'respond_undo') {
    if (room.status !== 'active') return;
    if (!room.pendingRequest || room.pendingRequest.type !== 'undo' || room.pendingRequest.from === role) {
      return;
    }
    if (msg.accept) {
      room.chess.undo();
      room.pendingRequest = null;
      broadcastRoom(room, 'undo');
    } else {
      room.pendingRequest = null;
      broadcastRoom(room, 'request');
    }
    return;
  }

  if (msg.type === 'request_rematch') {
    if (!isGameFinished(room.status)) return;
    if (room.pendingRequest?.type === 'rematch' && room.pendingRequest.from !== role) {
      startRematch(room);
    } else {
      room.pendingRequest = { type: 'rematch', from: role };
      broadcastRoom(room, 'request');
    }
    return;
  }

  if (msg.type === 'respond_rematch') {
    if (!isGameFinished(room.status)) return;
    if (!room.pendingRequest || room.pendingRequest.type !== 'rematch' || room.pendingRequest.from === role) {
      return;
    }
    if (msg.accept) {
      startRematch(room);
    } else {
      room.pendingRequest = null;
      broadcastRoom(room, 'request');
    }
  }
}

async function bootstrap() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!ROOM_CODE_RE.test(code)) {
      res.status(400).json({ exists: false, message: 'Invalid room code.' });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false, message: 'Room not found.' });
      return;
    }
    res.json({
      exists: true,
      roomCode: code,
      status: room.status,
      openSeats: (room.players.w.joined ? 0 : 1) + (room.players.b.joined ? 0 : 1),
      players: {
        w: { name: room.players.w.name, joined: room.players.w.joined, connected: room.players.w.connected },
        b: { name: room.players.b.name, joined: room.players.b.joined, connected: room.players.b.connected },
      },
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

  wss.on('connection', (ws) => {
    const client: ConnectedClient = {
      ws,
      playerId: '',
      roomCode: null,
      role: 'spectator',
      isAlive: true,
    };

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (data) => {
      handleMessage(client, String(data));
    });

    ws.on('close', () => {
      leaveCurrentRoom(client);
    });

    ws.on('error', () => {
      leaveCurrentRoom(client);
    });
  });

  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      ws.ping();
    });
  }, 25000);
  heartbeat.unref?.();

  wss.on('close', () => clearInterval(heartbeat));

  wss.on('error', (err) => {
    console.error('WebSocket server error:', err);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server, path: '/__vite_hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  server.listen(PORT, HOST, () => {
    console.log(`Mesoamerican 3D Chess server listening on http://localhost:${PORT}`);
  });

  const shutdown = () => {
    clearInterval(heartbeat);
    wss.close();
    server.close(() => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
