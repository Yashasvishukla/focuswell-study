import { dateFor, keyFor } from './core.js';

function shiftDay(key, amount) {
  const date = dateFor(key);
  date.setDate(date.getDate() + amount);
  return keyFor(date);
}
function weekStart(key) {
  return shiftDay(key, -((dateFor(key).getDay() + 6) % 7));
}
function monthStart(key) {
  const date = dateFor(key);
  date.setDate(1);
  return keyFor(date);
}
export function shiftHabitPeriod(key, view, direction) {
  if (view === 'day') return shiftDay(key, direction);
  if (view === 'week') return shiftDay(key, direction * 7);
  const date = dateFor(monthStart(key));
  date.setMonth(date.getMonth() + direction);
  return keyFor(date);
}
function periodDays(key, view) {
  if (view === 'day') return [key];
  if (view === 'week') return Array.from({ length: 7 }, (_, i) => shiftDay(weekStart(key), i));
  const start = monthStart(key), date = dateFor(start);
  const length = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return Array.from({ length }, (_, i) => shiftDay(start, i));
}

export function habitPage(state, view, anchor, checklist, ui) {
  const { esc, heading, button, icon, dateText } = ui;
  const habits = state.habits || [], today = keyFor(new Date()), days = periodDays(anchor, view);
  const checks = habits.map(h => new Set(h.checks));
  const daily = days.map(day => checks.reduce((sum, set) => sum + Number(set.has(day)), 0));
  const total = daily.reduce((sum, n) => sum + n, 0);
  const title = view === 'day' ? dateText(dateFor(anchor), { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }) :
    view === 'month' ? dateText(dateFor(anchor), { month: 'long', year: 'numeric' }) :
    dateText(dateFor(days[0]), { month: 'short', day: 'numeric' }) + ' – ' + dateText(dateFor(days[6]), { month: 'short', day: 'numeric', year: 'numeric' });
  const next = shiftHabitPeriod(anchor, view, 1);
  const controls = '<div class="habit-toolbar"><div class="habit-chart-filter"><span class="small">Chart range</span><div class="board-tabs habit-tabs" aria-label="Chart range">' +
    ['day', 'week', 'month'].map(v => '<button data-action="habit-view" data-view="' + v + '" aria-pressed="' + (view === v) + '">' +
      v[0].toUpperCase() + v.slice(1) + '</button>').join('') + '</div></div><div class="habit-date-controls">' +
    '<button class="date-arrow" data-action="habit-prev" aria-label="Previous chart ' + view + '">‹</button>' +
    '<button class="date-arrow" data-action="habit-next" aria-label="Next chart ' + view + '"' + (next > today ? ' disabled' : '') + '>›</button>' +
    '<button class="date-today" data-action="habit-today">Today</button>' +
    '<input type="date" id="habitDate" aria-label="Choose chart date" min="1900-01-01" max="' + today + '" value="' + anchor + '"></div></div>';
  const graph = () => {
    const percent = habits.length ? Math.round(total / habits.length * 100) : 0;
    const active = daily.filter(n => n > 0).length;
    const summary = view === 'day' ? total + ' of ' + habits.length + ' habits complete' :
      total + ' completions · ' + active + ' of ' + days.length + ' active days';
    const plot = view === 'day' ?
      '<div class="habit-day-chart"><div class="habit-ring" style="--progress:' + percent + '%" role="img" aria-label="' + percent + '% complete"><span>' + percent + '%</span></div>' +
      '<div class="habit-chart-key"><div><i class="key-complete"></i> Completed <strong>' + total + '</strong></div>' +
      '<div><i class="key-remaining"></i> Remaining <strong>' + (habits.length - total) + '</strong></div></div></div>' :
      '<div class="habit-plot" role="img" aria-label="' + esc(days.map((day, i) =>
        dateText(dateFor(day), { month: 'short', day: 'numeric' }) + ': ' + daily[i] + ' completions').join('; ')) + '">' +
      '<div class="habit-plot-bars" style="--plot-days:' + days.length + '" aria-hidden="true">' + days.map((day, i) =>
        '<div class="habit-plot-column' + (day > today ? ' future' : '') + '" title="' + esc(dateText(dateFor(day)) + ' · ' + daily[i] + ' completions') + '"><div class="habit-bar-space"><span style="height:' +
        (habits.length ? daily[i] / habits.length * 100 : 0) + '%"></span></div><small>' +
        (view === 'week' ? esc(dateText(dateFor(day), { weekday: 'short' })) : (i === 0 || (i + 1) % 5 === 0 || i === days.length - 1 ? i + 1 : '')) +
        '</small></div>').join('') + '</div></div>';
    return '<section class="card habit-chart"><div class="habit-chart-heading"><div><div class="overline">Progress</div><h2>' +
      (view === 'day' ? 'Daily completion' : view === 'week' ? 'Weekly activity' : 'Monthly activity') +
      '</h2></div><span class="habit-chart-summary">' + esc(summary) + '</span></div>' + plot +
      (view === 'day' ? '' : '<p class="small habit-chart-caption">Each bar shows daily completions. A full bar represents ' + habits.length + ' habits.</p>') + '</section>';
  };
  const checkbox = (habit, day, checked) => {
    const label = habit.title + ', ' + dateText(dateFor(day), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    return '<label class="habit-check' + (day > today ? ' unavailable' : '') + '">' +
      '<input type="checkbox" data-habit="' + esc(habit.id) + '" data-check-day="' + day + '" aria-label="' + esc(label) + '"' +
      (checked ? ' checked' : '') + (day > today ? ' disabled' : '') + '><span class="habit-mark" aria-hidden="true">' + icon('check', 16) + '</span></label>';
  };
  const checklistDays = Array.from({ length: checklist.size }, (_, i) => shiftDay(checklist.end, i - checklist.size + 1));
  const endTitle = dateText(dateFor(checklist.end), { month: 'short', day: 'numeric', year: 'numeric' });
  const checklistTitle = checklist.size === 1 ? endTitle :
    dateText(dateFor(checklistDays[0]), { month: 'short', day: 'numeric' }) + ' – ' + endTitle;
  const checklistControls = '<div class="habit-checklist-controls">' +
    '<button class="date-arrow" data-action="checklist-prev" aria-label="Previous checklist dates">‹</button>' +
    '<button class="date-arrow" data-action="checklist-next" aria-label="Next checklist dates"' + (checklist.end >= today ? ' disabled' : '') + '>›</button>' +
    '<button class="date-today" data-action="checklist-today">Today</button>' +
    '<input type="date" id="habitChecklistDate" aria-label="Checklist ending date" min="1900-01-01" max="' + today + '" value="' + checklist.end + '"></div>';
  const matrix = habits.length ? '<div class="card habit-matrix-scroll">' +
    '<table class="habit-matrix">' +
    '<colgroup><col class="habit-name-col">' + checklistDays.map(() => '<col>').join('') + '</colgroup>' +
    '<thead><tr><th scope="col" class="habit-sticky">Habit</th>' + checklistDays.map(day =>
      '<th scope="col" class="' + (day === today ? 'habit-today' : '') + '"><span>' +
      esc(dateText(dateFor(day), { weekday: 'short' })) + '</span><b>' + dateFor(day).getDate() + '</b></th>').join('') +
    '</tr></thead><tbody>' + habits.map((h, i) => '<tr class="color-' + h.color + '"><th scope="row" class="habit-sticky">' +
      '<div class="habit-name"><span class="habit-dot"></span><div><strong>' + esc(h.title) + '</strong><span class="habit-row-count">' +
      checklistDays.filter(day => checks[i].has(day)).length + ' / ' + checklistDays.length + ' shown</span></div></div>' +
      button('Edit', 'habit-edit', 'btn-quiet habit-edit', '', 'data-id="' + esc(h.id) + '" aria-label="Edit ' + esc(h.title) + '"') +
      '</th>' + checklistDays.map(day => '<td class="' + (day === today ? 'habit-today' : '') + '">' + checkbox(h, day, checks[i].has(day)) + '</td>').join('') +
      '</tr>').join('') + '</tbody></table></div>' :
    '<div class="card habit-empty"><div class="habit-empty-icon">' + icon('target', 27) + '</div><h2>Start your habit tracker</h2>' +
      '<p>Choose a daily activity and mark it complete as you go.</p>' + button('Add habit', 'habit-add', 'btn-primary', 'plus') + '</div>';
  return heading('Personal workspace', 'Habit tracker', 'Track your daily activities and review your consistency.', button('Add habit', 'habit-add', 'btn-primary', 'plus')) +
    controls + '<div class="habit-period"><h2>' + esc(title) + '</h2></div>' + graph() +
    '<section class="habit-checklist"><div class="habit-checklist-heading"><div><h2>Habit checklist</h2><p class="small">' +
    esc(checklistTitle) + '</p></div>' + checklistControls + '</div>' + matrix + '</section>';
}
