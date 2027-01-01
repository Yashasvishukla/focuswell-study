import { STORAGE_KEY, MODES, HABIT_COLORS, validDay, freshState, newTimer, keyFor, dateFor, segmentTime, remaining, activeSegments, startTimer, pauseTimer, finishTimer, completeTimer, portions, dailyTotals, importBackup, logBoardActivity } from './core.js';
import { habitPage, shiftHabitPeriod } from './habits.js';
import { journalContent } from './journal.js';
import { boardDaysContent, shiftBoardDay } from './board-days.js';

const icons = {
  timer: '<circle cx="12" cy="14" r="8"/><path d="M9 2h6m-3 4v4m0 4 3 2m3-9 2 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-14 4h3m4 0h3m-10 4h3"/>',
  book: '<path d="M12 6c-3-3-7-3-10-2v14c4-1 7 0 10 3 3-3 6-4 10-3V4c-3-1-7-1-10 2Zm0 0v15"/>',
  settings: '<path d="m9 3-1 3-3 1-2 4 2 2v4l4 2 3-1 3 1 4-2v-4l2-2-2-4-3-1-1-3Z"/><circle cx="12" cy="11" r="3"/>',
  play: '<path d="m8 5 11 7-11 7Z"/>', pause: '<path d="M8 5v14m8-14v14"/>',
  reset: '<path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/>', check: '<path d="m5 12 4 4L19 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>', target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  board: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16m6-16v16"/>',
  habits: '<rect x="4" y="4" width="16" height="16" rx="5"/><path d="m8 12 3 3 5-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'
};
function icon(name, size = 20) {
  return '<svg aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
}
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const labels = { focus: 'Focus timer', items: 'Study board', calendar: 'Calendar', journal: 'Study journal', habits: 'Habit tracker' };
let state = freshState(), storageOK = true, page = 'focus', toastTimeout;
let revision = 0, loaded = false, pending = false, saving = false, saveTimer, conflict = null, sessionExpired = false, accountId = null;
let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selected = keyFor(new Date());
let query = '';
let journalTopic = null, journalDetailOpen = false;
let habitView = 'day', habitDate = keyFor(new Date());
let checklistEnd = keyFor(new Date()), checklistSize = 1;
let checklistObserver, checklistFrame;
function motivationCard() {
  return '<section class="motivation-card" aria-label="Discipline note"><div class="motivation-mark" aria-hidden="true">“</div><div class="motivation-copy">' +
    '<div class="motivation-label">Discipline note</div>' +
    '<p class="motivation-quote">“You are in danger of living a life so comfortable and soft that you will die without ever realizing your true potential.”</p>' +
    '<p class="motivation-source">David Goggins · Can’t Hurt Me</p>' +
    '</div></section>';
}
function notify(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { $('toast').hidden = true; }, 3500);
}
function persist() {
  if (!loaded) return;
  pending = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 250);
}
async function flush() {
  if (!loaded || saving || !pending || conflict || sessionExpired) return;
  saving = true; pending = false;
  const snapshot = JSON.stringify({ accountId, revision, state });
  try {
    const response = await fetch('/api/workspace', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: snapshot });
    const result = await response.json();
    if (response.status === 401) {
      pending = true; storageOK = false; sessionExpired = true; showReauth(); return;
    }
    if (response.status === 409) {
      conflict = result; pending = true; storageOK = false;
      showConflict(); return;
    }
    if (!response.ok) throw new Error(result.error);
    revision = result.revision; storageOK = true;
  } catch {
    pending = true; storageOK = false; notify('Could not save. Check your connection; retry in a few seconds.');
  } finally {
    saving = false;
    if (pending && !conflict && !sessionExpired) { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 3000); }
    updateStorageBadge();
  }
}
function showReauth() {
  modal('Sign in again', '<p class="dialog-copy">Your session expired. Sign in to save your pending changes.</p>' +
    field('Email', 'reauthEmail', '', 'email', 'required autocomplete="username"') +
    field('Password', 'reauthPassword', '', 'password', 'required autocomplete="current-password"'), { label: 'Sign in' }, () => {});
  $('modalForm').onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await fetch('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'login', email: $('reauthEmail').value, password: $('reauthPassword').value }) });
      if (!r.ok) throw new Error('Could not sign in. Try again.');
      const result = await r.json();
      if (result.accountId !== accountId) throw new Error('Sign in with the account that owns these changes.');
      sessionExpired = false; dialog.close(); flush();
    } catch (error) { $('formError').textContent = error.message; $('formError').hidden = false; }
  };
}
function updateStorageBadge() {
  if ($('storageBadge')) $('storageBadge').textContent = !storageOK ? 'Save unavailable' : pending || saving ? 'Saving…' : 'Database saved';
}
function showConflict() {
  notify('Another tab changed this workspace. Review the save conflict.');
  modal('Workspace changed', '<p class="dialog-copy">Another tab saved changes. Load its version, or keep this tab’s changes using the latest revision.</p>' +
    '<button type="button" class="btn btn-secondary" id="loadLatest">Load latest version</button>', { label: 'Keep this version' }, () => {
      revision = conflict.revision; conflict = null; persist();
    });
  $('loadLatest').onclick = () => {
    state = conflict.state; revision = conflict.revision; conflict = null; pending = false; storageOK = true;
    dialog.close(); render();
  };
}
function formatTime(ms) {
  const sec = Math.ceil(Math.max(0, ms) / 1000);
  return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
}
function compact(ms) {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return ms > 0 ? Math.floor(ms / 1000) + 's' : '0m';
  const hours = Math.floor(minutes / 60), mins = minutes % 60;
  return hours ? hours + 'h' + (mins ? ' ' + mins + 'm' : '') : mins + 'm';
}
function dateText(date, options) { return date.toLocaleDateString(undefined, options || { month: 'short', day: 'numeric', year: 'numeric' }); }
function button(text, action, style = 'btn-secondary', glyph = '', extra = '') {
  return '<button type="button" class="btn ' + style + '" data-action="' + action + '" ' + extra + '>' + (glyph ? icon(glyph, 17) : '') + esc(text) + '</button>';
}
function field(label, id, value, type = 'text', attrs = '') {
  return '<div class="field"><label for="' + id + '">' + esc(label) + '</label><input id="' + id + '" name="' + id + '" type="' + type + '" value="' + esc(value) + '" ' + attrs + '></div>';
}
function noteField(id, value, placeholder = '') {
  return '<div class="field"><label for="' + id + '">Notes</label><textarea id="' + id + '" name="' + id + '" maxlength="12000" placeholder="' + esc(placeholder) + '">' + esc(value) + '</textarea></div>';
}
function beep() {
  if (!state.settings.sound) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = ctx.createOscillator(), gain = ctx.createGain();
    oscillator.frequency.value = 660;
    gain.gain.setValueAtTime(0.07, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    oscillator.connect(gain); gain.connect(ctx.destination);
    oscillator.start(); oscillator.stop(ctx.currentTime + 0.5);
    oscillator.onended = () => ctx.close();
  } catch { /* Audio may be blocked until a user gesture. */ }
}
function settle() {
  if (!completeTimer(state, Date.now())) return false;
  persist(); beep();
  notify(state.timer.mode === 'focus' ? 'Break complete. Ready to focus.' : 'Focus session saved. Your break is ready.');
  return true;
}
function sidebar() {
  const navIcons = { focus: 'timer', items: 'board', calendar: 'calendar', journal: 'book', habits: 'habits' };
  const mobileLabels = { focus: 'Focus', items: 'Board', calendar: 'Calendar', journal: 'Journal', habits: 'Habits' };
  return '<aside class="sidebar"><div class="brand"><div class="brand-icon">' + icon('timer', 26) + '</div><div><div class="brand-name">Focuswell</div><div class="brand-caption">Study workspace</div></div></div>' +
    '<div><div class="nav-label">Workspace</div><nav class="nav" aria-label="Main navigation">' +
    Object.keys(labels).map(p => '<button class="nav-button" data-page="' + p + '" ' + (page === p ? 'aria-current="page"' : '') + '>' + icon(navIcons[p]) + '<span class="nav-full">' + labels[p] + '</span><span class="nav-short">' + mobileLabels[p] + '</span></button>').join('') +
    '</nav></div><div class="side-bottom"><div class="goal-card"><div class="overline">Daily goal</div><div class="goal-value" id="sideGoal"></div><div class="track"><span id="sideTrack"></span></div><div class="small" id="sideCaption"></div></div>' +
    '<button class="settings-button" data-action="settings" aria-label="Settings">' + icon('settings') + '<span>Settings</span></button></div></aside>';
}
function heading(kicker, title, subtitle, action = '') {
  return '<div class="page-heading"><div><div class="overline">' + esc(kicker) + '</div><h1>' + esc(title) + '</h1><p class="subtitle">' + esc(subtitle) + '</p></div>' + action + '</div>';
}
function timerCard() {
  const modes = { focus: 'Focus', short: 'Short break', long: 'Long break' };
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const a = i * Math.PI / 30, r = i % 5 === 0 ? 139 : 141;
    return '<line x1="' + (150 + Math.sin(a) * r) + '" y1="' + (150 - Math.cos(a) * r) +
      '" x2="' + (150 + Math.sin(a) * 145) + '" y2="' + (150 - Math.cos(a) * 145) +
      '" stroke="#91a8c4" stroke-opacity="' + (i % 5 === 0 ? '.75' : '.35') + '" stroke-width="' + (i % 5 === 0 ? 1.5 : 1) + '" stroke-linecap="round"/>';
  }).join('');
  return '<div class="card timer-card"><div class="segmented" aria-label="Timer mode">' +
    MODES.map(m => '<button data-mode="' + m + '" aria-pressed="' + (state.timer.mode === m) + '">' + modes[m] + '</button>').join('') +
    '</div><div class="dial"><svg viewBox="0 0 300 300" aria-hidden="true"><defs><linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="100%"><stop stop-color="#74bbff"/><stop offset="1" stop-color="#285be8"/></linearGradient></defs>' +
    '<circle cx="150" cy="150" r="137" fill="none" stroke="#d9e4f3" stroke-width="1"/>' + ticks +
    '<circle cx="150" cy="150" r="123" fill="#ffffff" fill-opacity=".64" stroke="#dce6f4" stroke-width="10"/>' +
    '<circle id="ring" cx="150" cy="150" r="123" fill="none" stroke="url(#ringGradient)" stroke-width="10" stroke-linecap="round" stroke-dasharray="772.83"/></svg>' +
    '<div class="dial-center"><span class="dial-label" id="modeLabel"></span><span class="time" id="time" role="timer"></span><span class="dial-state" id="timerStatus"></span></div></div>' +
    '<div class="actions"><button class="btn btn-primary" id="toggle" data-action="toggle"></button>' + button('Reset', 'reset', 'btn-secondary', 'reset') +
    '<button class="btn btn-secondary" id="finish" data-action="finish">' + icon('check', 17) + 'Save session</button></div>' +
    '<p class="timer-hint">Press Space to start or pause</p></div>';
}
function focusPage() {
  return heading('Study workspace', 'Focus studio', 'A little focus goes a long way.') +
    '<div class="dashboard">' + timerCard() + '<div class="right-stack">' +
    '<div class="card details-card"><div class="card-heading"><h2>Session notes</h2><span class="badge">Auto saved</span></div>' +
    field('Study label', 'subject', state.subject, 'text', 'maxlength="120" placeholder="e.g. Calculus" autocomplete="off"') +
    noteField('notes', state.notes, 'Key ideas, questions, or next steps…') + '</div>' +
    '<div class="card progress-card"><div class="card-heading"><h2>Today’s focus</h2>' + icon('target', 21) + '</div>' +
    '<div class="stat-line"><span class="stat-value" id="todayTotal"></span><span class="small" id="goalPercent"></span></div>' +
    '<div class="track"><span id="todayTrack"></span></div><div class="small" id="goalDetail"></div></div></div></div>' +
    '<div class="section"><div class="section-heading"><h2>Recent sessions</h2>' + button('Open journal', 'journal', 'btn-quiet', 'chevron') + '</div>' +
    '<div class="card" id="recentList"></div></div>';
}
function calendarPage() {
  return heading('Study history', 'Calendar', 'Explore your focused time, day by day.') +
    '<div class="card panel"><div class="calendar-head"><h2 id="monthTitle"></h2><div class="inline-actions">' +
    button('‹', 'prev', 'btn-secondary', '', 'aria-label="Previous month"') + button('Today', 'today') +
    button('›', 'next', 'btn-secondary', '', 'aria-label="Next month"') + '</div></div><div class="small" id="monthTotal"></div>' +
    '<div id="calendarGrid" class="calendar-grid"></div></div><div class="section"><div class="section-heading"><h2 id="selectedTitle"></h2></div><div class="card" id="dayList"></div></div>';
}
function journalPage() {
  return heading('Study history', 'Study journal', 'Review focused sessions and notes by topic.', button('Add session', 'add', 'btn-primary', 'plus')) +
    '<div class="field search-field"><label for="search">Search topics and notes</label><input id="search" type="search" placeholder="Search topics or notes…" value="' + esc(query) + '"></div><div id="journalList"></div>';
}
const stages = ['New', 'In progress', 'Done'];
let boardView = 'days', boardDay = keyFor(new Date()), progressDay = keyFor(new Date()), progressEnd = progressDay;
function moveItem(item, status) {
  if (item.status === status) return;
  logBoardActivity(state, item, 'moved', item.status, status);
  item.status = status;
}
function boardTabs() {
  return '<div class="board-tabs" aria-label="Study board view">' +
    ['days', 'board', 'progress'].map(v => '<button data-action="board-view" data-view="' + v + '" aria-pressed="' + (boardView === v) + '">' +
      (v === 'days' ? 'By day' : v === 'board' ? 'Board' : 'Progress') + '</button>').join('') + '</div>';
}
function itemsPage() {
  if (boardView === 'progress') return progressPage();
  if (boardView === 'days') return heading('Study workspace', 'Study board', 'Review study items and notes by day.',
    button('Add item', 'item-add', 'btn-primary', 'plus')) + boardTabs() +
    boardDaysContent(state, boardDay, { esc, dateText, button, compact });
  const parents = state.items.filter(i => !i.parentId);
  const card = item => {
    const children = state.items.filter(i => i.parentId === item.id);
    const done = children.filter(i => i.status === 'Done').length;
    return '<article class="card study-item" draggable="true" data-card-id="' + item.id + '">' +
      '<div class="card-meta"><span class="issue-key">FW-' + item.id.slice(0, 4).toUpperCase() + '</span><span class="drag-grip" aria-hidden="true">⠿</span></div>' +
      '<div class="card-heading"><h3>' + esc(item.title) + '</h3></div>' +
      (item.notes ? '<p class="small">' + esc(item.notes) + '</p>' : '') +
      (children.length ? '<div class="small item-progress">' + done + ' of ' + children.length + ' subtasks done</div><div class="track"><span style="width:' + (done / children.length * 100) + '%"></span></div>' : '') +
      children.map(c => '<div class="subtask"><button class="sub-toggle" data-action="sub-toggle" data-id="' + c.id + '" aria-label="Toggle ' + esc(c.title) + '">' + (c.status === 'Done' ? icon('check', 16) : '○') + '</button><span>' + esc(c.title) + '</span>' +
        button('Edit', 'item-edit', 'btn-quiet', '', 'data-id="' + c.id + '"') + '</div>').join('') +
      '<div class="card-footer"><div class="item-controls"><label class="sr-only" for="status-' + item.id + '">Move to status</label><select id="status-' + item.id + '" data-status="' + item.id + '">' +
      stages.map(s => '<option ' + (item.status === s ? 'selected' : '') + '>' + s + '</option>').join('') + '</select></div>' +
      '<div class="inline-actions item-actions">' + button('Focus', 'item-focus', 'btn-quiet', 'play', 'data-id="' + item.id + '"') +
      button('Subtask', 'item-add', 'btn-quiet', 'plus', 'data-id="' + item.id + '"') +
      button('Edit', 'item-edit', 'btn-quiet', '', 'data-id="' + item.id + '"') + '</div></div></article>';
  };
  const completed = parents.filter(i => i.status === 'Done').length;
  const percent = parents.length ? Math.round(completed / parents.length * 100) : 0;
  const emptyCopy = ['Capture your next study topic', 'Move a card here when you start', 'Completed topics will appear here'];
  const illustration = '<svg class="empty-art" viewBox="0 0 112 82" aria-hidden="true"><rect x="25" y="10" width="64" height="49" rx="9" transform="rotate(-9 25 10)" fill="var(--chip)" stroke="var(--accent)" stroke-opacity=".25"/><rect x="28" y="19" width="65" height="48" rx="9" fill="white" stroke="var(--accent)" stroke-opacity=".35"/><rect x="37" y="28" width="13" height="13" rx="4" fill="var(--chip)"/><path d="M55 32h25M55 38h17M38 49h41M38 55h28" stroke="var(--accent)" stroke-opacity=".42" stroke-width="3" stroke-linecap="round"/><circle cx="88" cy="61" r="10" fill="var(--accent)"/><path d="M84 61h8m-4-4v8" stroke="white" stroke-width="1.6" stroke-linecap="round"/></svg>';
  return heading('Study workspace', 'Study board', 'Move study items through your workflow.', button('Add item', 'item-add', 'btn-primary', 'plus')) +
    boardTabs() +
    '<div class="board-overview"><div class="overview-icon">' + icon('board', 21) + '</div><div class="overview-copy"><strong>Board overview</strong><span>' + parents.length + ' study ' + (parents.length === 1 ? 'item' : 'items') + ' in your workspace</span></div>' +
    '<div class="overview-progress"><div><span>Completion</span><strong>' + percent + '%</strong></div><div class="track"><span style="width:' + percent + '%"></span></div></div></div>' +
    '<div class="board-summary"><div><strong>' + icon('board', 17) + ' Board view</strong></div><span>Drag cards to update status</span></div>' +
    '<div class="planner">' + stages.map((stage, index) => {
      const group = parents.filter(i => i.status === stage);
      return '<section class="planner-column stage-' + index + '" data-stage="' + stage + '"><div class="section-heading"><div class="stage-heading"><i class="stage-dot"></i><h2>' + stage + '</h2><span class="stage-count">' + group.length + '</span></div>' +
        '<button class="column-add" data-action="column-add" data-stage-name="' + stage + '" aria-label="Add item to ' + stage + '">' + icon('plus', 18) + '</button></div>' +
        (group.length ? group.map(card).join('') : '<div class="planner-empty">' + illustration + '<strong>Nothing here yet</strong><span>' + emptyCopy[index] + '</span></div>') +
        '<button class="column-add-row" data-action="column-add" data-stage-name="' + stage + '">' + icon('plus', 16) + ' Add item</button></section>';
    }).join('') + '</div>';
}
function progressPage() {
  const parents = state.items.filter(i => !i.parentId), subtasks = state.items.filter(i => i.parentId);
  const completed = parents.filter(i => i.status === 'Done').length;
  const subDone = subtasks.filter(i => i.status === 'Done').length;
  const percent = parents.length ? Math.round(completed / parents.length * 100) : 0;
  const activity = state.activity || [];
  const dayActivity = activity.filter(a => a.day === progressDay);
  const completedToday = dayActivity.filter(a => a.to === 'Done' && (a.action === 'moved' || a.action === 'created')).length;
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = dateFor(progressEnd); d.setDate(d.getDate() - (6 - i));
    const key = keyFor(d), events = activity.filter(a => a.day === key);
    return { key, count: events.length, done: events.filter(a => a.to === 'Done' && (a.action === 'moved' || a.action === 'created')).length };
  });
  const max = Math.max(1, ...week.map(d => d.count));
  const today = keyFor(new Date());
  const stat = (label, value, detail) => '<div class="card progress-metric"><span>' + label + '</span><strong>' + value + '</strong><small>' + detail + '</small></div>';
  const activityText = a => a.action === 'moved' ? 'Moved from ' + a.from + ' to ' + a.to :
    a.action === 'created' ? 'Created · ' + a.to : a.action === 'deleted' ? 'Deleted' : 'Updated';
  return heading('Study workspace', 'Study board', 'Review your daily activity and overall progress.', button('Add item', 'item-add', 'btn-primary', 'plus')) +
    boardTabs() +
    '<div class="progress-metrics">' + stat('Overall completion', percent + '%', completed + ' of ' + parents.length + ' study items') +
    stat('In progress', parents.filter(i => i.status === 'In progress').length, 'Study items underway') +
    stat('Subtasks completed', subDone + ' / ' + subtasks.length, 'Across all study items') +
    stat('Daily completions', completedToday, progressDay === today ? 'Today' : esc(progressDay)) + '</div>' +
    '<div class="card progress-panel"><div class="section-heading"><div><h2>Daily activity</h2><p class="small">Board changes over seven days</p></div>' +
    '<label class="date-picker">Week ending <input type="date" id="progressDate" value="' + esc(progressEnd) + '" max="' + today + '"></label></div>' +
    '<div class="activity-chart">' + week.map(d => '<button class="chart-day' + (d.key === progressDay ? ' selected' : '') + '" data-action="progress-day" data-day-key="' + d.key + '" aria-label="' + d.key + ', ' + d.count + ' changes, ' + d.done + ' completions">' +
      '<span class="chart-count">' + d.count + '</span><span class="chart-track"><span style="height:' + Math.max(d.count ? 5 : 0, d.count / max * 100) + '%"><i style="height:' + (d.count ? d.done / d.count * 100 : 0) + '%"></i></span></span>' +
      '<span>' + esc(dateText(dateFor(d.key), { weekday: 'short' })) + '</span></button>').join('') + '</div>' +
    '<div class="chart-legend"><span><i></i> Board changes</span><span><i></i> Completions</span></div></div>' +
    '<div class="section"><div class="section-heading"><h2>Activity log</h2><span class="small">' + esc(dateText(dateFor(progressDay))) + '</span></div>' +
    '<div class="card">' + (dayActivity.length ? dayActivity.map(a => '<div class="list-row"><div class="row-body"><div class="row-title">' + esc(a.title) + '</div><div class="small">' + esc(activityText(a)) + ' · ' + esc(a.kind === 'subtask' ? 'Subtask' : 'Study item') + '</div></div><span class="small">' +
      esc(new Date(a.time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })) + '</span></div>').join('') :
      '<div class="empty">No recorded board changes for this day. Activity is recorded from this update onward.</div>') + '</div></div>';
}
function editItem(id, parentId, initialStatus = 'New') {
  const item = state.items.find(i => i.id === id);
  const content = field(parentId || item?.parentId ? 'Subtask name' : 'Study item name', 'itemTitle', item?.title || '', 'text', 'maxlength="120" required') +
    '<div class="field"><label for="itemStatus">Status</label><select id="itemStatus" name="itemStatus">' +
    stages.map(s => '<option ' + ((item?.status || initialStatus) === s ? 'selected' : '') + '>' + s + '</option>').join('') + '</select></div>' +
    noteField('itemNotes', item?.notes || '', 'Optional details');
  modal(item ? 'Edit study item' : parentId ? 'Add subtask' : 'Add study item', content, { label: 'Save item' }, form => {
    const title = String(form.get('itemTitle')).trim();
    if (!title) throw new Error('Enter an item name.');
    const updated = { id: item?.id || crypto.randomUUID(), parentId: item?.parentId || parentId || null,
      title, status: String(form.get('itemStatus')), notes: String(form.get('itemNotes')) };
    if (item) {
      moveItem(item, updated.status);
      if (item.title !== updated.title || item.notes !== updated.notes) logBoardActivity(state, updated, 'updated');
      state.items = state.items.map(i => i.id === id ? updated : i);
    } else {
      state.items.push(updated);
      logBoardActivity(state, updated, 'created', '', updated.status);
    }
  });
  if (item) {
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'btn btn-danger'; del.textContent = 'Delete item';
    dialog.querySelector('.actions').prepend(del);
    del.onclick = () => confirm('Delete study item?', 'This also removes its subtasks.', 'Delete item', () => {
      state.items.filter(i => i.id === id || i.parentId === id).forEach(i => logBoardActivity(state, i, 'deleted'));
      state.items = state.items.filter(i => i.id !== id && i.parentId !== id);
    }, true);
  }
}
function editHabit(id) {
  const habit = (state.habits || []).find(h => h.id === id);
  const content = field('Habit name', 'habitTitle', habit?.title || '', 'text', 'maxlength="120" required') +
    '<div class="field"><label for="habitColor">Color</label><select id="habitColor" name="habitColor">' +
    HABIT_COLORS.map(color => '<option value="' + color + '"' + ((habit?.color || 'blue') === color ? ' selected' : '') + '>' +
      color[0].toUpperCase() + color.slice(1) + '</option>').join('') + '</select></div>' +
    '<div class="field"><label for="habitNotes">Description</label><textarea id="habitNotes" name="habitNotes" maxlength="500" placeholder="Optional details">' +
    esc(habit?.notes || '') + '</textarea></div>';
  modal(habit ? 'Edit habit' : 'Add habit', content, { label: 'Save habit' }, form => {
    const title = String(form.get('habitTitle')).trim(), color = String(form.get('habitColor'));
    if (!title || !HABIT_COLORS.includes(color)) throw new Error('Enter a habit name and choose a color.');
    state.habits ||= [];
    if (!habit && state.habits.length >= 200) throw new Error('Your tracker can hold up to 200 habits.');
    const updated = { id: habit?.id || crypto.randomUUID(), title, color, notes: String(form.get('habitNotes')).trim(), checks: habit?.checks || [] };
    if (habit) state.habits = state.habits.map(h => h.id === id ? updated : h);
    else state.habits.push(updated);
  });
  if (habit) {
    const remove = document.createElement('button');
    remove.type = 'button'; remove.className = 'btn btn-danger'; remove.textContent = 'Delete habit';
    dialog.querySelector('.actions').prepend(remove);
    remove.onclick = () => confirm('Delete habit?', 'This permanently removes the habit and its completion history.', 'Delete habit', () => {
      state.habits = state.habits.filter(h => h.id !== id);
    }, true);
  }
}
function render() {
  checklistObserver?.disconnect();
  if (checklistFrame) { cancelAnimationFrame(checklistFrame); checklistFrame = null; }
  $('app').innerHTML = '<div class="app-shell">' + sidebar() + '<main class="main page-' + page + '" id="main" tabindex="-1">' +
    '<div class="topbar"><div class="breadcrumb">Workspace ' + icon('chevron', 13) + '<strong>' + labels[page] + '</strong></div>' +
    '<div class="topbar-tools"><span class="top-date">' + esc(dateText(new Date(), { weekday: 'short', month: 'short', day: 'numeric' })) + '</span>' +
    '<button class="local-pill" data-action="save-status" title="Review save status"><i class="status-dot"></i><span id="storageBadge">Database saved</span></button></div></div>' +
    motivationCard() +
    (page === 'focus' ? focusPage() : page === 'items' ? itemsPage() : page === 'calendar' ? calendarPage() :
      page === 'habits' ? habitPage(state, habitView, habitDate, { end: checklistEnd, size: checklistSize }, { esc, heading, button, icon, dateText }) : journalPage()) + '</main></div>';
  if (page === 'focus') {
    $('subject').addEventListener('input', e => { state.subject = e.target.value; persist(); });
    $('notes').addEventListener('input', e => { state.notes = e.target.value; persist(); });
    renderList('recentList', state.entries.slice(0, 4));
  }
  if (page === 'journal') {
    $('search').addEventListener('input', e => {
      query = e.target.value; journalTopic = null; journalDetailOpen = false; renderJournal();
    });
    renderJournal();
  }
  if (page === 'calendar') renderCalendar();
  if (page === 'habits') {
    const section = document.querySelector('.habit-checklist');
    if (section) {
      checklistObserver ||= new ResizeObserver(() => {
        if (checklistFrame) return;
        checklistFrame = requestAnimationFrame(() => {
          checklistFrame = null;
          const current = document.querySelector('.habit-checklist');
          if (!current || page !== 'habits') return;
          const styles = getComputedStyle(current);
          const nameWidth = parseFloat(styles.getPropertyValue('--habit-name-width'));
          const cellWidth = parseFloat(styles.getPropertyValue('--habit-cell-width'));
          const size = Math.max(1, Math.floor((current.clientWidth - nameWidth - 2) / cellWidth));
          if (size === checklistSize) return;
          const focused = document.activeElement;
          const habit = focused?.dataset.habit, day = focused?.dataset.checkDay;
          checklistSize = size; render();
          if (habit && day) document.querySelector('input[data-habit="' + habit + '"][data-check-day="' + day + '"]')?.focus({ preventScroll: true });
        });
      });
      checklistObserver.observe(section);
    }
  }
  updateLive();
  updateStorageBadge();
}
function updateLive() {
  if (!$('sideGoal')) return;
  const now = Date.now(), today = keyFor(new Date(now));
  const live = state.timer.mode === 'focus' ? (portions(activeSegments(state.timer, now))[today] || 0) : 0;
  const total = (dailyTotals(state.entries)[today] || 0) + live;
  const goal = state.settings.goal * 60000, pct = Math.round(total / goal * 100);
  $('sideGoal').textContent = compact(total) + ' / ' + compact(goal);
  $('sideCaption').textContent = pct >= 100 ? 'Daily goal reached' : pct + '% of daily goal';
  $('sideTrack').style.width = Math.min(100, pct) + '%';
  if (page !== 'focus') return;
  const timer = state.timer, rem = remaining(timer, now), running = timer.end !== null;
  $('time').textContent = formatTime(rem);
  $('modeLabel').textContent = timer.mode === 'focus' ? 'Focus session' : timer.mode === 'short' ? 'Short break' : 'Long break';
  $('timerStatus').textContent = running ? 'In progress' : timer.segments.length ? 'Paused' : 'Ready to start';
  $('ring').setAttribute('stroke-dashoffset', String(772.83 * (1 - rem / (state.settings[timer.mode] * 60000))));
  $('toggle').innerHTML = icon(running ? 'pause' : 'play', 17) + (running ? 'Pause' : timer.segments.length ? 'Resume' : 'Start timer');
  $('finish').hidden = timer.mode !== 'focus' || segmentTime(activeSegments(timer, now)) < 1000;
  $('todayTotal').textContent = compact(total);
  $('goalPercent').textContent = pct + '% of goal';
  $('todayTrack').style.width = Math.min(100, pct) + '%';
  $('goalDetail').textContent = 'Daily goal · ' + compact(goal);
  document.title = running ? formatTime(rem) + ' · Focuswell' : 'Focuswell — Study workspace';
}
function renderList(id, entries, day) {
  const box = $(id);
  if (!box) return;
  box.innerHTML = entries.length ? entries.map(e => {
    const ms = day ? portions(e.segments)[day] || 0 : e.duration;
    const note = e.notes ? ' · ' + e.notes.replace(/\s+/g, ' ').slice(0, 100) : '';
    return '<div class="list-row"><div class="row-body"><div class="row-title">' + esc(e.subject) + '</div><div class="small">' + esc(dateText(dateFor(e.day)) + note) + '</div></div>' +
      '<div class="row-actions"><span class="duration">' + compact(ms) + '</span>' +
      button('Edit', 'edit', 'btn-quiet', '', 'data-id="' + esc(e.id) + '"') +
      button('Delete', 'delete', 'btn-quiet', '', 'data-id="' + esc(e.id) + '"') + '</div></div>';
  }).join('') : '<div class="empty">No sessions yet. Your saved focus sessions will appear here.</div>';
}
function renderJournal() {
  const container = $('journalList');
  if (!container) return;
  const result = journalContent(state.entries, query, journalTopic, journalDetailOpen, { esc, dateText, compact, button });
  journalTopic = result.selected;
  container.innerHTML = result.html;
}
function renderCalendar() {
  const y = month.getFullYear(), m = month.getMonth(), first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate();
  const totals = dailyTotals(state.entries);
  $('monthTitle').textContent = dateText(first, { month: 'long', year: 'numeric' });
  let total = 0, html = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => '<div class="weekday">' + d + '</div>').join('');
  for (let i = 0; i < first.getDay(); i++) html += '<div class="day blank"></div>';
  for (let d = 1; d <= days; d++) {
    const key = keyFor(new Date(y, m, d)), ms = totals[key] || 0;
    total += ms;
    html += '<button class="day' + (ms ? ' has' : '') + (key === selected ? ' selected' : '') + (key === keyFor(new Date()) ? ' today' : '') +
      '" data-day="' + key + '" aria-pressed="' + (key === selected) + '" aria-label="' + key + ', ' + compact(ms) + ' focused"><span class="day-num">' + d +
      '</span><small>' + (ms ? compact(ms) : '—') + '</small></button>';
  }
  $('monthTotal').textContent = compact(total) + ' focused this month';
  $('calendarGrid').innerHTML = html;
  $('selectedTitle').textContent = dateText(dateFor(selected), { weekday: 'long', month: 'short', day: 'numeric' });
  renderList('dayList', state.entries.filter(e => portions(e.segments)[selected] > 0), selected);
}
const dialog = $('dialog');
function modal(title, content, actions, onSubmit) {
  if (dialog.open) dialog.close();
  dialog.innerHTML = '<form id="modalForm"><h2 id="dialog-title">' + esc(title) + '</h2>' + content +
    '<div class="error" id="formError" role="alert" hidden></div><div class="actions">' +
    '<button type="button" class="btn btn-secondary" data-close>Cancel</button>' +
    '<button type="submit" class="btn ' + (actions.danger ? 'btn-danger' : 'btn-primary') + '">' + esc(actions.label) + '</button></div></form>';
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  $('modalForm').onsubmit = e => {
    e.preventDefault();
    try {
      onSubmit(new FormData(e.target));
      dialog.close(); persist(); render();
    } catch (error) {
      $('formError').textContent = error.message || 'Something went wrong.';
      $('formError').hidden = false;
    }
  };
  dialog.showModal();
}
function confirm(title, copy, label, fn, danger = false) {
  modal(title, '<p class="dialog-copy">' + esc(copy) + '</p>', { label, danger }, fn);
}
function switchMode(mode) {
  if (state.timer.mode === mode || !MODES.includes(mode)) return;
  const change = () => {
    finishTimer(state, Date.now(), true);
    state.timer = newTimer(mode, state.settings);
  };
  if (segmentTime(activeSegments(state.timer, Date.now())) >= 1000) {
    confirm('Switch timer?', state.timer.mode === 'focus' ? 'Your current focus time will be saved.' : 'Your current break will end.', 'Switch', change);
  } else { change(); persist(); render(); }
}
function resetTimer() {
  if (segmentTime(activeSegments(state.timer, Date.now())) < 1000) {
    finishTimer(state, Date.now(), false); persist(); render(); return;
  }
  confirm('Reset timer?', state.timer.mode === 'focus' ? 'Your current focus time will be discarded. Save the session first if you want to keep it.' : 'The current break will be reset.', 'Reset timer', () => finishTimer(state, Date.now(), false), true);
}
function saveSession() {
  if (state.timer.mode !== 'focus' || segmentTime(activeSegments(state.timer, Date.now())) < 1000) return;
  finishTimer(state, Date.now(), true);
  state.timer = newTimer(state.cycle === 0 ? 'long' : 'short', state.settings);
  persist(); render(); notify('Focus session saved.');
}
function editEntry(id) {
  const entry = state.entries.find(e => e.id === id);
  const day = entry?.day || keyFor(new Date());
  const minutes = entry ? Math.max(1, Math.round(entry.duration / 60000)) : 25;
  const content = field('Study label', 'entrySubject', entry?.subject || '', 'text', 'maxlength="120" required') +
    '<div class="field-grid">' + field('Date', 'entryDay', day, 'date', 'required') +
    field('Minutes focused', 'entryMinutes', minutes, 'number', 'min="1" max="1440" step="1" required') + '</div>' + noteField('entryNotes', entry?.notes || '');
  modal(entry ? 'Edit session' : 'Add session', content, { label: 'Save session' }, form => {
    const subject = String(form.get('entrySubject')).trim(), day = String(form.get('entryDay'));
    const mins = Number(form.get('entryMinutes')), notes = String(form.get('entryNotes'));
    if (!subject || !/^\d{4}-\d{2}-\d{2}$/.test(day) || keyFor(dateFor(day)) !== day || !Number.isInteger(mins) || mins < 1 || mins > 1440) throw new Error('Enter a valid label, date and duration.');
    const unchanged = entry && entry.day === day && Math.max(1, Math.round(entry.duration / 60000)) === mins;
    const start = new Date(day + 'T00:00:00').getTime();
    const updated = {
      id: entry?.id || crypto.randomUUID(), subject, notes, day,
      duration: unchanged ? entry.duration : mins * 60000,
      segments: unchanged ? entry.segments : [{ start, end: start + mins * 60000 }],
      manual: unchanged ? entry.manual : true
    };
    if (entry) state.entries = state.entries.map(e => e.id === id ? updated : e);
    else state.entries.unshift(updated);
    notify('Session saved.');
  });
}
function exportBackup() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'focuswell-' + keyFor(new Date()) + '.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function settings() {
  const s = state.settings;
  let legacy = null;
  try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) legacy = importBackup(JSON.parse(raw)); } catch { /* No usable browser backup. */ }
  const content = '<div class="field-grid">' +
    field('Focus minutes', 'focusMinutes', s.focus, 'number', 'min="1" max="180" required') +
    field('Short break', 'shortMinutes', s.short, 'number', 'min="1" max="180" required') +
    field('Long break', 'longMinutes', s.long, 'number', 'min="1" max="180" required') +
    field('Daily goal (minutes)', 'goalMinutes', s.goal, 'number', 'min="1" max="1440" required') + '</div>' +
    '<label class="check"><input type="checkbox" name="sound" ' + (s.sound ? 'checked' : '') + '> Play a sound when the timer ends</label>' +
    '<div class="dialog-tools"><h3>Workspace data</h3><p class="dialog-copy">Your account workspace is saved in SQLite. Export a backup for your records.</p>' +
    '<div class="inline-actions" style="margin-top:12px"><button type="button" class="btn btn-secondary" id="exportBtn">Export backup</button>' +
    '<button type="button" class="btn btn-secondary" id="importBtn">Import backup</button><button type="button" class="btn btn-secondary" id="claimBtn">Import shared workspace</button><button type="button" class="btn btn-secondary" id="logoutBtn">Sign out</button>' +
    (legacy ? '<button type="button" class="btn btn-secondary" id="legacyBtn">Import old browser data</button>' : '') +
    '<input id="backupFile" type="file" accept=".json,application/json" hidden></div></div>';
  modal('Workspace settings', content, { label: 'Save settings' }, form => {
    const next = { focus: Number(form.get('focusMinutes')), short: Number(form.get('shortMinutes')), long: Number(form.get('longMinutes')), goal: Number(form.get('goalMinutes')), sound: form.has('sound') };
    const changed = MODES.some(m => next[m] !== s[m]);
    if (changed && (state.timer.end !== null || state.timer.segments.length)) throw new Error('Finish or reset the current timer before changing its duration.');
    state.settings = next;
    if (changed) state.timer = newTimer(state.timer.mode, next);
    notify('Settings saved.');
  });
  $('exportBtn').onclick = exportBackup;
  $('claimBtn').onclick = () => {
    if (pending || saving || conflict || revision !== 0) { notify('Import requires an unused account workspace.'); return; }
    modal('Import shared workspace', '<p class="dialog-copy">Enter the previous shared workspace password to copy its data into this account.</p>' +
      field('Previous workspace password', 'legacyPassword', '', 'password', 'required autocomplete="current-password"'), { label: 'Import workspace' }, () => {});
    $('modalForm').onsubmit = async e => {
      e.preventDefault();
      try {
        const r = await fetch('/api/workspace', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accountId, action: 'claim-legacy', password: $('legacyPassword').value }) });
        const result = await r.json();
        if (!r.ok) throw new Error(result.error);
        state = importBackup(result.state); state.items ||= []; revision = result.revision;
        dialog.close(); render(); notify('Shared workspace imported.');
      } catch (error) { $('formError').textContent = error.message; $('formError').hidden = false; }
    };
  };
  if (legacy) $('legacyBtn').onclick = () => confirm('Import browser data?', 'This replaces the current database workspace. Export a backup first if you need to keep it.', 'Import data', () => {
    state = legacy; state.items ||= []; completeTimer(state, Date.now()); notify('Browser data imported.');
  }, true);
  $('logoutBtn').onclick = async () => {
    if (pending || saving || conflict) { notify('Resolve pending saves before signing out.'); return; }
    await fetch('/api/session', { method: 'DELETE' });
    dialog.close(); loaded = false; accountId = null; state = freshState(); loginScreen();
  };
  $('importBtn').onclick = () => $('backupFile').click();
  $('backupFile').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 25000000) throw new Error('Backup is too large.');
      const restored = importBackup(JSON.parse(await file.text()));
      confirm('Restore backup?', 'This will replace the current workspace and timer with the backup.', 'Restore backup', () => {
        state = restored; state.items ||= []; completeTimer(state, Date.now()); notify('Backup restored.');
      }, true);
    } catch (error) {
      $('formError').textContent = error.message || 'Invalid backup.';
      $('formError').hidden = false;
    }
  };
}
function navigate(next) {
  if (!Object.hasOwn(labels, next)) return;
  page = next; render();
}
document.addEventListener('click', e => {
  const target = e.target.closest('button');
  if (!target || dialog.contains(target)) return;
  if (target.dataset.page) { navigate(target.dataset.page); return; }
  if (target.dataset.mode) { switchMode(target.dataset.mode); return; }
  if (target.dataset.day) { selected = target.dataset.day; renderCalendar(); return; }
  const action = target.dataset.action;
  if (!action) return;
  if (action === 'board-view') {
    if (['days', 'board', 'progress'].includes(target.dataset.view)) { boardView = target.dataset.view; render(); }
  } else if (['board-day-prev', 'board-day-next', 'board-day-today', 'board-day-select'].includes(action)) {
    const today = keyFor(new Date());
    const next = action === 'board-day-today' ? today : action === 'board-day-select' ? target.dataset.dayKey :
      shiftBoardDay(boardDay, action === 'board-day-prev' ? -1 : 1);
    if (validDay(next) && next >= '1900-01-01' && next <= today) { boardDay = next; render(); }
  } else if (action === 'progress-day') {
    progressDay = target.dataset.dayKey; render();
  } else if (action === 'habit-add') editHabit();
  else if (action === 'habit-edit') editHabit(target.dataset.id);
  else if (action === 'habit-view') {
    if (['day', 'week', 'month'].includes(target.dataset.view)) { habitView = target.dataset.view; render(); }
  } else if (['habit-prev', 'habit-next', 'habit-today'].includes(action)) {
    const next = action === 'habit-today' ? keyFor(new Date()) : shiftHabitPeriod(habitDate, habitView, action === 'habit-prev' ? -1 : 1);
    if (validDay(next) && next >= '1900-01-01' && next <= keyFor(new Date())) { habitDate = next; render(); }
  } else if (['checklist-prev', 'checklist-next', 'checklist-today'].includes(action)) {
    const today = keyFor(new Date());
    const next = action === 'checklist-today' ? today :
      shiftHabitPeriod(checklistEnd, 'day', action === 'checklist-prev' ? -checklistSize : checklistSize);
    if (validDay(next) && next >= '1900-01-01') { checklistEnd = next > today ? today : next; render(); }
  } else if (action === 'save-status') {
    if (sessionExpired) showReauth();
    else if (conflict) showConflict();
    else if (pending) flush();
  } else if (action === 'column-add') editItem(null, null, target.dataset.stageName);
  else if (action === 'item-add') editItem(null, target.dataset.id);
  else if (action === 'item-edit') editItem(target.dataset.id);
  else if (action === 'sub-toggle') {
    const item = state.items.find(i => i.id === target.dataset.id);
    if (item) { moveItem(item, item.status === 'Done' ? 'New' : 'Done'); persist(); render(); }
  } else if (action === 'item-focus') {
    const item = state.items.find(i => i.id === target.dataset.id);
    if (!item) return;
    const start = () => {
      moveItem(item, 'In progress'); state.subject = item.title;
      state.timer = newTimer('focus', state.settings);
      startTimer(state.timer, Date.now()); page = 'focus'; persist(); render();
    };
    if (segmentTime(activeSegments(state.timer, Date.now())) >= 1000)
      confirm('Start this item?', 'Your current focus time will be saved before starting.', 'Start focus', () => { finishTimer(state, Date.now(), true); start(); });
    else start();
  } else if (action === 'toggle') {
    if (settle()) { render(); return; }
    if (state.timer.end === null) startTimer(state.timer, Date.now());
    else pauseTimer(state.timer, Date.now());
    persist(); updateLive();
  } else if (action === 'reset') resetTimer();
  else if (action === 'finish') saveSession();
  else if (action === 'settings') settings();
  else if (action === 'journal') navigate('journal');
  else if (action === 'journal-topic') {
    journalTopic = target.dataset.topic; journalDetailOpen = true; renderJournal();
    const topicButton = [...document.querySelectorAll('[data-action="journal-topic"]')].find(b => b.dataset.topic === journalTopic);
    if (topicButton?.getClientRects().length) topicButton.focus({ preventScroll: true });
    else { $('journalTopicHeading')?.focus(); $('journalTopicHeading')?.scrollIntoView({ block: 'start' }); }
  } else if (action === 'journal-back') {
    journalDetailOpen = false; renderJournal();
    [...document.querySelectorAll('[data-action="journal-topic"]')].find(b => b.dataset.topic === journalTopic)?.focus();
  } else if (action === 'journal-clear') {
    query = ''; journalTopic = null; journalDetailOpen = false; $('search').value = ''; renderJournal(); $('search').focus();
  }
  else if (action === 'add') editEntry();
  else if (action === 'edit') editEntry(target.dataset.id);
  else if (action === 'delete') {
    const id = target.dataset.id;
    confirm('Delete session?', 'This removes the session and its notes from this workspace.', 'Delete session', () => {
      state.entries = state.entries.filter(entry => entry.id !== id); notify('Session deleted.');
    }, true);
  } else if (action === 'prev' || action === 'next') {
    month = new Date(month.getFullYear(), month.getMonth() + (action === 'next' ? 1 : -1), 1);
    selected = keyFor(month); renderCalendar();
  } else if (action === 'today') {
    const d = new Date(); month = new Date(d.getFullYear(), d.getMonth(), 1); selected = keyFor(d); renderCalendar();
  }
});
document.addEventListener('keydown', e => {
  if (e.code !== 'Space' || e.repeat || dialog.open || page !== 'focus' || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(document.activeElement.tagName)) return;
  e.preventDefault(); $('toggle').click();
});
document.addEventListener('change', e => {
  if (e.target.id === 'boardDayDate') {
    if (validDay(e.target.value) && e.target.value >= '1900-01-01' && e.target.value <= keyFor(new Date())) {
      boardDay = e.target.value; render();
    }
    return;
  }
  if (e.target.id === 'habitChecklistDate') {
    if (validDay(e.target.value) && e.target.value >= '1900-01-01' && e.target.value <= keyFor(new Date())) {
      checklistEnd = e.target.value; render();
    }
    return;
  }
  if (e.target.id === 'habitDate') {
    if (validDay(e.target.value) && e.target.value >= '1900-01-01' && e.target.value <= keyFor(new Date())) {
      habitDate = e.target.value; render();
    }
    return;
  }
  if (e.target.dataset.habit) {
    const habit = (state.habits || []).find(h => h.id === e.target.dataset.habit), day = e.target.dataset.checkDay;
    if (!habit || !validDay(day) || day > keyFor(new Date())) return;
    if (e.target.checked && !habit.checks.includes(day)) habit.checks.push(day);
    else if (!e.target.checked) habit.checks = habit.checks.filter(d => d !== day);
    const selector = 'input[data-habit="' + habit.id + '"][data-check-day="' + day + '"]';
    persist(); render(); document.querySelector(selector)?.focus({ preventScroll: true });
    return;
  }
  if (e.target.id === 'progressDate') {
    const value = e.target.value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value) && keyFor(dateFor(value)) === value && value <= keyFor(new Date())) {
      progressDay = value; progressEnd = value; render();
    }
    return;
  }
  if (!e.target.dataset.status) return;
  const item = state.items.find(i => i.id === e.target.dataset.status);
  if (item && stages.includes(e.target.value)) { moveItem(item, e.target.value); persist(); render(); }
});
let draggedCard = null;
document.addEventListener('dragstart', e => {
  const card = e.target.closest('[data-card-id]');
  if (!card) return;
  draggedCard = card.dataset.cardId;
  e.dataTransfer.setData('text/plain', draggedCard);
  e.dataTransfer.effectAllowed = 'move';
  card.classList.add('dragging');
});
document.addEventListener('dragover', e => {
  const column = e.target.closest('.planner-column');
  if (!column || !draggedCard) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  document.querySelectorAll('.planner-column').forEach(c => c.classList.toggle('drop-target', c === column));
});
function clearDrag() {
  draggedCard = null;
  document.querySelectorAll('.drop-target,.dragging').forEach(el => el.classList.remove('drop-target', 'dragging'));
}
document.addEventListener('drop', e => {
  const column = e.target.closest('.planner-column');
  if (!column || !draggedCard) { clearDrag(); return; }
  e.preventDefault();
  const item = state.items.find(i => i.id === draggedCard && !i.parentId);
  const stage = column.dataset.stage;
  clearDrag();
  if (item && stages.includes(stage) && item.status !== stage) {
    moveItem(item, stage); persist(); render(); notify('Moved to ' + stage + '.');
  }
});
document.addEventListener('dragend', clearDrag);
document.addEventListener('visibilitychange', () => { if (loaded && !document.hidden) { if (settle()) render(); else updateLive(); } });
window.addEventListener('beforeunload', e => {
  if (pending || saving) { e.preventDefault(); e.returnValue = ''; }
});
function loginScreen(message = '', signup = false) {
  $('app').innerHTML = '<main class="login-wrap"><div class="card login-card"><div class="brand-icon">' + icon('timer', 26) + '</div>' +
    '<h1>' + (signup ? 'Create account' : 'Welcome back') + '</h1><p class="subtitle">' +
    (signup ? 'Create your private Focuswell workspace.' : 'Sign in to your Focuswell workspace.') + '</p><form id="loginForm">' +
    field('Email address', 'email', '', 'email', 'autocomplete="username" maxlength="254" required') +
    '<div class="password-field">' + field('Password', 'password', '', 'password', 'autocomplete="' + (signup ? 'new-password' : 'current-password') + '" minlength="12" maxlength="128" required') +
    '<button type="button" id="showPassword" class="password-toggle" aria-label="Show password">Show</button></div>' +
    (signup ? '<p class="small password-hint">Use at least 12 characters.</p>' : '') +
    '<p class="error" id="loginError">' + esc(message) + '</p><button class="btn btn-primary" type="submit">' + (signup ? 'Create account' : 'Sign in') + '</button></form>' +
    '<button class="auth-switch" id="authSwitch">' + (signup ? 'Already have an account? Sign in' : 'New to Focuswell? Create an account') + '</button>' +
    (message ? '<button class="auth-switch" id="retryConnection">Retry connection</button>' : '') + '</div></main>';
  if ($('retryConnection')) $('retryConnection').onclick = boot;
  $('authSwitch').onclick = () => loginScreen('', !signup);
  $('showPassword').onclick = () => {
    const visible = $('password').type === 'password';
    $('password').type = visible ? 'text' : 'password';
    $('showPassword').textContent = visible ? 'Hide' : 'Show';
    $('showPassword').setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  };
  $('loginForm').onsubmit = async e => {
    e.preventDefault();
    const submit = e.target.querySelector('[type=submit]');
    submit.disabled = true;
    try {
      const r = await fetch('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: signup ? 'signup' : 'login', email: $('email').value, password: $('password').value }) });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error || 'Could not sign in.');
      await boot();
    } catch (error) { if ($('loginError')) $('loginError').textContent = error.message; }
    finally { submit.disabled = false; }
  };
}
async function boot() {
  try {
    const response = await fetch('/api/workspace', { cache: 'no-store' });
    if (response.status === 401) { loginScreen(); return; }
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error || 'Workspace unavailable. Check server configuration.');
    }
    const result = await response.json();
    state = importBackup(result.state); state.items ||= [];
    revision = result.revision; accountId = result.accountId; loaded = true; storageOK = true;
    if (settle()) persist();
    render();
  } catch (error) {
    loginScreen(error.message);
  }
}
boot();
setInterval(() => {
  if (!loaded) return;
  if (settle()) render();
  else updateLive();
}, 500);
