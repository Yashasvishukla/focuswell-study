export const STORAGE_KEY = 'focuswell.workspace.v2';
export const DEFAULTS = { focus: 25, short: 5, long: 15, goal: 120, sound: false };
export const MODES = ['focus', 'short', 'long'];
export const HABIT_COLORS = ['blue', 'mint', 'purple', 'orange', 'pink', 'teal'];
export function validDay(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && keyFor(dateFor(value)) === value;
}
export function newTimer(mode, settings) {
  return { mode, remaining: settings[mode] * 60000, end: null, segments: [] };
}
export function freshState() {
  return { version: 2, settings: { ...DEFAULTS }, timer: newTimer('focus', DEFAULTS), entries: [], items: [], activity: [], habits: [], subject: '', notes: '', cycle: 0 };
}
export function logBoardActivity(state, item, action, from = '', to = '', now = Date.now()) {
  state.activity ||= [];
  state.activity.unshift({
    id: globalThis.crypto.randomUUID(), itemId: item.id, title: item.title,
    kind: item.parentId ? 'subtask' : 'item', action, from, to,
    parentId: item.parentId || null, status: to || item.status,
    ...(['created', 'updated', 'deleted'].includes(action) ? { notes: item.notes || '' } : {}),
    time: now, day: keyFor(new Date(now))
  });
  if (state.activity.length > 10000) state.activity.length = 10000;
}
export function keyFor(date) {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}
export function dateFor(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
export function segmentTime(segments) {
  return segments.reduce((sum, part) => sum + part.end - part.start, 0);
}
export function remaining(timer, now) {
  return timer.end === null ? timer.remaining : Math.max(0, timer.end - now);
}
export function activeSegments(timer, now) {
  if (timer.end === null) return timer.segments;
  const start = timer.end - timer.remaining;
  const end = Math.min(now, timer.end);
  return end > start ? [...timer.segments, { start, end }] : timer.segments;
}
export function startTimer(timer, now) {
  if (timer.end === null) timer.end = now + timer.remaining;
}
export function pauseTimer(timer, now) {
  if (timer.end === null) return;
  timer.segments = activeSegments(timer, now);
  timer.remaining = remaining(timer, now);
  timer.end = null;
}
export function finishTimer(state, now, save = true) {
  const timer = state.timer;
  pauseTimer(timer, now);
  const ms = segmentTime(timer.segments);
  let saved = false;
  if (save && timer.mode === 'focus' && ms >= 1000) {
    state.entries.unshift({
      id: globalThis.crypto.randomUUID(), subject: state.subject.trim() || 'Untitled study',
      notes: state.notes, segments: timer.segments.map(s => ({ ...s })),
      duration: ms, day: keyFor(new Date(timer.segments[0].start)), manual: false
    });
    state.notes = '';
    state.cycle = (state.cycle + 1) % 4;
    saved = true;
  }
  state.timer = newTimer(timer.mode, state.settings);
  return saved;
}
export function completeTimer(state, now) {
  const timer = state.timer;
  if (timer.end === null || now < timer.end) return false;
  const mode = timer.mode;
  finishTimer(state, timer.end, true);
  const next = mode === 'focus' ? (state.cycle === 0 ? 'long' : 'short') : 'focus';
  state.timer = newTimer(next, state.settings);
  return true;
}
export function portions(segments) {
  const result = {};
  for (const part of segments) {
    let t = part.start;
    while (t < part.end) {
      const d = new Date(t);
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
      const end = Math.min(next, part.end);
      const key = keyFor(d);
      result[key] = (result[key] || 0) + end - t;
      t = end;
    }
  }
  return result;
}
export function dailyTotals(entries) {
  const totals = {};
  for (const entry of entries) {
    for (const [key, ms] of Object.entries(portions(entry.segments))) totals[key] = (totals[key] || 0) + ms;
  }
  return totals;
}
export function validState(s) {
  const number = n => Number.isFinite(n) && n >= 0 && n <= 8640000000000000;
  const segment = p => p && number(p.start) && number(p.end) && p.end > p.start && p.end - p.start <= 86400000;
  const segments = a => Array.isArray(a) && a.length <= 10000 && a.every(segment);
  return !!(s && s.version === 2 && s.settings &&
    MODES.every(m => Number.isInteger(s.settings[m]) && s.settings[m] >= 1 && s.settings[m] <= 180) &&
    Number.isInteger(s.settings.goal) && s.settings.goal >= 1 && s.settings.goal <= 1440 &&
    typeof s.settings.sound === 'boolean' && typeof s.subject === 'string' && typeof s.notes === 'string' &&
    (s.habits === undefined || (Array.isArray(s.habits) && s.habits.length <= 200 &&
      new Set(s.habits.map(h => h?.id)).size === s.habits.length && s.habits.every(h =>
        h && typeof h.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(h.id) &&
        typeof h.title === 'string' && h.title.trim().length > 0 && h.title.length <= 120 &&
        typeof h.notes === 'string' && h.notes.length <= 500 && HABIT_COLORS.includes(h.color) &&
        Array.isArray(h.checks) && h.checks.length <= 20000 && h.checks.every(validDay) &&
        new Set(h.checks).size === h.checks.length))) &&
    (s.items === undefined || (Array.isArray(s.items) && s.items.length <= 5000 && s.items.every(i =>
      i && typeof i.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(i.id) &&
      (i.parentId === null || (typeof i.parentId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(i.parentId))) &&
      (i.studyDay === undefined || i.studyDay === null || validDay(i.studyDay)) &&
      typeof i.title === 'string' && i.title.length <= 120 && typeof i.notes === 'string' &&
      ['New', 'In progress', 'Done'].includes(i.status)))) &&
    (s.activity === undefined || (Array.isArray(s.activity) && s.activity.length <= 10000 && s.activity.every(a =>
      a && typeof a.id === 'string' && typeof a.itemId === 'string' && typeof a.title === 'string' &&
      ['item', 'subtask'].includes(a.kind) && ['created', 'updated', 'moved', 'deleted'].includes(a.action) &&
      typeof a.from === 'string' && typeof a.to === 'string' && number(a.time) &&
      (a.notes === undefined || (typeof a.notes === 'string' && a.notes.length <= 12000)) &&
      (a.status === undefined || ['New', 'In progress', 'Done'].includes(a.status)) &&
      (a.parentId === undefined || a.parentId === null || (typeof a.parentId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(a.parentId))) &&
      typeof a.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.day)))) &&
    Number.isInteger(s.cycle) && s.cycle >= 0 && s.cycle < 4 && s.timer &&
    MODES.includes(s.timer.mode) && number(s.timer.remaining) && s.timer.remaining <= s.settings[s.timer.mode] * 60000 &&
    (s.timer.end === null || (number(s.timer.end) && s.timer.end >= s.timer.remaining)) && segments(s.timer.segments) &&
    Array.isArray(s.entries) && s.entries.length <= 100000 && s.entries.every(e =>
      e && typeof e.id === 'string' && typeof e.subject === 'string' && typeof e.notes === 'string' &&
      typeof e.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.day) &&
      Number.isFinite(e.duration) && e.duration > 0 && segments(e.segments) && e.segments.length > 0));
}
export function importBackup(raw) {
  if (validState(raw)) return raw;
  // The original standalone Focuswell file exported version 1 backups.
  if (raw && raw.version === 1 && raw.settings && Array.isArray(raw.entries)) {
    const migrated = freshState();
    migrated.settings = { ...DEFAULTS, ...raw.settings };
    migrated.entries = raw.entries;
    migrated.subject = String(raw.subject || '');
    migrated.notes = String(raw.notes || '');
    const old = raw.timer;
    if (old && MODES.includes(old.mode) && Array.isArray(old.segments)) {
      migrated.timer = { mode: old.mode, remaining: old.remaining, end: old.running ? old.end : null, segments: old.segments };
    }
    if (validState(migrated)) return migrated;
  }
  throw new Error('This file is not a valid Focuswell backup.');
}
