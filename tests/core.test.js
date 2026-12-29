import test from 'node:test';
import assert from 'node:assert/strict';
import { freshState, startTimer, pauseTimer, activeSegments, segmentTime, completeTimer, finishTimer, newTimer, portions, keyFor, dailyTotals, validState, importBackup } from '../src/core.js';

test('pause and resume exclude elapsed break time', () => {
  const state = freshState();
  startTimer(state.timer, 100000);
  pauseTimer(state.timer, 160000);
  startTimer(state.timer, 220000);
  assert.equal(segmentTime(activeSegments(state.timer, 250000)), 90000);
  assert.equal(finishTimer(state, 250000), true);
  assert.equal(state.entries[0].duration, 90000);
});
test('completion caps time and prepares the next break', () => {
  const state = freshState();
  startTimer(state.timer, 100000);
  assert.equal(completeTimer(state, 1600001), true);
  assert.equal(state.entries[0].duration, 1500000);
  assert.equal(state.timer.mode, 'short');
  assert.equal(state.timer.end, null);
});
test('four focus sessions prepare a long break', () => {
  const state = freshState();
  for (let i = 0; i < 4; i++) {
    state.timer = newTimer('focus', state.settings);
    startTimer(state.timer, 100000);
    completeTimer(state, 1600000);
  }
  assert.equal(state.timer.mode, 'long');
  assert.equal(state.entries.length, 4);
});
test('breaks never count as focused time', () => {
  const state = freshState();
  state.timer = newTimer('short', state.settings);
  startTimer(state.timer, 100000);
  completeTimer(state, 400000);
  assert.equal(state.entries.length, 0);
  assert.equal(state.timer.mode, 'focus');
});
test('sessions crossing midnight are split by local date', () => {
  const midnight = new Date(2026, 5, 15).getTime();
  const parts = [{ start: midnight - 60000, end: midnight + 120000 }];
  const totals = portions(parts);
  assert.equal(totals[keyFor(new Date(midnight - 1))], 60000);
  assert.equal(totals[keyFor(new Date(midnight))], 120000);
  assert.deepEqual(dailyTotals([{ segments: parts }]), totals);
});
test('backups validate and reject malformed data', () => {
  const state = freshState();
  assert.equal(validState(state), true);
  assert.deepEqual(importBackup(JSON.parse(JSON.stringify(state))), state);
  assert.throws(() => importBackup({ version: 2, entries: [] }));
  state.entries.push({ id: 'x', subject: 'x', notes: '', day: '2026-01-01', duration: 1, segments: [{ start: 10, end: Infinity }] });
  assert.equal(validState(state), false);
});
