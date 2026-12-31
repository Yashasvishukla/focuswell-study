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
function weeksFor(days) {
  const first = weekStart(days[0]), last = days[days.length - 1];
  const weeks = [];
  for (let start = first; start <= last; start = shiftDay(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => shiftDay(start, i)));
  }
  return weeks;
}

export function habitPage(state, view, anchor, ui) {
  const { esc, heading, button, icon, dateText } = ui;
  const habits = state.habits || [], today = keyFor(new Date()), days = periodDays(anchor, view);
  const daySet = new Set(days);
  const count = habit => habit.checks.filter(day => daySet.has(day)).length;
  const total = habits.reduce((sum, habit) => sum + count(habit), 0);
  const activeDays = new Set(habits.flatMap(h => h.checks.filter(day => daySet.has(day)))).size;
  const title = view === 'day' ? dateText(dateFor(anchor), { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }) :
    view === 'month' ? dateText(dateFor(anchor), { month: 'long', year: 'numeric' }) :
    dateText(dateFor(days[0]), { month: 'short', day: 'numeric' }) + ' – ' + dateText(dateFor(days[6]), { month: 'short', day: 'numeric', year: 'numeric' });
  const checkbox = (habit, day) => {
    const checked = habit.checks.includes(day);
    const label = habit.title + ', ' + dateText(dateFor(day), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    return '<label class="habit-check' + (day > today ? ' unavailable' : '') + '">' +
      '<input type="checkbox" data-habit="' + esc(habit.id) + '" data-check-day="' + day + '" aria-label="' + esc(label) + '"' +
      (checked ? ' checked' : '') + (day > today ? ' disabled' : '') + '><span class="habit-mark" aria-hidden="true">' + icon('check', 16) + '</span></label>';
  };
  const edit = h => button('Edit', 'habit-edit', 'btn-quiet habit-edit', '', 'data-id="' + esc(h.id) + '" aria-label="Edit ' + esc(h.title) + '"');
  const name = h => '<div class="habit-name"><span class="habit-dot color-' + h.color + '"></span><div><strong>' + esc(h.title) + '</strong>' +
    (h.notes ? '<p class="small">' + esc(h.notes) + '</p>' : '') + '</div></div>';
  const stat = (label, value, detail) => '<div class="card habit-stat"><span>' + label + '</span><strong>' + value + '</strong><small>' + detail + '</small></div>';
  const next = shiftHabitPeriod(anchor, view, 1);
  const controls = '<div class="habit-toolbar"><div class="board-tabs habit-tabs" aria-label="Habit view">' +
    ['day', 'week', 'month'].map(v => '<button data-action="habit-view" data-view="' + v + '" aria-pressed="' + (view === v) + '">' +
      v[0].toUpperCase() + v.slice(1) + '</button>').join('') + '</div><div class="habit-date-controls">' +
    '<button class="date-arrow" data-action="habit-prev" aria-label="Previous ' + view + '">‹</button>' +
    '<button class="date-arrow" data-action="habit-next" aria-label="Next ' + view + '"' + (next > today ? ' disabled' : '') + '>›</button>' +
    '<button class="date-today" data-action="habit-today">Today</button>' +
    '<input type="date" id="habitDate" aria-label="Choose a date" min="1900-01-01" max="' + today + '" value="' + anchor + '"></div></div>';
  let content;
  if (!habits.length) {
    content = '<div class="card habit-empty"><div class="habit-empty-icon">' + icon('target', 27) + '</div><h2>Start your habit tracker</h2>' +
      '<p>Choose a daily activity and mark it complete as you go.</p>' + button('Add habit', 'habit-add', 'btn-primary', 'plus') + '</div>';
  } else if (view === 'day') {
    content = '<div class="card habit-list">' + habits.map(h => '<div class="habit-day-row color-' + h.color + '">' +
      checkbox(h, anchor) + name(h) + '<div class="habit-row-end"><span class="habit-count">' + h.checks.length + ' all time</span>' + edit(h) + '</div></div>').join('') + '</div>';
  } else {
    content = weeksFor(days).map((week, index) => {
      const dates = week.filter(d => daySet.has(d));
      const range = dateText(dateFor(dates[0]), { month: 'short', day: 'numeric' }) + ' – ' + dateText(dateFor(dates[dates.length - 1]), { month: 'short', day: 'numeric' });
      return '<section class="card habit-week"><div class="habit-week-heading"><h2>' + (view === 'month' ? 'Week ' + (index + 1) : 'Weekly checklist') +
        '</h2><span class="small">' + esc(range) + '</span></div><div class="habit-grid-head"><span></span><div class="habit-seven">' +
        week.map(d => '<span class="' + (d === today ? 'is-today' : '') + '">' + esc(dateText(dateFor(d), { weekday: 'short' })) +
          '<b>' + dateFor(d).getDate() + '</b></span>').join('') + '</div></div>' +
        habits.map(h => '<div class="habit-grid-row color-' + h.color + '"><div class="habit-grid-title">' + name(h) +
          '<span class="habit-count">' + h.checks.filter(d => dates.includes(d)).length + ' / ' + dates.length + ' done</span>' + edit(h) +
          '</div><div class="habit-seven">' + week.map(d => daySet.has(d) ? checkbox(h, d) : '<span class="habit-outside"></span>').join('') +
          '</div></div>').join('') + '</section>';
    }).join('');
    if (view === 'month') {
      content = '<section class="card habit-month-summary"><div class="habit-week-heading"><h2>Monthly totals</h2><span class="small">By habit</span></div>' +
        habits.map(h => '<div class="habit-month-total color-' + h.color + '"><span class="habit-dot"></span><strong>' + esc(h.title) +
          '</strong><span class="habit-count">' + count(h) + ' / ' + days.length + ' days</span></div>').join('') + '</section>' + content;
    }
  }
  return heading('Personal workspace', 'Habit tracker', 'Build a daily routine and see your consistency over time.', button('Add habit', 'habit-add', 'btn-primary', 'plus')) +
    controls + '<div class="habit-period"><h2>' + esc(title) + '</h2></div><div class="habit-stats">' +
    stat('Completed', total, view === 'day' ? 'Habits on this day' : 'Checks in this period') +
    stat(view === 'day' ? 'Remaining' : 'Active days', view === 'day' ? habits.length - total : activeDays + ' / ' + days.length,
      view === 'day' ? 'Habits left on this day' : 'Days with a checkmark') +
    stat('Habits', habits.length, 'In your tracker') + '</div>' + content;
}
