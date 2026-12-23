import type { PlayerSeat, QuoridorOrientation, QuoridorState, QuoridorWall } from './types.ts';

export const QUORIDOR_SIZE = 9;
export const QUORIDOR_WALL_COUNT = 10;

export function createQuoridorState(players: PlayerSeat[]): QuoridorState {
  const p0 = players[0]?.name ?? 'بازیکن ۱';
  const base: QuoridorState = {
    gameType: 'quoridor',
    players: players.slice(0, 2),
    positions: [
      [8, 4],
      [0, 4],
    ],
    walls: [],
    wallsLeft: [QUORIDOR_WALL_COUNT, QUORIDOR_WALL_COUNT],
    turnIndex: 0,
    phase: 'move',
    legalPawnMoves: [],
    winnerIndex: null,
    lastEvent: `نوبت ${p0} است. مهره را جلو ببرید یا با دیوار مسیر حریف را ببندید.`,
    turnCount: 1,
  };
  base.legalPawnMoves = getLegalQuoridorMoves(base.positions, base.walls, 0);
  return base;
}

/**
 * Checks whether a single orthogonal step between two adjacent squares is blocked by any wall.
 */
export function isEdgeBlocked(
  walls: QuoridorWall[],
  r1: number,
  c1: number,
  r2: number,
  c2: number
): boolean {
  if (r2 < 0 || r2 >= QUORIDOR_SIZE || c2 < 0 || c2 >= QUORIDOR_SIZE) return true;
  const dr = r2 - r1;
  const dc = c2 - c1;
  if (Math.abs(dr) + Math.abs(dc) !== 1) return true;

  if (dr === -1) {
    // Moving up: blocked by horizontal wall at row r1 - 1, col c1 or c1 - 1
    const wr = r1 - 1;
    return walls.some((w) => w.orientation === 'h' && w.row === wr && (w.col === c1 || w.col === c1 - 1));
  }
  if (dr === 1) {
    // Moving down: blocked by horizontal wall at row r1, col c1 or c1 - 1
    const wr = r1;
    return walls.some((w) => w.orientation === 'h' && w.row === wr && (w.col === c1 || w.col === c1 - 1));
  }
  if (dc === -1) {
    // Moving left: blocked by vertical wall at col c1 - 1, row r1 or r1 - 1
    const wc = c1 - 1;
    return walls.some((w) => w.orientation === 'v' && w.col === wc && (w.row === r1 || w.row === r1 - 1));
  }
  // Moving right: blocked by vertical wall at col c1, row r1 or r1 - 1
  const wc = c1;
  return walls.some((w) => w.orientation === 'v' && w.col === wc && (w.row === r1 || w.row === r1 - 1));
}

const ORTHO_DIRS: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export function getLegalQuoridorMoves(
  positions: [[number, number], [number, number]],
  walls: QuoridorWall[],
  turn: 0 | 1
): [number, number][] {
  const [r, c] = positions[turn];
  const [or, oc] = positions[1 - turn];
  const seen = new Set<string>();
  const moves: [number, number][] = [];

  const pushUnique = (nr: number, nc: number) => {
    if (nr < 0 || nr >= QUORIDOR_SIZE || nc < 0 || nc >= QUORIDOR_SIZE) return;
    if (nr === or && nc === oc) return;
    const key = `${nr},${nc}`;
    if (!seen.has(key)) {
      seen.add(key);
      moves.push([nr, nc]);
    }
  };

  for (const [dr, dc] of ORTHO_DIRS) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= QUORIDOR_SIZE || nc < 0 || nc >= QUORIDOR_SIZE) continue;
    if (isEdgeBlocked(walls, r, c, nr, nc)) continue;

    if (nr === or && nc === oc) {
      // Opponent occupies adjacent square: try straight jump first
      const jr = nr + dr;
      const jc = nc + dc;
      if (
        jr >= 0 &&
        jr < QUORIDOR_SIZE &&
        jc >= 0 &&
        jc < QUORIDOR_SIZE &&
        !isEdgeBlocked(walls, nr, nc, jr, jc)
      ) {
        pushUnique(jr, jc);
      } else {
        // Straight jump blocked by wall or edge: allow unobstructed diagonal sidesteps
        const sides: [number, number][] = dr !== 0 ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
        for (const [sdr, sdc] of sides) {
          const sr = nr + sdr;
          const sc = nc + sdc;
          if (
            sr >= 0 &&
            sr < QUORIDOR_SIZE &&
            sc >= 0 &&
            sc < QUORIDOR_SIZE &&
            !isEdgeBlocked(walls, nr, nc, sr, sc)
          ) {
            pushUnique(sr, sc);
          }
        }
      }
    } else {
      pushUnique(nr, nc);
    }
  }

  return moves;
}

