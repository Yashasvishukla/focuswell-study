import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBoardMove, possibleParents, boardDay } from '../src/board-move.js';
import { validState, freshState } from '../src/core.js';

function fixture() {
  const state = freshState();
  state.items = [
    { id: 'a', title: 'Math', parentId: null, studyDay: '2026-12-29', status: 'New', notes: '' },
    { id: 'b', title: 'Physics', parentId: null, studyDay: '2026-12-30', status: 'New', notes: '' },
    { id: 'c', title: 'Limits', parentId: 'a', studyDay: '2026-12-29', status: 'New', notes: '' }
  ];
  return state;
}
test('subtasks can be reparented and promoted with activity recorded', () => {
  const state = fixture(), child = state.items[2];
  applyBoardMove(state, child, { parentId: 'b', status: 'In progress', studyDay: '2026-12-30' });
  assert.equal(child.parentId, 'b');
  assert.equal(child.status, 'In progress');
  assert.equal(boardDay(state, child), '2026-12-30');
  applyBoardMove(state, child, { parentId: null });
  assert.equal(child.parentId, null);
  assert.ok(state.activity.some(a => a.action === 'moved'));
  assert.ok(validState(state));
});
test('parents cannot be nested under their children or other parents while owning subtasks', () => {
  const state = fixture();
  assert.deepEqual(possibleParents(state.items, state.items[0]), []);
  assert.throws(() => applyBoardMove(state, state.items[0], { parentId: 'b' }));
  assert.throws(() => applyBoardMove(state, state.items[1], { parentId: 'c' }));
  assert.equal(state.items[0].parentId, null);
});
test('moving a parent can optionally shift its subtasks to the same date', () => {
  const state = fixture();
  applyBoardMove(state, state.items[0], { studyDay: '2026-12-30', moveChildren: true });
  assert.equal(state.items[2].studyDay, '2026-12-30');
  applyBoardMove(state, state.items[0], { studyDay: null, moveChildren: true });
  assert.equal(state.items[2].studyDay, null);
});
