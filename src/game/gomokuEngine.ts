import type { GomokuState, PlayerSeat } from './types.ts';

export const GOMOKU_SIZE = 11;

export function createGomokuState(players: PlayerSeat[]): GomokuState {
  const p0 = players[0]?.name ?? 'بازیکن ۱';
  return {
    gameType: 'gomoku',
    players: players.slice(0, 2),
    board: Array.from({ length: GOMOKU_SIZE }, () =>
      Array.from({ length: GOMOKU_SIZE }, () => null)
    ),
    turnIndex: 0,
    phase: 'move',
    winnerIndex: null,
    isDraw: false,
    winningCells: [],
    lastMove: null,
    lastEvent: `نوبت ${p0} است. برای چیدن ۵ مهره در یک ردیف، یک تقاطع را انتخاب کنید.`,
    turnCount: 1,
  };
}

function findFiveInARow(
  board: (0 | 1 | null)[][],
  r: number,
  c: number,
  owner: 0 | 1
): [number, number][] | null {
  const dirs: [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (const [dr, dc] of dirs) {
    const line: [number, number][] = [[r, c]];
    for (let step = 1; step < 5; step++) {
      const nr = r + dr * step;
      const nc = c + dc * step;
      if (nr < 0 || nr >= GOMOKU_SIZE || nc < 0 || nc >= GOMOKU_SIZE || board[nr][nc] !== owner) {
        break;
      }
      line.push([nr, nc]);
    }
    for (let step = 1; step < 5; step++) {
      const nr = r - dr * step;
      const nc = c - dc * step;
      if (nr < 0 || nr >= GOMOKU_SIZE || nc < 0 || nc >= GOMOKU_SIZE || board[nr][nc] !== owner) {
        break;
      }
      line.unshift([nr, nc]);
    }
    if (line.length >= 5) {
      return line.slice(0, 5);
    }
  }
  return null;
}

export function applyGomokuMove(
  state: GomokuState,
  row: number,
  col: number
): GomokuState {
  if (
    state.phase !== 'move' ||
    row < 0 ||
    row >= GOMOKU_SIZE ||
    col < 0 ||
    col >= GOMOKU_SIZE ||
    state.board[row][col] !== null
  ) {
    return state;
  }

  const turn = state.turnIndex;
  const nextBoard = state.board.map((r) => [...r]);
  nextBoard[row][col] = turn;

  const winningCells = findFiveInARow(nextBoard, row, col, turn);
  if (winningCells) {
    const winnerName = state.players[turn]?.name ?? 'بازیکن';
    return {
      ...state,
      board: nextBoard,
      phase: 'finished',
      winnerIndex: turn,
      winningCells,
      lastMove: [row, col],
      lastEvent: `${winnerName} ۵ مهره متوالی چید و برنده شد!`,
      turnCount: state.turnCount + 1,
    };
  }

  const isFull = nextBoard.every((r) => r.every((cell) => cell !== null));
  if (isFull) {
    return {
      ...state,
      board: nextBoard,
      phase: 'finished',
      winnerIndex: null,
      isDraw: true,
      lastMove: [row, col],
      lastEvent: 'صفحه کامل پر شد و بازی مساوی به پایان رسید!',
      turnCount: state.turnCount + 1,
    };
  }

  const nextTurn: 0 | 1 = (1 - turn) as 0 | 1;
  const nextName = state.players[nextTurn]?.name ?? 'حریف';

  return {
    ...state,
    board: nextBoard,
    turnIndex: nextTurn,
    lastMove: [row, col],
    lastEvent: `نوبت ${nextName} است.`,
    turnCount: state.turnCount + 1,
  };
}

function scorePointForOwner(
  board: (0 | 1 | null)[][],
  r: number,
  c: number,
  owner: 0 | 1
): number {
  const dirs: [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  let total = 0;

  for (const [dr, dc] of dirs) {
    let count = 1;
    let openEnds = 0;

    let step = 1;
    while (step < 5) {
      const nr = r + dr * step;
      const nc = c + dc * step;
      if (nr < 0 || nr >= GOMOKU_SIZE || nc < 0 || nc >= GOMOKU_SIZE) break;
      if (board[nr][nc] === owner) {
        count++;
        step++;
      } else {
        if (board[nr][nc] === null) openEnds++;
        break;
      }
    }

    step = 1;
    while (step < 5) {
      const nr = r - dr * step;
      const nc = c - dc * step;
      if (nr < 0 || nr >= GOMOKU_SIZE || nc < 0 || nc >= GOMOKU_SIZE) break;
      if (board[nr][nc] === owner) {
        count++;
        step++;
      } else {
        if (board[nr][nc] === null) openEnds++;
        break;
      }
    }

    if (count >= 5) total += 100000;
    else if (count === 4 && openEnds === 2) total += 12000;
    else if (count === 4 && openEnds === 1) total += 3500;
    else if (count === 3 && openEnds === 2) total += 1600;
    else if (count === 3 && openEnds === 1) total += 250;
    else if (count === 2 && openEnds === 2) total += 140;
    else if (count === 2 && openEnds === 1) total += 30;
  }

  return total;
}

export function chooseGomokuAIMove(state: GomokuState): [number, number] | null {
  if (state.phase !== 'move') return null;
  const ai = state.turnIndex;
  const opp: 0 | 1 = (1 - ai) as 0 | 1;
  const center = Math.floor(GOMOKU_SIZE / 2);

  let bestMove: [number, number] | null = null;
  let bestScore = -1;

  for (let r = 0; r < GOMOKU_SIZE; r++) {
    for (let c = 0; c < GOMOKU_SIZE; c++) {
      if (state.board[r][c] !== null) continue;
      const offense = scorePointForOwner(state.board, r, c, ai);
      const defense = scorePointForOwner(state.board, r, c, opp);
      const centerBonus = 14 - (Math.abs(r - center) + Math.abs(c - center));
      const score = offense * 1.08 + defense + centerBonus;
      if (score > bestScore) {
        bestScore = score;
        bestMove = [r, c];
      }
    }
  }

  return bestMove;
}
