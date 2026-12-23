import {
  chooseLudoAIPawn,
  createLudoState,
  LUDO_COLORS,
  moveLudoPawn,
  rollLudoDice,
} from './ludoEngine.ts';
import { createSnakesState, rollSnakesDice } from './snakesEngine.ts';
import {
  applyBackgammonMove,
  chooseBackgammonAIMove,
  createBackgammonState,
  rollBackgammonDice,
} from './backgammonEngine.ts';
import { applyChessMove, chooseChessAIMove, createChessState } from './chessEngine.ts';
import { applyOthelloMove, chooseOthelloAIMove, createOthelloState } from './othelloEngine.ts';
import { chooseConnect4AICol, createConnect4State, dropConnect4Token } from './connect4Engine.ts';
import { applyCheckersMove, chooseCheckersAIMove, createCheckersState } from './checkersEngine.ts';
import { applyMorrisAction, chooseMorrisAIAction, createMorrisState } from './morrisEngine.ts';
import { chooseMancalaAIPit, createMancalaState, sowMancalaPit } from './mancalaEngine.ts';
import {
  createMastermindState,
  setMastermindSecret,
  submitMastermindGuess,
} from './mastermindEngine.ts';
import { applyDotsMove, chooseDotsAIMove, createDotsState } from './dotsEngine.ts';
import { applyGomokuMove, chooseGomokuAIMove, createGomokuState } from './gomokuEngine.ts';
import {
  applyQuoridorMove,
  applyQuoridorWall,
  chooseQuoridorAIMove,
  createQuoridorState,
} from './quoridorEngine.ts';
import type { ClientMessage, GameType, PlayerColor, PlayerSeat, UnifiedGameState } from './types.ts';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(existing?: Set<string> | Map<string, unknown>): string {
  let code = '';
  do {
    code = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
  } while (existing && existing.has(code));
  return code;
}

export function isTwoPlayerOnlyGame(gameType: GameType): boolean {
  return (
    gameType === 'backgammon' ||
    gameType === 'chess' ||
    gameType === 'othello' ||
    gameType === 'connect4' ||
    gameType === 'checkers' ||
    gameType === 'morris' ||
    gameType === 'mancala' ||
    gameType === 'mastermind' ||
    gameType === 'dots' ||
    gameType === 'gomoku' ||
    gameType === 'quoridor'
  );
}

export function getColorsForGame(gameType: GameType, maxPlayers: number): PlayerColor[] {
  if (
    gameType === 'backgammon' ||
    gameType === 'chess' ||
    gameType === 'othello' ||
    gameType === 'checkers' ||
    gameType === 'morris' ||
    gameType === 'mancala' ||
    gameType === 'mastermind' ||
    gameType === 'dots' ||
    gameType === 'gomoku' ||
    gameType === 'quoridor'
  ) {
    return ['ivory', 'ebony'];
  }
  if (gameType === 'connect4') return ['red', 'yellow'];
  if (gameType === 'ludo' && maxPlayers === 2) return ['red', 'yellow'];
  return [...LUDO_COLORS];
}

export function sanitizeStateForSeat(state: UnifiedGameState, seatIndex: number): UnifiedGameState {
  if (state.gameType === 'mastermind' && state.phase !== 'finished' && seatIndex === 0) {
    return { ...state, secret: [-1, -1, -1, -1] };
  }
  return state;
}

export function createInitialRoomGameState(gameType: GameType, seats: PlayerSeat[]): UnifiedGameState {
  if (gameType === 'ludo') return createLudoState(seats);
  if (gameType === 'snakes') return createSnakesState(seats);
  if (gameType === 'backgammon') return createBackgammonState(seats);
  if (gameType === 'chess') return createChessState(seats);
  if (gameType === 'othello') return createOthelloState(seats);
  if (gameType === 'connect4') return createConnect4State(seats);
  if (gameType === 'checkers') return createCheckersState(seats);
  if (gameType === 'morris') return createMorrisState(seats);
  if (gameType === 'mancala') return createMancalaState(seats);
  if (gameType === 'dots') return createDotsState(seats);
  if (gameType === 'gomoku') return createGomokuState(seats);
  if (gameType === 'quoridor') return createQuoridorState(seats);
  return createMastermindState(seats);
}

