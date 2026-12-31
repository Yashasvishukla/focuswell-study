import test from 'node:test';
import assert from 'node:assert/strict';
import { journalContent } from '../src/journal.js';

const ui = {
  esc: value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;'),
  dateText: date => date.toISOString().slice(0, 10),
  compact: ms => Math.round(ms / 60000) + 'm',
  button: label => '<button>' + label + '</button>'
};
const entry = (id, subject, day, notes) => ({
  id, subject, day, notes, duration: 60000, segments: [{ start: 1, end: 60001 }]
});
const entries = [
  entry('a', 'Calculus', '2026-03-02', 'Derivatives'),
  entry('b', ' calculus ', '2026-03-01', 'Limits'),
  entry('c', 'Physics', '2026-03-01', 'Motion')
];
test('journal groups topics and keeps full notes by date', () => {
  const result = journalContent(entries, '', null, true, ui);
  assert.equal(result.selected, 'calculus');
  assert.match(result.html, /Derivatives/);
  assert.match(result.html, /Limits/);
  assert.match(result.html, /2 sessions/);
  assert.match(result.html, /Physics/);
});
test('journal search selects matching sessions and escapes note text', () => {
  const result = journalContent([...entries, entry('d', 'Math', '2026-03-03', '<example>')], 'example', null, false, ui);
  assert.equal(result.selected, 'math');
  assert.match(result.html, /&lt;example&gt;/);
  assert.doesNotMatch(result.html, /Derivatives/);
});