/**
 * BFS shortest path distance (in steps) from pawn position to its goal row.
 * Returns null if completely blocked.
 */
export function getShortestPathDistance(
  start: [number, number],
  goalRow: number,
  walls: QuoridorWall[]
): number | null {
  const [sr, sc] = start;
  if (sr === goalRow) return 0;
  const visited = new Uint8Array(QUORIDOR_SIZE * QUORIDOR_SIZE);
  const qRow = new Int8Array(QUORIDOR_SIZE * QUORIDOR_SIZE);
  const qCol = new Int8Array(QUORIDOR_SIZE * QUORIDOR_SIZE);
  const qDist = new Int16Array(QUORIDOR_SIZE * QUORIDOR_SIZE);

  let head = 0;
  let tail = 0;
  visited[sr * QUORIDOR_SIZE + sc] = 1;
  qRow[tail] = sr;
  qCol[tail] = sc;
  qDist[tail] = 0;
  tail++;

  while (head < tail) {
    const r = qRow[head];
    const c = qCol[head];
    const d = qDist[head];
    head++;

    for (const [dr, dc] of ORTHO_DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= QUORIDOR_SIZE || nc < 0 || nc >= QUORIDOR_SIZE) continue;
      const idx = nr * QUORIDOR_SIZE + nc;
      if (visited[idx]) continue;
      if (isEdgeBlocked(walls, r, c, nr, nc)) continue;
      if (nr === goalRow) return d + 1;
      visited[idx] = 1;
      qRow[tail] = nr;
      qCol[tail] = nc;
      qDist[tail] = d + 1;
      tail++;
    }
  }

  return null;
}

export function canPlaceQuoridorWall(
  state: QuoridorState,
  row: number,
  col: number,
  orientation: QuoridorOrientation
): boolean {
  if (state.phase !== 'move') return false;
  if (state.wallsLeft[state.turnIndex] <= 0) return false;
  if (row < 0 || row >= QUORIDOR_SIZE - 1 || col < 0 || col >= QUORIDOR_SIZE - 1) return false;

  for (const w of state.walls) {
    // Crossing at exact same intersection
    if (w.row === row && w.col === col) return false;
    // Overlapping along same groove
    if (w.orientation === orientation) {
      if (orientation === 'h' && w.row === row && Math.abs(w.col - col) === 1) return false;
      if (orientation === 'v' && w.col === col && Math.abs(w.row - row) === 1) return false;
    }
  }

  const nextWalls: QuoridorWall[] = [
    ...state.walls,
    { row, col, orientation, owner: state.turnIndex },
  ];
  const d0 = getShortestPathDistance(state.positions[0], 0, nextWalls);
  const d1 = getShortestPathDistance(state.positions[1], QUORIDOR_SIZE - 1, nextWalls);
  return d0 !== null && d1 !== null;
}

export function applyQuoridorMove(state: QuoridorState, row: number, col: number): QuoridorState {
  if (state.phase !== 'move') return state;
  const isLegal = state.legalPawnMoves.some(([lr, lc]) => lr === row && lc === col);
  if (!isLegal) return state;

  const turn = state.turnIndex;
  const nextPositions: [[number, number], [number, number]] = [
    [...state.positions[0]] as [number, number],
    [...state.positions[1]] as [number, number],
  ];
  nextPositions[turn] = [row, col];

  const goalRow = turn === 0 ? 0 : QUORIDOR_SIZE - 1;
  if (row === goalRow) {
    const winnerName = state.players[turn]?.name ?? 'بازیکن';
    return {
      ...state,
      positions: nextPositions,
      phase: 'finished',
      winnerIndex: turn,
      legalPawnMoves: [],
      lastEvent: `${winnerName} به ضلع مقابل رسید و برنده شد!`,
      turnCount: state.turnCount + 1,
    };
  }

  const nextTurn: 0 | 1 = (1 - turn) as 0 | 1;
  const nextName = state.players[nextTurn]?.name ?? 'حریف';

  return {
    ...state,
    positions: nextPositions,
    turnIndex: nextTurn,
    legalPawnMoves: getLegalQuoridorMoves(nextPositions, state.walls, nextTurn),
    lastEvent: `نوبت ${nextName} است.`,
    turnCount: state.turnCount + 1,
  };
}

