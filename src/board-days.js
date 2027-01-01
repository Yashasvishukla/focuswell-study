import { dateFor, keyFor, validDay } from './core.js';

export function shiftBoardDay(key, amount) {
  const date = dateFor(key);
  date.setDate(date.getDate() + amount);
  return keyFor(date);
}

export function boardDaysContent(state, day, ui) {
  const { esc, dateText, button, compact } = ui;
  const today = keyFor(new Date()), activity = state.activity || [], items = state.items || [];
  const current = new Map(items.map(item => [item.id, item]));
  const snapshots = new Map(), titles = new Map(), daily = new Map();
  const chronological = [...activity].reverse().filter(a => validDay(a.day) && a.day <= day);
  for (const event of chronological) {
    titles.set(event.itemId, event.title);
    if (typeof event.notes === 'string') snapshots.set(event.itemId, event.notes);
    if (event.day === day) daily.set(event.itemId, event);
  }
  const normalize = title => title.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  const currentTitles = new Map();
  for (const item of items) {
    const key = normalize(item.title);
    if (!currentTitles.has(key)) currentTitles.set(key, []);
    currentTitles.get(key).push(item);
  }
  const studiedDays = [];
  for (const session of state.entries || []) {
    const matches = currentTitles.get(normalize(session.subject));
    if (matches?.length !== 1 || !validDay(session.day)) continue;
    studiedDays.push(session.day);
    if (session.day === day && !daily.has(matches[0].id)) {
      const item = matches[0];
      daily.set(item.id, { itemId: item.id, title: item.title, parentId: item.parentId,
        kind: item.parentId ? 'subtask' : 'item', action: 'studied', time: 0 });
    }
  }
  const dates = [...new Set([today, day, ...activity.map(a => a.day).filter(validDay), ...studiedDays])]
    .filter(d => d <= today).sort().reverse().slice(0, 7);
  if (!dates.includes(day)) dates.push(day);
  const datedIds = new Set(activity.map(a => a.itemId));
  const undated = day === today ? items.filter(i => !datedIds.has(i.id) && !daily.has(i.id)) : [];
  const titleIds = new Map(), focusNotes = new Map();
  for (const item of [...daily.values(), ...undated]) {
    const key = normalize(item.title), id = item.itemId || item.id;
    if (!titleIds.has(key)) titleIds.set(key, new Set());
    titleIds.get(key).add(id);
  }
  for (const session of state.entries || []) {
    if (session.day !== day || !session.notes.trim()) continue;
    const ids = titleIds.get(normalize(session.subject));
    if (!ids || ids.size !== 1) continue;
    const id = [...ids][0];
    if (!focusNotes.has(id)) focusNotes.set(id, []);
    focusNotes.get(id).push(session);
  }
  const noteBody = notes => {
    if (!notes) return '<p class="board-day-no-note">No notes recorded.</p>';
    if (notes.length <= 180) return '<p class="board-day-note">' + esc(notes) + '</p>';
    return '<details class="board-day-disclosure"><summary><span class="note-preview">' + esc(notes.slice(0, 180).trimEnd() + '…') +
      '</span><span class="note-expand"></span></summary><p class="board-day-note">' + esc(notes) + '</p></details>';
  };
  const card = (item, event = null, undated = false) => {
    const id = item?.id || event.itemId;
    const status = event?.action === 'deleted' ? 'Deleted' : event?.status || event?.to || (!event ? item?.status : '') || '';
    const hasSnapshot = snapshots.has(id);
    const notes = hasSnapshot ? snapshots.get(id) : item?.notes || '';
    const noteLabel = hasSnapshot ? 'Board notes' : 'Current board notes';
    const title = event?.title || item?.title || 'Study item';
    const parentId = event?.parentId || item?.parentId;
    const parent = parentId ? titles.get(parentId) || current.get(parentId)?.title : '';
    const sessionNotes = (focusNotes.get(id) || []).map(session => '<div class="board-day-session-note">' +
      '<div class="board-day-note-label">Focus notes · ' + esc(compact(session.duration)) + '</div>' + noteBody(session.notes) + '</div>').join('');
    return '<article class="card board-day-card"><div class="board-day-card-head"><div>' +
      (parent ? '<p class="board-day-parent">Subtask of ' + esc(parent) + '</p>' : '') +
      '<h3>' + esc(title) + '</h3></div>' +
      (status ? '<span class="board-day-status status-' + (status === 'Done' ? 'done' : status === 'In progress' ? 'active' : 'neutral') + '">' + esc(status) + '</span>' : '') +
      '</div><div class="board-day-meta">' + (undated ? 'No dated activity' : esc(event.action === 'created' ? 'Added' : event.action === 'moved' ? 'Status changed' : event.action === 'deleted' ? 'Deleted' : event.action === 'studied' ? 'Focus session' : 'Updated')) +
      (item ? button('Edit item', 'item-edit', 'btn-quiet board-day-edit', '', 'data-id="' + esc(id) + '"') : '') + '</div>' +
      '<div class="board-day-notes"><div class="board-day-note-label">' + noteLabel + '</div>' + noteBody(notes) + '</div>' + sessionNotes + '</article>';
  };
  const events = [...daily.values()].reverse();
  const parents = events.filter(e => e.kind === 'item').map(e => card(current.get(e.itemId), e)).join('');
  const subtasks = events.filter(e => e.kind === 'subtask').map(e => card(current.get(e.itemId), e)).join('');
  const section = (label, html, count) => html ? '<section class="board-day-section"><div class="board-day-section-head"><h3>' +
    label + '</h3><span>' + count + '</span></div><div class="board-day-cards">' + html + '</div></section>' : '';
  return '<div class="board-day-toolbar"><div><div class="overline">Selected day</div><h2>' +
    esc(dateText(dateFor(day), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })) +
    '</h2><p class="small">' + events.length + (events.length === 1 ? ' item with activity' : ' items with activity') + '</p></div>' +
    '<div class="board-day-controls"><button class="date-arrow" data-action="board-day-prev" aria-label="Previous day">‹</button>' +
    '<button class="date-arrow" data-action="board-day-next" aria-label="Next day"' + (day >= today ? ' disabled' : '') + '>›</button>' +
    '<button class="date-today" data-action="board-day-today">Today</button><input id="boardDayDate" type="date" aria-label="Study board date" min="1900-01-01" max="' + today + '" value="' + day + '"></div></div>' +
    '<div class="board-day-recent" aria-label="Recent study dates">' + dates.map(d => '<button data-action="board-day-select" data-day-key="' + d +
      '" aria-pressed="' + (d === day) + '">' + esc(d === today ? 'Today' : dateText(dateFor(d), { month: 'short', day: 'numeric' })) + '</button>').join('') + '</div>' +
    section('Study items', parents, events.filter(e => e.kind === 'item').length) +
    section('Subtasks', subtasks, events.filter(e => e.kind === 'subtask').length) +
    (!events.length ? '<div class="card board-day-empty"><h3>No activity recorded</h3><p class="small">Choose another date to explore your board history.</p></div>' : '') +
    section('Items without dated activity', undated.map(i => card(i, null, true)).join(''), undated.length);
}
