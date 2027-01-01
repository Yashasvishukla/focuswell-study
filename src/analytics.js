import { dateFor, keyFor, portions } from './core.js';

export function analyticsContent(state, range, ui) {
  const { esc, dateText, compact } = ui;
  const end = new Date(), days = Array.from({ length: range }, (_, i) => {
    const d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - range + 1 + i, 12);
    return keyFor(d);
  });
  const daySet = new Set(days), totals = new Map(days.map(day => [day, 0])), subjects = new Map();
  let sessions = 0;
  for (const entry of state.entries || []) {
    let duration = 0;
    for (const [day, ms] of Object.entries(portions(entry.segments))) {
      if (!daySet.has(day)) continue;
      totals.set(day, totals.get(day) + ms);
      duration += ms;
    }
    if (duration) {
      sessions++;
      const title = entry.subject.trim() || 'Untitled study';
      subjects.set(title, (subjects.get(title) || 0) + duration);
    }
  }
  const values = [...totals.values()], focused = values.reduce((a, b) => a + b, 0);
  const activeDays = values.filter(Boolean).length;
  const completed = new Set((state.activity || []).filter(a => daySet.has(a.day) && a.kind === 'item' &&
    ['created', 'moved'].includes(a.action) && a.to === 'Done').map(a => a.itemId)).size;
  const habits = (state.habits || []).map(h => ({ title: h.title, count: h.checks.filter(d => daySet.has(d)).length }));
  const habitChecks = habits.reduce((sum, h) => sum + h.count, 0);
  const items = (state.items || []).filter(i => !i.parentId);
  const stages = ['New', 'In progress', 'Done'].map(status => ({ status, count: items.filter(i => i.status === status).length }));
  const metric = (label, value, detail) => '<div class="card analytics-metric"><span>' + label + '</span><strong>' + esc(value) +
    '</strong><small>' + detail + '</small></div>';
  const max = Math.max(10, Math.ceil(Math.max(...values) / 600000) * 10);
  const points = values.map((ms, i) => [44 + i * 650 / (values.length - 1), 160 - (ms / 60000 / max) * 130]);
  const line = points.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ');
  const grid = [0, .5, 1].map(f => '<line x1="44" x2="694" y1="' + (160 - f * 130) + '" y2="' + (160 - f * 130) +
    '" class="analytics-gridline"/><text x="36" y="' + (164 - f * 130) + '" text-anchor="end">' + Math.round(max * f) + '</text>').join('');
  const trend = '<section class="card analytics-panel analytics-trend"><div class="analytics-heading"><div><h2>Focus time</h2>' +
    '<p class="small">Minutes studied each day</p></div><span class="analytics-pill">' + esc(compact(focused)) + '</span></div>' +
    '<svg class="analytics-line" viewBox="0 0 710 178" role="img" aria-label="Daily focus time over the last ' + range + ' days. Total ' + esc(compact(focused)) + '">' +
    '<defs><linearGradient id="focusArea" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#7096ff" stop-opacity=".4"/><stop offset="1" stop-color="#7096ff" stop-opacity=".04"/></linearGradient></defs>' +
    grid + '<path d="' + line + ' L694 160 L44 160 Z" fill="url(#focusArea)"/><path d="' + line + '" class="analytics-line-path"/></svg>' +
    '<div class="analytics-axis">' + [0, Math.round((range - 1) / 3), Math.round((range - 1) * 2 / 3), range - 1].map(i =>
      '<span>' + esc(dateText(dateFor(days[i]), { month: 'short', day: 'numeric' })) + '</span>').join('') + '</div>' +
    '<details class="analytics-breakdown"><summary>Daily totals</summary><div>' + [...totals].reverse().map(([day, ms]) =>
      '<p><span>' + esc(dateText(dateFor(day))) + '</span><strong>' + esc(compact(ms)) + '</strong></p>').join('') +
    '</div></details></section>';
  const subjectRows = [...subjects].sort((a, b) => b[1] - a[1]);
  const top = subjectRows.slice(0, 5);
  if (subjectRows.length > 5) top.push(['Other topics', subjectRows.slice(5).reduce((n, s) => n + s[1], 0)]);
  const subjectsPanel = '<section class="card analytics-panel"><div class="analytics-heading"><div><h2>Focus by topic</h2><p class="small">Share of focused time</p></div></div>' +
    (top.length ? top.map(([title, ms]) => '<div class="analytics-bar-row"><div><strong>' + esc(title) + '</strong><span>' + esc(compact(ms)) +
      '</span></div><div class="analytics-track"><i style="width:' + (ms / focused * 100) + '%"></i></div></div>').join('') :
      '<p class="analytics-empty">No focus sessions in this period.</p>') + '</section>';
  const totalItems = items.length, first = totalItems ? stages[0].count / totalItems * 100 : 0;
  const second = first + (totalItems ? stages[1].count / totalItems * 100 : 0);
  const boardPanel = '<section class="card analytics-panel"><div class="analytics-heading"><div><h2>Board status</h2><p class="small">Current study items</p></div></div>' +
    '<div class="analytics-ring-row"><div class="analytics-ring' + (!totalItems ? ' empty' : '') + '" style="--first:' + first + '%;--second:' + second + '%" role="img" aria-label="' +
    esc(stages.map(s => s.status + ': ' + s.count).join(', ')) + '"><span>' + totalItems + '</span></div><div class="analytics-legend">' +
    stages.map((s, i) => '<div><i class="stage-color-' + i + '"></i>' + s.status + '<strong>' + s.count + '</strong></div>').join('') + '</div></div></section>';
  const habitPanel = '<section class="card analytics-panel"><div class="analytics-heading"><div><h2>Habit consistency</h2><p class="small">Days completed in this period</p></div></div>' +
    (habits.length ? [...habits].sort((a, b) => b.count - a.count).map(h => '<div class="analytics-bar-row"><div><strong>' + esc(h.title) +
      '</strong><span>' + h.count + ' / ' + range + ' days</span></div><div class="analytics-track mint"><i style="width:' +
      (h.count / range * 100) + '%"></i></div></div>').join('') : '<p class="analytics-empty">Add habits to track consistency.</p>') + '</section>';
  return '<div class="analytics-toolbar"><div><h2>Study analytics</h2><p class="small">' +
    esc(dateText(dateFor(days[0]))) + ' – ' + esc(dateText(dateFor(days.at(-1)))) + '</p></div><div class="board-tabs" aria-label="Analytics period">' +
    [7, 30, 90].map(n => '<button data-action="analytics-range" data-range="' + n + '" aria-pressed="' + (n === range) + '">' + n + ' days</button>').join('') +
    '</div></div><div class="analytics-metrics">' +
    metric('Focused time', compact(focused), 'Time in focus sessions') + metric('Sessions', sessions, 'Sessions in period') +
    metric('Active days', activeDays + ' / ' + range, 'Days with focused time') +
    metric('Average session', compact(sessions ? focused / sessions : 0), 'Time per session in period') +
    metric('Items completed', completed, 'Distinct board items') + metric('Habit checks', habitChecks, 'Daily completions') +
    '</div>' + trend + '<div class="analytics-panels">' + subjectsPanel + boardPanel + habitPanel + '</div>';
}
