import test from 'node:test';
import assert from 'node:assert/strict';
import { analyticsContent } from '../src/analytics.js';
import { keyFor } from '../src/core.js';

const ui = {
  esc: value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
  dateText: date => keyFor(date),
  compact: ms => Math.round(ms / 60000) + 'm'
};

test('analytics renders focus, board and habit metrics for the selected period', () => {
  const now = Date.now(), today = keyFor(new Date(now));
  const state = {
    entries: [{ subject: 'Calculus', segments: [{ start: now - 60000, end: now }] }],
    items: [{ status: 'Done' }], habits: [{ title: 'Read', checks: [today] }],
    activity: [{ day: today, kind: 'item', action: 'moved', to: 'Done', itemId: 'one' }]
  };
  const html = analyticsContent(state, 7, ui);
  for (const label of ['Focused time', 'Sessions', 'Board status', 'Habit consistency', 'Calculus', 'Read'])
    assert.ok(html.includes(label));
  assert.match(html, /data-range="7" aria-pressed="true"/);
});

test('empty analytics remains usable', () => {
  const html = analyticsContent({}, 30, ui);
  assert.match(html, /No focus sessions/);
  assert.match(html, /data-range="30" aria-pressed="true"/);
});
