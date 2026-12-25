import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  Flag,
  Handshake,
  List,
  LogOut,
  MoreHorizontal,
  QrCode,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LobbyModal } from './components/LobbyModal.tsx';
import { LoreSheet } from './components/LoreSheet.tsx';
import { MovesSheet } from './components/MovesSheet.tsx';
import { PromotionModal } from './components/PromotionModal.tsx';
import { ShareModal } from './components/ShareModal.tsx';
import { playStoneSound, setSoundEnabled } from './lib/audio.ts';
import { MesoamericanBoardEngine, type CameraPreset } from './lib/boardEngine.ts';
import { SIDE_LABEL, createInitialPiecesBySquare, replayPieceIdentities } from './shared/roster.ts';
import type {
  ClientMessage,
  ColorPreference,
  GameMode,
  GameStatus,
  MoveRecord,
  PieceColor,
  PieceIdentity,
  PromotionPiece,
  RoomSnapshot,
  SeatRole,
  ServerMessage,
} from './shared/types.ts';

const PLAYER_ID_KEY = 'meso_chess_player_id';
const PLAYER_NAME_KEY = 'meso_chess_player_name';

function getOrCreatePlayerId(): string {
  try {
    const existing = localStorage.getItem(PLAYER_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `p_${Math.random().toString(36).slice(2, 14)}${Date.now().toString(36)}`;
    localStorage.setItem(PLAYER_ID_KEY, id);
    return id;
  } catch {
    return `p_${Math.random().toString(36).slice(2, 14)}`;
  }
}

function getInitialRoomFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const code = new URLSearchParams(window.location.search).get('room') || '';
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
}

function findKingSquare(chess: Chess, color: PieceColor): string | null {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell && cell.type === 'k' && cell.color === color) {
        return cell.square;
      }
    }
  }
  return null;
}

function computeLocalStatus(chess: Chess): { status: GameStatus; winner: PieceColor | null } {
  if (chess.isCheckmate()) {
    return { status: 'checkmate', winner: chess.turn() === 'w' ? 'b' : 'w' };
  }
  if (chess.isStalemate()) return { status: 'stalemate', winner: null };
  if (chess.isThreefoldRepetition()) return { status: 'draw_threefold', winner: null };
  if (chess.isInsufficientMaterial()) return { status: 'draw_insufficient', winner: null };
  if (chess.isDraw()) return { status: 'draw_fifty', winner: null };
  return { status: 'active', winner: null };
}

function buildLocalSnapshot(chess: Chess): RoomSnapshot {
  const verbose = chess.history({ verbose: true });
  const { piecesBySquare, captured } = replayPieceIdentities(
    verbose.map((m) => ({
      from: m.from,
      to: m.to,
      flags: m.flags,
      color: m.color,
      promotion: m.promotion as PromotionPiece | undefined,
    }))
  );

  const history: MoveRecord[] = [];
  const track = createInitialPiecesBySquare();
  for (const m of verbose) {
    const moving = track[m.from];
    let capturedId: string | undefined;
    if (m.flags.includes('e')) {
      const epSq = `${m.to[0]}${m.from[1]}`;
      capturedId = track[epSq]?.id;
      delete track[epSq];
    } else if (track[m.to]) {
      capturedId = track[m.to].id;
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
      delete track[m.from];
      track[m.to] = moving;
    }
    if (m.flags.includes('k')) {
      const rank = m.from[1];
      if (track[`h${rank}`]) {
        track[`f${rank}`] = track[`h${rank}`];
        delete track[`h${rank}`];
      }
    } else if (m.flags.includes('q')) {
      const rank = m.from[1];
      if (track[`a${rank}`]) {
        track[`d${rank}`] = track[`a${rank}`];
        delete track[`a${rank}`];
      }
    }
  }

  const last = verbose.length > 0 ? verbose[verbose.length - 1] : null;
  const { status, winner } = computeLocalStatus(chess);
  return {
    roomCode: 'LOCAL',
    fen: chess.fen(),
    turn: chess.turn(),
    status,
    winner,
    inCheck: chess.inCheck(),
    history,
    lastMove: last ? { from: last.from, to: last.to } : null,
    piecesBySquare,
    captured,
    players: {
      w: { name: 'Bone & Gold', joined: true, connected: true },
      b: { name: 'Obsidian & Turquoise', joined: true, connected: true },
    },
    spectatorCount: 0,
    pendingRequest: null,
    yourRole: chess.turn(),
    updatedAt: Date.now(),
  };
}