export function stepRoomAI(state: UnifiedGameState): UnifiedGameState {
  if (state.phase === 'finished') return state;
  const activeSeat = state.players[state.turnIndex];
  if (!activeSeat || !activeSeat.isAI) return state;

  if (state.gameType === 'ludo') {
    if (state.phase === 'roll') return rollLudoDice(state);
    if (state.phase === 'move') {
      const pawnId = chooseLudoAIPawn(state);
      if (pawnId !== null) return moveLudoPawn(state, pawnId).state;
    }
  } else if (state.gameType === 'snakes') {
    if (state.phase === 'roll') return rollSnakesDice(state);
  } else if (state.gameType === 'backgammon') {
    if (state.phase === 'roll') return rollBackgammonDice(state);
    if (state.phase === 'move') {
      const move = chooseBackgammonAIMove(state);
      if (move) return applyBackgammonMove(state, move.from, move.to).state;
    }
  } else if (state.gameType === 'chess') {
    const move = chooseChessAIMove(state);
    if (move) return applyChessMove(state, move.fromRow, move.fromCol, move.toRow, move.toCol).state;
  } else if (state.gameType === 'othello') {
    const cell = chooseOthelloAIMove(state);
    if (cell) return applyOthelloMove(state, cell[0], cell[1]).state;
  } else if (state.gameType === 'connect4') {
    const col = chooseConnect4AICol(state);
    if (col !== null) return dropConnect4Token(state, col);
  } else if (state.gameType === 'checkers') {
    const move = chooseCheckersAIMove(state);
    if (move) return applyCheckersMove(state, move.fromRow, move.fromCol, move.toRow, move.toCol).state;
  } else if (state.gameType === 'morris') {
    const act = chooseMorrisAIAction(state);
    if (act) return applyMorrisAction(state, act.to, act.from);
  } else if (state.gameType === 'mancala') {
    const pit = chooseMancalaAIPit(state);
    if (pit !== null) return sowMancalaPit(state, pit);
  } else if (state.gameType === 'dots') {
    const edgeIdx = chooseDotsAIMove(state);
    if (edgeIdx !== null) return applyDotsMove(state, edgeIdx).state;
  } else if (state.gameType === 'gomoku') {
    const cell = chooseGomokuAIMove(state);
    if (cell) return applyGomokuMove(state, cell[0], cell[1]);
  } else if (state.gameType === 'quoridor') {
    const act = chooseQuoridorAIMove(state);
    if (act) {
      return act.kind === 'move'
        ? applyQuoridorMove(state, act.row, act.col)
        : applyQuoridorWall(state, act.row, act.col, act.orientation);
    }
  }
  return state;
}

export function applyClientActionToState(state: UnifiedGameState, msg: ClientMessage): UnifiedGameState {
  if (msg.type === 'roll_dice') {
    if (state.gameType === 'ludo' && state.phase === 'roll') return rollLudoDice(state);
    if (state.gameType === 'snakes' && state.phase === 'roll') return rollSnakesDice(state);
    if (state.gameType === 'backgammon' && state.phase === 'roll') return rollBackgammonDice(state);
  } else if (msg.type === 'ludo_move' && state.gameType === 'ludo') {
    return moveLudoPawn(state, msg.pawnId).state;
  } else if (msg.type === 'backgammon_move' && state.gameType === 'backgammon') {
    return applyBackgammonMove(state, msg.from, msg.to).state;
  } else if (msg.type === 'chess_move' && state.gameType === 'chess') {
    return applyChessMove(state, msg.fromRow, msg.fromCol, msg.toRow, msg.toCol).state;
  } else if (msg.type === 'othello_move' && state.gameType === 'othello') {
    return applyOthelloMove(state, msg.row, msg.col).state;
  } else if (msg.type === 'connect4_drop' && state.gameType === 'connect4') {
    return dropConnect4Token(state, msg.col);
  } else if (msg.type === 'checkers_move' && state.gameType === 'checkers') {
    return applyCheckersMove(state, msg.fromRow, msg.fromCol, msg.toRow, msg.toCol).state;
  } else if (msg.type === 'morris_action' && state.gameType === 'morris') {
    return applyMorrisAction(state, msg.to, msg.from);
  } else if (msg.type === 'mancala_sow' && state.gameType === 'mancala') {
    return sowMancalaPit(state, msg.pitIndex);
  } else if (msg.type === 'mastermind_secret' && state.gameType === 'mastermind') {
    return setMastermindSecret(state, msg.secret);
  } else if (msg.type === 'mastermind_guess' && state.gameType === 'mastermind') {
    return submitMastermindGuess(state, msg.guess);
  } else if (msg.type === 'dots_line' && state.gameType === 'dots') {
    return applyDotsMove(state, msg.edgeIndex).state;
  } else if (msg.type === 'gomoku_place' && state.gameType === 'gomoku') {
    return applyGomokuMove(state, msg.row, msg.col);
  } else if (msg.type === 'quoridor_move' && state.gameType === 'quoridor') {
    return applyQuoridorMove(state, msg.row, msg.col);
  } else if (msg.type === 'quoridor_wall' && state.gameType === 'quoridor') {
    return applyQuoridorWall(state, msg.row, msg.col, msg.orientation);
  }
  return state;
}
