import type { DotsState, PlayerSeat } from './types.ts';

// 4x4 boxes = 16 boxes, bounded by 5x5 dots (25 dots)
// Edges 0..19: Horizontal edges (row 0..4, col 0..3) -> index = r * 4 + c
// Edges 20..39: Vertical edges (row 0..3, col 0..4) -> index = 20 + r * 5 + c
export const DOTS_GRID_SIZE = 4; // 4x4 boxes
export const DOTS_TOTAL_EDGES = 40;
export const DOTS_TOTAL_BOXES = 16;

export function getBoxEdges(boxRow: number, boxCol: number): [number, number, number, number] {
  const top = boxRow * 4 + boxCol;
  const bottom = (boxRow + 1) * 4 + boxCol;
  const left = 20 + boxRow * 5 + boxCol;
  const right = 20 + boxRow * 5 + (boxCol + 1);
  return [top, bottom, left, right];
}

export function createDotsState(players: PlayerSeat[]): DotsState {
  const p0 = players[0]?.name ?? 'بازیکن ۱';
  return {
    gameType: 'dots',
    players: players.slice(0, 2),
    edges: Array.from({ length: DOTS_TOTAL_EDGES }, () => null),
    boxes: Array.from({ length: DOTS_TOTAL_BOXES }, () => null),
    scores: [0, 0],
    turnIndex: 0,
    phase: 'move',
    winnerIndex: null,
    isDraw: false,
    lastEdge: null,
    lastEvent: `نوبت ${p0} است. یک خط بین دو نقطه رسم کنید.`,
    turnCount: 1,
  };
}

export function applyDotsMove(
  state: DotsState,
  edgeIndex: number
): { state: DotsState; claimedCount: number } {
  if (
    state.phase !== 'move' ||
    edgeIndex < 0 ||
    edgeIndex >= DOTS_TOTAL_EDGES ||
    state.edges[edgeIndex] !== null
  ) {
    return { state, claimedCount: 0 };
  }

  const turn = state.turnIndex;
  const nextEdges = [...state.edges];
  nextEdges[edgeIndex] = turn;

  const nextBoxes = [...state.boxes];
  let claimedCount = 0;

  for (let r = 0; r < DOTS_GRID_SIZE; r++) {
    for (let c = 0; c < DOTS_GRID_SIZE; c++) {
      const boxIdx = r * DOTS_GRID_SIZE + c;
      if (nextBoxes[boxIdx] !== null) continue;
      const [t, b, l, rg] = getBoxEdges(r, c);
      if (
        nextEdges[t] !== null &&
        nextEdges[b] !== null &&
        nextEdges[l] !== null &&
        nextEdges[rg] !== null
      ) {
        nextBoxes[boxIdx] = turn;
        claimedCount++;
      }
    }
  }

  const score0 = nextBoxes.filter((b) => b === 0).length;
  const score1 = nextBoxes.filter((b) => b === 1).length;
  const scores: [number, number] = [score0, score1];

  const allBoxesFilled = score0 + score1 === DOTS_TOTAL_BOXES;
  const actorName = state.players[turn]?.name ?? 'بازیکن';

  if (allBoxesFilled) {
    let winnerIndex: 0 | 1 | null = null;
    let isDraw = false;
    if (score0 > score1) winnerIndex = 0;
    else if (score1 > score0) winnerIndex = 1;
    else isDraw = true;

    const winMsg = isDraw
      ? `بازی مساوی شد! (${score0} - ${score1})`
      : `${state.players[winnerIndex!]?.name} با نتیجه ${scores[winnerIndex!]} بر ${scores[1 - winnerIndex!]} پیروز شد!`;

    return {
      state: {
        ...state,
        edges: nextEdges,
        boxes: nextBoxes,
        scores,
        phase: 'finished',
        winnerIndex,
        isDraw,
        lastEdge: edgeIndex,
        lastEvent: winMsg,
        turnCount: state.turnCount + 1,
      },
      claimedCount,
    };
  }

  // Extra turn if at least one box was completed
  const nextTurn: 0 | 1 = claimedCount > 0 ? turn : ((1 - turn) as 0 | 1);
  const nextName = state.players[nextTurn]?.name ?? 'حریف';

  const lastEvent =
    claimedCount > 0
      ? `${actorName} ${claimedCount} خانه ساخت و یک نوبت جایزه گرفت!`
      : `نوبت ${nextName} است.`;

  return {
    state: {
      ...state,
      edges: nextEdges,
      boxes: nextBoxes,
      scores,
      turnIndex: nextTurn,
      lastEdge: edgeIndex,
      lastEvent,
      turnCount: state.turnCount + 1,
    },
    claimedCount,
  };
}

export function chooseDotsAIMove(state: DotsState): number | null {
  if (state.phase !== 'move') return null;
  const available: number[] = [];
  for (let i = 0; i < DOTS_TOTAL_EDGES; i++) {
    if (state.edges[i] === null) available.push(i);
  }
  if (available.length === 0) return null;

  // Helper: count filled edges for a given box under an edges array
  const countBoxEdges = (edges: (0 | 1 | null)[], r: number, c: number) => {
    const [t, b, l, rg] = getBoxEdges(r, c);
    return (
      (edges[t] !== null ? 1 : 0) +
      (edges[b] !== null ? 1 : 0) +
      (edges[l] !== null ? 1 : 0) +
      (edges[rg] !== null ? 1 : 0)
    );
  };

  // 1. If any move immediately completes 1 or 2 boxes, take the one that completes the most
  let bestCompleting: number | null = null;
  let bestCompleteCount = 0;
  for (const edge of available) {
    const testEdges = [...state.edges];
    testEdges[edge] = state.turnIndex;
    let completed = 0;
    for (let r = 0; r < DOTS_GRID_SIZE; r++) {
      for (let c = 0; c < DOTS_GRID_SIZE; c++) {
        if (state.boxes[r * DOTS_GRID_SIZE + c] !== null) continue;
        if (countBoxEdges(testEdges, r, c) === 4) completed++;
      }
    }
    if (completed > bestCompleteCount) {
      bestCompleteCount = completed;
      bestCompleting = edge;
    }
  }
  if (bestCompleting !== null) return bestCompleting;

  // 2. Filter moves that do NOT create a 3-edge box for the opponent
  const safeMoves: number[] = [];
  let leastDangerEdge = available[0];
  let minCreatedThrees = 99;

  for (const edge of available) {
    const testEdges = [...state.edges];
    testEdges[edge] = state.turnIndex;
    let createdThrees = 0;
    for (let r = 0; r < DOTS_GRID_SIZE; r++) {
      for (let c = 0; c < DOTS_GRID_SIZE; c++) {
        if (state.boxes[r * DOTS_GRID_SIZE + c] !== null) continue;
        if (countBoxEdges(testEdges, r, c) === 3) createdThrees++;
      }
    }
    if (createdThrees === 0) {
      safeMoves.push(edge);
    }
    if (createdThrees < minCreatedThrees) {
      minCreatedThrees = createdThrees;
      leastDangerEdge = edge;
    }
  }

  if (safeMoves.length > 0) {
    return safeMoves[Math.floor(Math.random() * safeMoves.length)];
  }
  return leastDangerEdge;
}