function getGameOverCopy(snapshot: RoomSnapshot): { title: string; subtitle: string } {
  const winnerLabel = snapshot.winner ? SIDE_LABEL[snapshot.winner] : null;
  switch (snapshot.status) {
    case 'checkmate':
      return {
        title: 'Checkmate',
        subtitle: winnerLabel ? `${winnerLabel} wins the match.` : 'Checkmate.',
      };
    case 'resigned':
      return {
        title: 'Resigned',
        subtitle: winnerLabel ? `${winnerLabel} wins by resignation.` : 'Match ended.',
      };
    case 'stalemate':
      return { title: 'Stalemate', subtitle: 'No legal moves remain. Match is drawn.' };
    case 'draw_agreement':
      return { title: 'Draw Agreed', subtitle: 'Both players agreed to a draw.' };
    case 'draw_threefold':
      return { title: 'Draw', subtitle: 'Threefold repetition.' };
    case 'draw_insufficient':
      return { title: 'Draw', subtitle: 'Insufficient material to checkmate.' };
    case 'draw_fifty':
      return { title: 'Draw', subtitle: 'Fifty-move rule reached.' };
    default:
      return { title: 'Match Over', subtitle: '' };
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MesoamericanBoardEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const activeRoomRef = useRef<string | null>(null);
  const localChessRef = useRef<Chess>(new Chess());
  const prevRoleRef = useRef<SeatRole | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const playerId = useMemo(() => getOrCreatePlayerId(), []);
  const initialJoinCode = useMemo(() => getInitialRoomFromUrl(), []);
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem(PLAYER_NAME_KEY) || '';
    } catch {
      return '';
    }
  });

  const [mode, setMode] = useState<GameMode | null>(null);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [connectionState, setConnectionState] = useState<'idle' | 'open' | 'reconnecting'>('idle');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [inspectedPiece, setInspectedPiece] = useState<{ piece: PieceIdentity; square: string } | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: string; to: string } | null>(null);

  const [activeSheet, setActiveSheet] = useState<'none' | 'lore' | 'moves' | 'menu'>('none');
  const [shareOpen, setShareOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [camPreset, setCamPreset] = useState<CameraPreset>('orbit');
  const [soundOn, setSoundOn] = useState(true);
  const [autoFlipLocal, setAutoFlipLocal] = useState(true);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Derive local chess instance from current snapshot for legal move highlighting
  const chessForMoves = useMemo(() => {
    const c = new Chess();
    if (snapshot) {
      try {
        c.load(snapshot.fen);
      } catch {
        // Keep starting position if FEN fails to parse
      }
    }
    return c;
  }, [snapshot]);

  // Ref mirroring latest state for stable Three.js tap callback
  const stateRef = useRef({
    mode,
    snapshot,
    selectedSquare,
    chessForMoves,
    autoFlipLocal,
  });
  stateRef.current = {
    mode,
    snapshot,
    selectedSquare,
    chessForMoves,
    autoFlipLocal,
  };

  const sendWs = useCallback((msg: ClientMessage): boolean => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }, []);

  const executeLocalMove = useCallback(
    (from: string, to: string, promotion?: PromotionPiece) => {
      const chess = localChessRef.current;
      let moved;
      try {
        moved = chess.move({ from, to, promotion });
      } catch {
        moved = null;
      }
      if (!moved) return;

      const next = buildLocalSnapshot(chess);
      setSnapshot(next);
      setSelectedSquare(null);
      setPendingPromo(null);

      if (next.status !== 'active') playStoneSound('gameover');
      else if (next.inCheck) playStoneSound('check');
      else if (moved.captured) playStoneSound('capture');
      else playStoneSound('move');

      const movedPiece = next.piecesBySquare[to];
      if (movedPiece) {
        setInspectedPiece({ piece: movedPiece, square: to });
      }

      if (stateRef.current.autoFlipLocal && next.status === 'active') {
        engineRef.current?.setPerspectiveForColor(next.turn);
        setCamPreset(next.turn);
      }
    },
    []
  );

  const attemptMove = useCallback(
    (from: string, to: string, promotion?: PromotionPiece) => {
      const st = stateRef.current;
      if (!st.snapshot) return;

      if (st.mode === 'local') {
        executeLocalMove(from, to, promotion);
        return;
      }

      if (st.mode === 'online') {
        const ok = sendWs({
          type: 'move',
          roomCode: st.snapshot.roomCode,
          playerId,
          from,
          to,
          promotion,
        });
        if (!ok) {
          showToast('Reconnecting to server. Please try again.');
        }
        setSelectedSquare(null);
        setPendingPromo(null);
      }
    },
    [executeLocalMove, playerId, sendWs, showToast]
  );

  const handleSquareTap = useCallback(
    (square: string) => {
      const st = stateRef.current;
      if (!st.snapshot || !st.mode) return;

      const piece = st.snapshot.piecesBySquare[square] || null;
      if (piece) {
        setInspectedPiece({ piece, square });
      }

      const canAct =
        st.snapshot.status === 'active' &&
        (st.mode === 'local' || st.snapshot.yourRole === st.snapshot.turn);

      // Check if completing a move from selected square
      if (st.selectedSquare && canAct && st.selectedSquare !== square) {
        const legal = st.chessForMoves.moves({
          square: st.selectedSquare as Square,
          verbose: true,
        });
        const matching = legal.filter((m) => m.to === square);
        if (matching.length > 0) {
          const isPromo = matching.some((m) => Boolean(m.promotion));
          if (isPromo) {
            setPendingPromo({ from: st.selectedSquare, to: square });
            return;
          }
          attemptMove(st.selectedSquare, square);
          return;
        }
      }

      // Otherwise select a movable piece if it belongs to the active turn & player
      if (piece && canAct && piece.color === st.snapshot.turn) {
        setSelectedSquare(square);
        playStoneSound('select');
      } else {
        setSelectedSquare(null);
      }
    },
    [attemptMove]
  );

  // Initialize Three.js engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new MesoamericanBoardEngine(mount, handleSquareTap, (lost) => {
      setContextLost(lost);
    });
    engineRef.current = engine;

    // Show the full museum board orbiting behind the lobby immediately
    engine.syncPieces(createInitialPiecesBySquare(), false);
    engine.setCameraPreset('orbit', true);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleSquareTap]);

  // Sync 3D piece positions whenever snapshot changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (snapshot) {
      engine.syncPieces(snapshot.piecesBySquare, true);
    } else {
      engine.syncPieces(createInitialPiecesBySquare(), false);
    }
  }, [snapshot]);

  // Sync board highlights (selection, legal moves, captures, last move, check)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    if (!snapshot) {
      engine.setHighlights({
        selectedSquare: null,
        legalSquares: [],
        captureSquares: [],
        lastMove: null,
        checkSquare: null,
      });
      return;
    }

    const legalSquares: string[] = [];
    const captureSquares: string[] = [];

    if (selectedSquare && snapshot.status === 'active') {
      const moves = chessForMoves.moves({ square: selectedSquare as Square, verbose: true });
      for (const m of moves) {
        if (m.captured) captureSquares.push(m.to);
        else legalSquares.push(m.to);
      }
    }

    const checkSquare = snapshot.inCheck ? findKingSquare(chessForMoves, snapshot.turn) : null;

    engine.setHighlights({
      selectedSquare,
      legalSquares,
      captureSquares,
      lastMove: snapshot.lastMove,
      checkSquare,
    });
  }, [snapshot, selectedSquare, chessForMoves]);

  // Update URL query string when inside an online room (for easy copy/refresh)
  const syncUrlRoom = useCallback((code: string | null) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (code) url.searchParams.set('room', code);
    else url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  }, []);

  // Open WebSocket and send an initial action
  const connectWebSocket = useCallback(
    (onOpenMsg?: ClientMessage) => {
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      if (wsRef.current) {
        const existing = wsRef.current;
        if (existing.readyState === WebSocket.OPEN && onOpenMsg) {
          existing.send(JSON.stringify(onOpenMsg));
          return;
        }
        if (existing.readyState === WebSocket.CONNECTING) {
          return;
        }
        try {
          existing.close();
        } catch {
          // ignore
        }
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttemptsRef.current = 0;
        setConnectionState('open');
        if (onOpenMsg) {
          ws.send(JSON.stringify(onOpenMsg));
        } else if (activeRoomRef.current) {
          ws.send(
            JSON.stringify({
              type: 'join_room',
              roomCode: activeRoomRef.current,
              playerId,
              name: playerName,
            } satisfies ClientMessage)
          );
        }
      };

      ws.onmessage = (evt) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(evt.data)) as ServerMessage;
        } catch {
          return;
        }

        if (msg.type === 'error') {
          setConnecting(false);
          if (!activeRoomRef.current) {
            setLobbyError(msg.message);
          } else {
            showToast(msg.message);
          }
          return;
        }

        if (msg.type === 'room_state') {
          const snap = msg.snapshot;
          setConnecting(false);
          setLobbyError(null);
          setMode('online');
          setSnapshot(snap);
          activeRoomRef.current = snap.roomCode;
          syncUrlRoom(snap.roomCode);

          // Automatically face player's assigned side on join or rematch seat swap
          if (snap.yourRole === 'w' || snap.yourRole === 'b') {
            if (prevRoleRef.current !== snap.yourRole) {
              engineRef.current?.setPerspectiveForColor(snap.yourRole);
              setCamPreset(snap.yourRole);
              prevRoleRef.current = snap.yourRole;
            }
          } else if (prevRoleRef.current === null) {
            engineRef.current?.setCameraPreset('w');
            setCamPreset('w');
            prevRoleRef.current = 'spectator';
          }

          if (msg.event === 'created') {
            setShareOpen(true);
            showToast(`Room ${snap.roomCode} created. Invite your opponent.`);
          } else if (msg.event === 'joined') {
            setShareOpen(false);
            if (snap.players.w.joined && snap.players.b.joined) {
              showToast('Both players connected. Match started.');
            }
          } else if (msg.event === 'capture') {
            playStoneSound('capture');
          } else if (msg.event === 'check') {
            playStoneSound('check');
          } else if (msg.event === 'gameover') {
            playStoneSound('gameover');
          } else if (msg.event === 'move') {
            playStoneSound('move');
          } else if (msg.event === 'reset') {
            setSelectedSquare(null);
            setPendingPromo(null);
            showToast('Rematch started. Sides swapped.');
          } else if (msg.event === 'undo') {
            setSelectedSquare(null);
            showToast('Last move undone.');
          }

          if (snap.lastMove) {
            const movedPiece = snap.piecesBySquare[snap.lastMove.to];
            if (movedPiece && (msg.event === 'move' || msg.event === 'capture' || msg.event === 'check')) {
              setInspectedPiece({ piece: movedPiece, square: snap.lastMove.to });
            }
          }
        }
      };

      ws.onclose = () => {
        if (wsRef.current !== ws) return;
        wsRef.current = null;

        if (!activeRoomRef.current) {
          setConnectionState('idle');
          setConnecting(false);
          return;
        }

        setConnectionState('reconnecting');
        const delay = Math.min(1000 * Math.pow(1.6, reconnectAttemptsRef.current), 6000);
        reconnectAttemptsRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(() => {
          if (activeRoomRef.current) {
            connectWebSocket();
          }
        }, delay);
      };

      ws.onerror = () => {
        // Error handler followed by onclose
      };
    },
    [playerId, playerName, showToast, syncUrlRoom]
  );

  // Clean up socket on unmount
  useEffect(() => {
    return () => {
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      activeRoomRef.current = null;
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const persistName = (raw: string) => {
    setPlayerName(raw);
    try {
      localStorage.setItem(PLAYER_NAME_KEY, raw);
    } catch {
      // ignore
    }
  };

  const handleCreateOnline = (name: string, colorPreference: ColorPreference) => {
    persistName(name);
    setConnecting(true);
    setLobbyError(null);
    prevRoleRef.current = null;
    connectWebSocket({
      type: 'create_room',
      playerId,
      name,
      colorPreference,
    });
  };

  const handleJoinOnline = (roomCode: string, name: string) => {
    persistName(name);
    setConnecting(true);
    setLobbyError(null);
    prevRoleRef.current = null;
    connectWebSocket({
      type: 'join_room',
      roomCode,
      playerId,
      name,
    });
  };

  const handleStartLocal = () => {
    activeRoomRef.current = null;
    syncUrlRoom(null);
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    const chess = new Chess();
    localChessRef.current = chess;
    setMode('local');
    setSnapshot(buildLocalSnapshot(chess));
    setSelectedSquare(null);
    setPendingPromo(null);
    setActiveSheet('none');
    setShareOpen(false);
    setCamPreset('w');
    engineRef.current?.setPerspectiveForColor('w');
  };

  const handleLeaveToLobby = () => {
    activeRoomRef.current = null;
    prevRoleRef.current = null;
    syncUrlRoom(null);
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setMode(null);
    setSnapshot(null);
    setSelectedSquare(null);
    setPendingPromo(null);
    setActiveSheet('none');
    setShareOpen(false);
    setLobbyError(null);
    setConnectionState('idle');
    setCamPreset('orbit');
    engineRef.current?.setCameraPreset('orbit');
  };

  const handleUndoAction = () => {
    if (!snapshot) return;
    setActiveSheet('none');
    if (mode === 'local') {
      localChessRef.current.undo();
      const next = buildLocalSnapshot(localChessRef.current);
      setSnapshot(next);
      setSelectedSquare(null);
      if (autoFlipLocal) {
        engineRef.current?.setPerspectiveForColor(next.turn);
        setCamPreset(next.turn);
      }
      playStoneSound('select');
    } else if (mode === 'online') {
      sendWs({ type: 'request_undo', roomCode: snapshot.roomCode, playerId });
      showToast('Undo request sent to opponent.');
    }
  };

  const handleOfferDraw = () => {
    if (!snapshot || mode !== 'online') return;
    setActiveSheet('none');
    sendWs({ type: 'offer_draw', roomCode: snapshot.roomCode, playerId });
    showToast('Draw offer sent.');
  };

  const handleResign = () => {
    if (!snapshot || mode !== 'online') return;
    setActiveSheet('none');
    sendWs({ type: 'resign', roomCode: snapshot.roomCode, playerId });
  };

  const handleRematch = () => {
    if (!snapshot) return;
    if (mode === 'local') {
      handleStartLocal();
      return;
    }
    sendWs({ type: 'request_rematch', roomCode: snapshot.roomCode, playerId });
    showToast('Rematch request sent.');
  };

  const handleCycleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const mySide: PieceColor =
    snapshot && (snapshot.yourRole === 'w' || snapshot.yourRole === 'b')
      ? snapshot.yourRole
      : snapshot?.turn || 'w';

  const handleSetCam = (preset: CameraPreset) => {
    setCamPreset(preset);
    engineRef.current?.setCameraPreset(preset);
  };

  const opponentJoined = snapshot ? snapshot.players.w.joined && snapshot.players.b.joined : false;
  const isFinished = snapshot ? snapshot.status !== 'waiting' && snapshot.status !== 'active' : false;
  const incomingRequest =
    snapshot &&
    snapshot.pendingRequest &&
    (snapshot.yourRole === 'w' || snapshot.yourRole === 'b') &&
    snapshot.pendingRequest.from !== snapshot.yourRole
      ? snapshot.pendingRequest
      : null;

  const statusLine = useMemo(() => {
    if (!snapshot) return '';
    if (connectionState === 'reconnecting') return 'Reconnecting...';
    if (snapshot.status === 'waiting') return 'Waiting for opponent';
    if (isFinished) return getGameOverCopy(snapshot).title;
    if (mode === 'local') {
      return `${SIDE_LABEL[snapshot.turn]} to move${snapshot.inCheck ? ' · Check' : ''}`;
    }
    if (snapshot.yourRole === 'spectator') {
      return `Spectating · ${SIDE_LABEL[snapshot.turn]}${snapshot.inCheck ? ' · Check' : ''}`;
    }
    const isMyTurn = snapshot.yourRole === snapshot.turn;
    const base = isMyTurn ? 'Your turn' : 'Opponent’s turn';
    return `${base}${snapshot.inCheck ? ' · Check' : ''}`;
  }, [snapshot, connectionState, isFinished, mode]);

  const turnSwatchColor = snapshot?.turn === 'b' ? '#2fa3a8' : '#e8e0d0';
  const opponentColor: PieceColor = snapshot?.yourRole === 'w' ? 'b' : 'w';
  const opponentSlot = snapshot ? snapshot.players[opponentColor] : null;
  const gameOverCopy = snapshot && isFinished ? getGameOverCopy(snapshot) : null;

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#16110e]">
      {/* Dedicated WebGL container (never re-mounted on React HUD updates) */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full z-0" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#16110e]/95 p-6 text-center">
          <div className="gallery-surface-solid rounded-2xl p-6 max-w-xs space-y-2">
            <h2 className="font-display text-lg text-[#e8c97a]">Display Paused</h2>
            <p className="text-xs text-[#c8bfb0]">Graphics context was lost. Restoring the 3D board...</p>
          </div>
        </div>
      )}

      {/* Lobby Entry over live orbiting 3D board */}
      {!mode && (
        <LobbyModal
          initialJoinCode={initialJoinCode}
          defaultName={playerName}
          connecting={connecting}
          error={lobbyError}
          onCreateOnline={handleCreateOnline}
          onJoinOnline={handleJoinOnline}
          onStartLocal={handleStartLocal}
          onClearError={() => setLobbyError(null)}
        />
      )}

      {/* Compact Top Bar (active match only; respects mobile 15% sticky height cap) */}
      {mode && snapshot && (
        <header className="fixed top-0 inset-x-0 z-20 px-3 sm:px-4 safe-top pointer-events-none">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
            <div className="gallery-surface pointer-events-auto rounded-xl px-3 py-2 min-w-0 flex-1 sm:flex-initial">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-[#e8e0d0]/50"
                  style={{ backgroundColor: turnSwatchColor }}
                />
                <span className="text-xs sm:text-sm font-semibold text-[#f4efe6] truncate">
                  {statusLine}
                </span>
              </div>
              <div className="text-[11px] text-[#b5ab9b] truncate mt-0.5 flex items-center gap-1.5">
                {mode === 'online' ? (
                  <>
                    <span className="truncate">
                      vs {opponentSlot?.joined ? opponentSlot.name : 'Invite pending'}
                    </span>
                    {opponentSlot?.joined && !opponentSlot.connected && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#f0b47a] shrink-0">Away</span>
                      </>
                    )}
                    {snapshot.spectatorCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
                          <Eye className="w-3 h-3" />
                          {snapshot.spectatorCount}
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <span>Same-device match</span>
                )}
              </div>
            </div>

            {mode === 'online' && (
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="gallery-surface pointer-events-auto min-h-[48px] px-3 rounded-xl flex items-center gap-2 text-xs font-mono font-semibold text-[#e8c97a] hover:bg-[#c9a24b]/20 transition-colors shrink-0 whitespace-nowrap tabular-nums"
                aria-label="Open room code and QR invite"
              >
                <QrCode className="w-4 h-4 shrink-0" />
                {snapshot.roomCode}
              </button>
            )}
          </div>
        </header>
      )}

      {/* Transient Toast */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 pointer-events-none px-3 max-w-[92vw]">
          <div className="gallery-surface-solid rounded-xl px-4 py-2 text-xs font-medium text-[#f4efe6] text-center">
            {toast}
          </div>
        </div>
      )}

      {/* Incoming Draw / Undo / Rematch Request Banner */}
      {mode === 'online' && snapshot && incomingRequest && !isFinished && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-1.5rem)] max-w-sm">
          <div className="gallery-surface-solid rounded-xl p-3 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#f4efe6]">
              {incomingRequest.type === 'draw' ? 'Opponent offers a draw.' : 'Opponent requests undo.'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  sendWs({
                    type: incomingRequest.type === 'draw' ? 'respond_draw' : 'respond_undo',
                    roomCode: snapshot.roomCode,
                    playerId,
                    accept: false,
                  })
                }
                className="min-h-[38px] px-2.5 rounded-lg border border-white/15 text-xs text-[#c8bfb0] hover:bg-white/10"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={() =>
                  sendWs({
                    type: incomingRequest.type === 'draw' ? 'respond_draw' : 'respond_undo',
                    roomCode: snapshot.roomCode,
                    playerId,
                    accept: true,
                  })
                }
                className="min-h-[38px] px-3 rounded-lg bg-[#2fa3a8] text-[#101c1d] font-semibold text-xs hover:bg-[#3cb7bc]"
              >
                Accept
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Waiting-for-opponent quick invite bar */}
      {mode === 'online' && snapshot && snapshot.status === 'waiting' && !shareOpen && (
        <div className="fixed bottom-[82px] left-1/2 -translate-x-1/2 z-20 px-3 w-full max-w-xs">
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="w-full min-h-[46px] rounded-xl bg-[#c9a24b] text-[#16110e] font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg hover:bg-[#d8b461]"
          >
            <QrCode className="w-4 h-4 shrink-0" />
            Invite Opponent ({snapshot.roomCode})
          </button>
        </div>
      )}

      {/* Game Over Overlay */}
      {mode && snapshot && gameOverCopy && (
        <div className="fixed inset-x-0 bottom-[82px] z-30 flex justify-center px-3 pointer-events-none">
          <div className="gallery-surface-solid pointer-events-auto w-full max-w-sm rounded-2xl p-4 sm:p-5 text-center space-y-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#e8c97a]">{gameOverCopy.title}</h2>
              <p className="text-xs sm:text-sm text-[#d6cec0] mt-1">{gameOverCopy.subtitle}</p>
            </div>

            {incomingRequest?.type === 'rematch' ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    sendWs({ type: 'respond_rematch', roomCode: snapshot.roomCode, playerId, accept: false })
                  }
                  className="min-h-[46px] rounded-xl border border-[#c9a24b]/30 text-xs font-medium text-[#c8bfb0] hover:bg-white/5"
                >
                  Decline
                </button>
                <button
                  type="button"
                  onClick={() =>
                    sendWs({ type: 'respond_rematch', roomCode: snapshot.roomCode, playerId, accept: true })
                  }
                  className="min-h-[46px] rounded-xl bg-[#2fa3a8] text-[#101c1d] text-xs font-semibold hover:bg-[#3cb7bc]"
                >
                  Accept Rematch
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleLeaveToLobby}
                  className="min-h-[46px] rounded-xl border border-[#c9a24b]/30 text-xs font-medium text-[#d6cec0] hover:bg-white/5"
                >
                  Lobby
                </button>
                <button
                  type="button"
                  onClick={handleRematch}
                  disabled={snapshot.pendingRequest?.type === 'rematch' && snapshot.pendingRequest.from === snapshot.yourRole}
                  className="min-h-[46px] rounded-xl bg-[#c9a24b] text-[#16110e] text-xs font-semibold hover:bg-[#d8b461] disabled:opacity-60"
                >
                  {snapshot.pendingRequest?.type === 'rematch' && snapshot.pendingRequest.from === snapshot.yourRole
                    ? 'Waiting...'
                    : 'Rematch'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Side / Bottom Sheets */}
      {activeSheet === 'lore' && (
        <LoreSheet
          piece={inspectedPiece?.piece || null}
          square={inspectedPiece?.square || null}
          onClose={() => setActiveSheet('none')}
        />
      )}

      {activeSheet === 'moves' && snapshot && (
        <MovesSheet
          history={snapshot.history}
          captured={snapshot.captured}
          onClose={() => setActiveSheet('none')}
        />
      )}

      {activeSheet === 'menu' && snapshot && (
        <div className="fixed inset-x-0 bottom-[76px] sm:bottom-auto sm:top-20 sm:right-4 sm:left-auto z-30 px-3 sm:px-0 pointer-events-none">
          <div className="gallery-surface-solid pointer-events-auto w-full sm:w-72 rounded-2xl p-3 space-y-1">
            <div className="flex items-center justify-between px-2 pb-1.5">
              <span className="text-xs font-semibold text-[#e8c97a]">Match Menu</span>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Close menu"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#c8bfb0] hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {mode === 'online' && (
              <button
                type="button"
                onClick={() => {
                  setActiveSheet('none');
                  setShareOpen(true);
                }}
                className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm text-[#f4efe6] hover:bg-white/10"
              >
                <QrCode className="w-4 h-4 text-[#c9a24b]" />
                Invite / QR Code
              </button>
            )}

            <button
              type="button"
              onClick={handleUndoAction}
              disabled={snapshot.history.length === 0 || isFinished}
              className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm text-[#f4efe6] hover:bg-white/10 disabled:opacity-40"
            >
              <RotateCcw className="w-4 h-4 text-[#c9a24b]" />
              {mode === 'online' ? 'Request Undo' : 'Undo Last Move'}
            </button>

            {mode === 'local' && (
              <button
                type="button"
                onClick={() => setAutoFlipLocal((v) => !v)}
                className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between text-sm text-[#f4efe6] hover:bg-white/10"
              >
                <span>Auto-flip camera</span>
                <span className="text-xs text-[#7ecfd3]">{autoFlipLocal ? 'On' : 'Off'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCycleSound}
              className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between text-sm text-[#f4efe6] hover:bg-white/10"
            >
              <span className="flex items-center gap-3">
                {soundOn ? <Volume2 className="w-4 h-4 text-[#c9a24b]" /> : <VolumeX className="w-4 h-4 text-[#9e9485]" />}
                Sound Effects
              </span>
              <span className="text-xs text-[#7ecfd3]">{soundOn ? 'On' : 'Off'}</span>
            </button>

            {mode === 'online' && (snapshot.yourRole === 'w' || snapshot.yourRole === 'b') && snapshot.status === 'active' && (
              <>
                <button
                  type="button"
                  onClick={handleOfferDraw}
                  className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm text-[#f4efe6] hover:bg-white/10"
                >
                  <Handshake className="w-4 h-4 text-[#7ecfd3]" />
                  Offer Draw
                </button>
                <button
                  type="button"
                  onClick={handleResign}
                  className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm text-[#f08b7d] hover:bg-[#4a1c17]/60"
                >
                  <Flag className="w-4 h-4" />
                  Resign Match
                </button>
              </>
            )}

            <div className="pt-1 mt-1 border-t border-[#c9a24b]/18">
              <button
                type="button"
                onClick={handleLeaveToLobby}
                className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm text-[#c8bfb0] hover:bg-white/10"
              >
                <LogOut className="w-4 h-4" />
                Leave to Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      {mode && snapshot && (
        <nav
          aria-label="Game controls"
          className="fixed bottom-0 inset-x-0 z-20 px-3 safe-bottom flex flex-col items-center pointer-events-none"
        >
          <button
            type="button"
            onClick={() => {
              setDockCollapsed((v) => !v);
              setActiveSheet('none');
            }}
            className="gallery-surface pointer-events-auto mb-1 px-3 min-h-[26px] rounded-t-lg rounded-b-sm text-[11px] text-[#c8bfb0] hover:text-[#f4efe6] flex items-center gap-1"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                Show controls
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                Hide controls
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="gallery-surface pointer-events-auto rounded-2xl p-1.5 flex items-center gap-1 max-w-full overflow-x-auto scroll-thin">
              <button
                type="button"
                onClick={() => handleSetCam(mySide)}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  camPreset === mySide
                    ? 'bg-[#c9a24b]/25 text-[#f4efe6] border border-[#c9a24b]/55'
                    : 'text-[#c8bfb0] hover:bg-white/10 border border-transparent'
                }`}
              >
                My Side
              </button>
              <button
                type="button"
                onClick={() => handleSetCam('top')}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  camPreset === 'top'
                    ? 'bg-[#c9a24b]/25 text-[#f4efe6] border border-[#c9a24b]/55'
                    : 'text-[#c8bfb0] hover:bg-white/10 border border-transparent'
                }`}
              >
                Top
              </button>
              <button
                type="button"
                onClick={() => handleSetCam('orbit')}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  camPreset === 'orbit'
                    ? 'bg-[#c9a24b]/25 text-[#f4efe6] border border-[#c9a24b]/55'
                    : 'text-[#c8bfb0] hover:bg-white/10 border border-transparent'
                }`}
              >
                Orbit
              </button>

              <div className="w-px h-6 bg-[#c9a24b]/20 mx-0.5 shrink-0" />

              <button
                type="button"
                onClick={() => setActiveSheet((s) => (s === 'lore' ? 'none' : 'lore'))}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  activeSheet === 'lore'
                    ? 'bg-[#2fa3a8]/28 text-[#f4efe6] border border-[#2fa3a8]/60'
                    : 'text-[#c8bfb0] hover:bg-white/10 border border-transparent'
                }`}
                aria-label="Toggle piece lore"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Lore</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSheet((s) => (s === 'moves' ? 'none' : 'moves'))}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  activeSheet === 'moves'
                    ? 'bg-[#2fa3a8]/28 text-[#f4efe6] border border-[#2fa3a8]/60'
                    : 'text-[#c8bfb0] hover:bg-white/10 border border-transparent'
                }`}
                aria-label="Toggle move history"
              >
                <List className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Moves</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSheet((s) => (s === 'menu' ? 'none' : 'menu'))}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  activeSheet === 'menu'
                    ? 'bg-[#2fa3a8]/28 text-[#f4efe6] border border-[#2fa3a8]/60'
                    : 'text-[#c8bfb0] hover:bg-white/10 border border-transparent'
                }`}
                aria-label="Open match menu"
              >
                <MoreHorizontal className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Menu</span>
              </button>
            </div>
          )}
        </nav>
      )}

      {/* Share / QR Invite Modal */}
      {shareOpen && mode === 'online' && snapshot && (
        <ShareModal
          roomCode={snapshot.roomCode}
          yourRole={snapshot.yourRole}
          opponentJoined={opponentJoined}
          onClose={() => setShareOpen(false)}
        />
      )}

      {/* Pawn Promotion Picker */}
      {pendingPromo && (
        <PromotionModal
          onSelect={(promo) => attemptMove(pendingPromo.from, pendingPromo.to, promo)}
          onCancel={() => {
            setPendingPromo(null);
            setSelectedSquare(null);
          }}
        />
      )}
    </div>
  );
}
