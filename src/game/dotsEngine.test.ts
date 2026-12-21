import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDotsMove,
  chooseDotsAIMove,
  createDotsState,
  getBoxEdges,
} from './dotsEngine.ts';
import type { PlayerSeat } from './types.ts';

const SEATS: PlayerSeat[] = [
  { seatIndex: 0, id: 'p0', name: 'عاجی', color: 'ivory', isAI: false, connected: true },
  { seatIndex: 1, id: 'p1', name: 'آبنوس', color: 'ebony', isAI: true, connected: true },
];

test('Dots: completing 4th side claims box and grants bonus turn', () => {
  let state = createDotsState(SEATS);
  const [top, bottom, left, right] = getBoxEdges(0, 0);

  state = applyDotsMove(state, top).state;
  assert.equal(state.turnIndex, 1);

  state = applyDotsMove(state, bottom).state;
  assert.equal(state.turnIndex, 0);

  state = applyDotsMove(state, left).state;
  assert.equal(state.turnIndex, 1);

  // AI sees 3 edges on box (0,0) and immediately claims it
  const aiPick = chooseDotsAIMove(state);
  assert.equal(aiPick, right);

  const res = applyDotsMove(state, right);
  assert.equal(res.claimedCount, 1);
  assert.equal(res.state.boxes[0], 1);
  assert.equal(res.state.scores[1], 1);
  // Bonus turn stays with player 1
  assert.equal(res.state.turnIndex, 1);
});