export function applyQuoridorWall(
  state: QuoridorState,
  row: number,
  col: number,
  orientation: QuoridorOrientation
): QuoridorState {
  if (!canPlaceQuoridorWall(state, row, col, orientation)) return state;

  const turn = state.turnIndex;
  const nextWalls: QuoridorWall[] = [...state.walls, { row, col, orientation, owner: turn }];
  const nextWallsLeft: [number, number] = [...state.wallsLeft] as [number, number];
  nextWallsLeft[turn] = Math.max(0, nextWallsLeft[turn] - 1);

  const nextTurn: 0 | 1 = (1 - turn) as 0 | 1;
  const actorName = state.players[turn]?.name ?? 'بازیکن';
  const nextName = state.players[nextTurn]?.name ?? 'حریف';

  return {
    ...state,
    walls: nextWalls,
    wallsLeft: nextWallsLeft,
    turnIndex: nextTurn,
    legalPawnMoves: getLegalQuoridorMoves(state.positions, nextWalls, nextTurn),
    lastEvent: `${actorName} یک دیوار ${orientation === 'h' ? 'افقی' : 'عمودی'} گذاشت. نوبت ${nextName}.`,
    turnCount: state.turnCount + 1,
  };
}

export type QuoridorAIAction =
  | { kind: 'move'; row: number; col: number }
  | { kind: 'wall'; row: number; col: number; orientation: QuoridorOrientation };

export function chooseQuoridorAIMove(state: QuoridorState): QuoridorAIAction | null {
  if (state.phase !== 'move') return null;
  const ai = state.turnIndex;
  const opp: 0 | 1 = (1 - ai) as 0 | 1;
  const aiGoal = ai === 0 ? 0 : QUORIDOR_SIZE - 1;
  const oppGoal = opp === 0 ? 0 : QUORIDOR_SIZE - 1;

  const curAiDist = getShortestPathDistance(state.positions[ai], aiGoal, state.walls) ?? 99;
  const curOppDist = getShortestPathDistance(state.positions[opp], oppGoal, state.walls) ?? 99;

  // Find best pawn move minimizing distance to goal
  let bestMove: [number, number] | null = null;
  let bestMoveDist = Infinity;
  let bestMoveCenter = Infinity;

  for (const [mr, mc] of state.legalPawnMoves) {
    const d = getShortestPathDistance([mr, mc], aiGoal, state.walls);
    if (d === null) continue;
    const centerPenalty = Math.abs(mc - 4) * 0.05;
    if (d < bestMoveDist || (d === bestMoveDist && centerPenalty < bestMoveCenter)) {
      bestMoveDist = d;
      bestMoveCenter = centerPenalty;
      bestMove = [mr, mc];
    }
  }

  // Immediate win beats any wall
  if (bestMove && bestMove[0] === aiGoal) {
    return { kind: 'move', row: bestMove[0], col: bestMove[1] };
  }

  // Consider placing a smart blocking wall when opponent is ahead or close to winning
  if (state.wallsLeft[ai] > 0 && (curOppDist <= curAiDist || curOppDist <= 3)) {
    const [or, oc] = state.positions[opp];
    let bestWall: { row: number; col: number; orientation: QuoridorOrientation; gain: number } | null = null;

    const rMin = Math.max(0, or - 2);
    const rMax = Math.min(QUORIDOR_SIZE - 2, or + 2);
    const cMin = Math.max(0, oc - 2);
    const cMax = Math.min(QUORIDOR_SIZE - 2, oc + 2);

    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        for (const orientation of ['h', 'v'] as const) {
          if (!canPlaceQuoridorWall(state, r, c, orientation)) continue;
          const trialWalls: QuoridorWall[] = [...state.walls, { row: r, col: c, orientation, owner: ai }];
          const newOppDist = getShortestPathDistance(state.positions[opp], oppGoal, trialWalls);
          const newAiDist = getShortestPathDistance(state.positions[ai], aiGoal, trialWalls);
          if (newOppDist === null || newAiDist === null) continue;

          const gain = (newOppDist - curOppDist) - (newAiDist - curAiDist);
          if (gain > (bestWall?.gain ?? 0)) {
            bestWall = { row: r, col: c, orientation, gain };
          }
        }
      }
    }

    const threshold = curOppDist <= 2 ? 1 : 2;
    if (bestWall && bestWall.gain >= threshold) {
      return {
        kind: 'wall',
        row: bestWall.row,
        col: bestWall.col,
        orientation: bestWall.orientation,
      };
    }
  }

  if (bestMove) {
    return { kind: 'move', row: bestMove[0], col: bestMove[1] };
  }
  return null;
}
