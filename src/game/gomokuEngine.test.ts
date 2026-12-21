import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGomokuMove,
  chooseGomokuAIMove,
  createGomokuState,
} from './gomokuEngine.ts';
import type { PlayerSeat } from './types.ts';

const SEATS: PlayerSeat[] = [
  { seatIndex: 0, id: 'p0', name: 'عاجی', color: 'ivory', isAI: false, connected: true },
  { seatIndex: 1, id: 'p1', name: 'آبنوس', color: 'ebony', isAI: true, connected: true },
];

test('Gomoku: detects 5-in-a-row victory and AI blocks 4-in-a-row threat', () => {
  let state = createGomokuState(SEATS);
  // Build 4 in a row for P0 on row 5: cols 2, 3, 4, 5
  state = applyGomokuMove(state, 5, 2);
  state = applyGomokuMove(state, 0, 0);
  state = applyGomokuMove(state, 5, 3);
  state = applyGomokuMove(state, 0, 1);
  state = applyGomokuMove(state, 5, 4);
  state = applyGomokuMove(state, 0, 2);
  state = applyGomokuMove(state, 5, 5);

  // Now it's AI's turn (P1): AI should block either (5,1) or (5,6)
  const aiMove = chooseGomokuAIMove(state);
  assert.ok(aiMove);
  assert.equal(aiMove[0], 5);
  assert.ok(aiMove[1] === 1 || aiMove[1] === 6);

  // If P1 plays elsewhere, P0 completes 5 in a row at (5,6)
  state = applyGomokuMove(state, 9, 9);
  state = applyGomokuMove(state, 5, 6);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winnerIndex, 0);
  assert.equal(state.winningCells.length, 5);
});
