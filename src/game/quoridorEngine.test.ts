import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyQuoridorMove,
  applyQuoridorWall,
  canPlaceQuoridorWall,
  chooseQuoridorAIMove,
  createQuoridorState,
  getShortestPathDistance,
} from './quoridorEngine.ts';
import type { PlayerSeat } from './types.ts';

const SEATS: PlayerSeat[] = [
  { seatIndex: 0, id: 'p0', name: 'عاجی', color: 'ivory', isAI: false, connected: true },
  { seatIndex: 1, id: 'p1', name: 'آبنوس', color: 'ebony', isAI: true, connected: true },
];

test('Quoridor: initial positions, movement, and reaching goal row wins', () => {
  let state = createQuoridorState(SEATS);
  assert.deepEqual(state.positions[0], [8, 4]);
  assert.deepEqual(state.positions[1], [0, 4]);
  assert.deepEqual(state.wallsLeft, [10, 10]);

  state = applyQuoridorMove(state, 7, 4);
  assert.deepEqual(state.positions[0], [7, 4]);
  assert.equal(state.turnIndex, 1);

  // Move P0 to row 1 and verify winning step to row 0
  state = {
    ...state,
    positions: [[1, 4], [5, 4]],
    turnIndex: 0,
    legalPawnMoves: [[0, 4], [2, 4], [1, 3], [1, 5]],
  };
  state = applyQuoridorMove(state, 0, 4);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winnerIndex, 0);
});

test('Quoridor: walls block movement, prevent overlaps, and cannot seal off a pawn', () => {
  let state = createQuoridorState(SEATS);
  // Place horizontal wall directly above P0 at (7, 4)
  assert.equal(canPlaceQuoridorWall(state, 7, 4, 'h'), true);
  state = applyQuoridorWall(state, 7, 4, 'h');
  assert.equal(state.wallsLeft[0], 9);
  assert.equal(state.walls.length, 1);

  // Overlapping horizontal wall at (7, 5) and crossing vertical at (7, 4) are forbidden
  assert.equal(canPlaceQuoridorWall(state, 7, 5, 'h'), false);
  assert.equal(canPlaceQuoridorWall(state, 7, 4, 'v'), false);

  // Try to completely seal row 0-1 across the entire board
  state = {
    ...state,
    positions: [[8, 4], [0, 4]],
    walls: [
      { row: 0, col: 0, orientation: 'h', owner: 0 },
      { row: 0, col: 2, orientation: 'h', owner: 0 },
      { row: 0, col: 4, orientation: 'h', owner: 0 },
      { row: 0, col: 6, orientation: 'h', owner: 0 },
    ],
    wallsLeft: [6, 10],
    turnIndex: 0,
  };
  // Closing the single remaining gap at col 8 with a vertical wall at (0,7) seals P1
  assert.equal(canPlaceQuoridorWall(state, 0, 7, 'v'), false);
  assert.equal(getShortestPathDistance([8, 4], 0, state.walls) !== null, true);

  // AI always returns a valid move or wall
  const aiState = createQuoridorState(SEATS);
  const act = chooseQuoridorAIMove(aiState);
  assert.ok(act);
  assert.equal(act.kind, 'move');
});
