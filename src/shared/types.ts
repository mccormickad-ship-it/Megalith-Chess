export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';
export type SeatRole = 'w' | 'b' | 'spectator';
export type GameMode = 'online' | 'local';
export type ColorPreference = 'w' | 'b' | 'random';

export interface PieceIdentity {
  id: string;
  color: PieceColor;
  initialType: PieceType;
  type: PieceType;
  variant: string;
  rank: string;
  monument: string;
  location: string;
  coords: string;
  era: string;
  desc: string;
  hScale?: number;
  capTilt?: number;
  wideFactor?: number;
  promoted?: boolean;
}

export interface MoveRecord {
  from: string;
  to: string;
  san: string;
  color: PieceColor;
  piece: PieceType;
  captured?: PieceType;
  promotion?: PromotionPiece;
  pieceId: string;
  capturedId?: string;
}

export type GameStatus =
  | 'waiting'
  | 'active'
  | 'checkmate'
  | 'stalemate'
  | 'draw_agreement'
  | 'draw_threefold'
  | 'draw_insufficient'
  | 'draw_fifty'
  | 'resigned';

export interface PlayerSlot {
  name: string;
  connected: boolean;
  joined: boolean;
}

export interface PendingRequest {
  type: 'draw' | 'undo' | 'rematch';
  from: PieceColor;
}

export interface RoomSnapshot {
  roomCode: string;
  fen: string;
  turn: PieceColor;
  status: GameStatus;
  winner: PieceColor | null;
  inCheck: boolean;
  history: MoveRecord[];
  lastMove: { from: string; to: string } | null;
  piecesBySquare: Record<string, PieceIdentity>;
  captured: { w: PieceIdentity[]; b: PieceIdentity[] };
  players: { w: PlayerSlot; b: PlayerSlot };
  spectatorCount: number;
  pendingRequest: PendingRequest | null;
  yourRole: SeatRole;
  updatedAt: number;
}

export type ClientMessage =
  | {
      type: 'create_room';
      playerId: string;
      name: string;
      colorPreference: ColorPreference;
    }
  | {
      type: 'join_room';
      roomCode: string;
      playerId: string;
      name: string;
    }
  | {
      type: 'move';
      roomCode: string;
      playerId: string;
      from: string;
      to: string;
      promotion?: PromotionPiece;
    }
  | {
      type: 'resign';
      roomCode: string;
      playerId: string;
    }
  | {
      type: 'offer_draw';
      roomCode: string;
      playerId: string;
    }
  | {
      type: 'respond_draw';
      roomCode: string;
      playerId: string;
      accept: boolean;
    }
  | {
      type: 'request_undo';
      roomCode: string;
      playerId: string;
    }
  | {
      type: 'respond_undo';
      roomCode: string;
      playerId: string;
      accept: boolean;
    }
  | {
      type: 'request_rematch';
      roomCode: string;
      playerId: string;
    }
  | {
      type: 'respond_rematch';
      roomCode: string;
      playerId: string;
      accept: boolean;
    }
  | {
      type: 'ping';
    };

export type ServerMessage =
  | {
      type: 'room_state';
      snapshot: RoomSnapshot;
      event?: 'created' | 'joined' | 'move' | 'capture' | 'check' | 'reset' | 'undo' | 'gameover' | 'presence' | 'request';
    }
  | {
      type: 'error';
      code: string;
      message: string;
    }
  | {
      type: 'pong';
    };
