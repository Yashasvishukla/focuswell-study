import { keyFor, dateFor, validDay } from './core.js';
import { markdown } from './markdown.js';

export function boardContent(state, filter, limit, ui) {
  const { esc, dateText, button, compact } = ui;
  const today = keyFor(new Date()), items = state.items || [], groups = new Map(), created = new Map();
  const byId = new Map(items.map(i => [i.id, i])), titles = new Map(), children = new Map();
  const itemOrder = new Map(items.map((item, index) => [item.id, index]));
  for (const item of items) {
    if (!item.parentId) continue;
    if (!children.has(item.parentId)) children.set(item.parentId, []);
    children.get(item.parentId).push(item);
  }
  const normalize = text => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  for (const event of state.activity || []) {
    if (event.action === 'created' && validDay(event.day)) created.set(event.itemId, event.day);
  }
  for (const item of items) {
    const key = normalize(item.title);
    if (!titles.has(key)) titles.set(key, []);
    titles.get(key).push(item.id);
  }
  const add = (day, id) => {
    if (!groups.has(day)) groups.set(day, new Map());
    const rows = groups.get(day);
    if (!rows.has(id)) rows.set(id, { item: byId.get(id), sessions: [], planned: false });
    return rows.get(id);
  };
  for (const item of items) {
    const parent = byId.get(item.parentId);
    const day = Object.hasOwn(item, 'studyDay') ? (validDay(item.studyDay) ? item.studyDay : 'unscheduled') :
      created.get(item.id) || (validDay(parent?.studyDay) ? parent.studyDay : created.get(parent?.id)) || 'unscheduled';
    add(day, item.id).planned = true;
  }
  for (const session of state.entries || []) {
    const matches = titles.get(normalize(session.subject));
    if (matches?.length !== 1 || !validDay(session.day)) continue;
    add(session.day, matches[0]).sessions.push(session);
  }
  if (!groups.has(filter || today)) groups.set(filter || today, new Map());
  const rank = day => day === today ? 0 : day === 'unscheduled' ? 2 : day > today ? 1 : 3;
  const days = [...groups.keys()].filter(day => !filter || day === filter).sort((a, b) =>
    rank(a) - rank(b) || (rank(a) === 1 ? a.localeCompare(b) : b.localeCompare(a)));
  const label = day => day === 'unscheduled' ? 'Unscheduled' :
    (day === today ? 'Today · ' : '') + dateText(dateFor(day), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  const note = text => {
    if (!text) return '<p class="small">No notes yet.</p>';
    if (text.length <= 400) return '<div class="markdown-body">' + markdown(text) + '</div>';
    return '<div class="board-note-excerpt markdown-body">' + markdown(text.slice(0, 220).trimEnd() + '…') +
      '</div><details class="board-day-disclosure"><summary>Show full notes</summary><div class="markdown-body">' +
      markdown(text) + '</div></details>';
  };
  const hierarchyIcon = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="7" height="6" rx="1.5"/><rect x="11" y="12" width="7" height="6" rx="1.5"/><path d="M5.5 8v7H11"/></svg>';
  const card = ({ item, sessions, planned }) => {
    const parent = byId.get(item.parentId), status = item.status, isSubtask = !!item.parentId;
    const subtasks = children.get(item.id) || [], done = subtasks.filter(child => child.status === 'Done').length;
    const relationship = isSubtask
      ? '<div class="board-hierarchy-label subtask-label">' + hierarchyIcon + 'Subtask</div>' +
        '<div class="board-parent-reference"><span>Parent</span>' + (parent
          ? '<button class="board-parent-link" data-action="item-edit" data-id="' + esc(parent.id) + '">' + esc(parent.title) + '</button>'
          : '<span>Unavailable</span>') + '</div>'
      : '<div class="board-hierarchy-label parent-label">' + hierarchyIcon + 'Parent item</div>';
    const progress = !isSubtask && subtasks.length
      ? '<details class="board-subtasks"><summary><span>Subtasks</span><strong>' + done + ' / ' + subtasks.length +
        ' done</strong></summary><div class="board-subtask-track" aria-hidden="true"><i style="width:' +
        (done / subtasks.length * 100) + '%"></i></div><ul>' + subtasks.map(child =>
          '<li><button data-action="item-edit" data-id="' + esc(child.id) + '"><span>' + esc(child.title) +
          '</span><small>' + esc(child.status) + '</small></button></li>').join('') + '</ul></details>' : '';
    return '<article class="card board-day-card ' + (isSubtask ? 'is-subtask' : 'is-parent') + '"' +
      (planned ? ' draggable="true" data-board-drag="' + esc(item.id) + '"' : '') + '><div class="board-day-card-head"><div>' +
      relationship + '<h3>' + esc(item.title) + '</h3></div>' +
      (planned ? '<span class="board-drag" title="Drag to move item" aria-hidden="true">⠿</span>' : '') + '</div>' +
      (planned && !isSubtask ? '<div class="board-nest-zone" data-nest-parent="' + esc(item.id) + '">Drop to make subtask</div>' : '') +
      (!planned ? '<p class="board-day-parent">Focus session</p>' : '') +
      progress +
      '<div class="board-day-notes"><div class="board-day-note-label">Board notes</div>' + note(item.notes) + '</div>' +
      sessions.map(s => '<div class="board-day-session-note"><div class="board-day-note-label">Focus notes · ' +
        esc(compact(s.duration)) + '</div>' + note(s.notes) + '</div>').join('') +
      '<div class="board-day-actions"><select data-status="' + esc(item.id) + '" aria-label="Status for ' + esc(item.title) + '">' +
      ['New', 'In progress', 'Done'].map(s => '<option' + (status === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>' +
      button('Move', 'item-move', 'btn-quiet', '', 'data-id="' + esc(item.id) + '" aria-label="Move ' + esc(item.title) + '"') +
      button('Focus', 'item-focus', 'btn-quiet', 'play', 'data-id="' + esc(item.id) + '"') +
      (!isSubtask ? button('Add subtask', 'item-add', 'btn-quiet', 'plus', 'data-id="' + esc(item.id) + '"') : '') +
      button('Edit', 'item-edit', 'btn-quiet', '', 'data-id="' + esc(item.id) + '"') + '</div></article>';
  };
  return '<div class="board-day-toolbar"><div><div class="overline">Study plan</div><h2>Daily study plan</h2><p class="board-lane-help">Drag cards between stages, or use Move to change their date or parent.</p></div>' +
    '<div class="board-day-controls"><button class="date-today" data-action="board-today" aria-pressed="' + (filter === today) + '">Today</button>' +
    '<button class="date-today" data-action="board-all" aria-pressed="' + !filter + '">All days</button>' +
    '<input type="date" id="boardFilter" aria-label="Filter board by date" value="' + esc(filter || '') + '"></div></div>' +
    (days.length ? days.slice(0, limit).map(day => {
      const order = item => itemOrder.get(item.parentId || item.id) ?? itemOrder.get(item.id);
      const rows = [...groups.get(day).values()].sort((a, b) =>
        order(a.item) - order(b.item) || Number(!!a.item.parentId) - Number(!!b.item.parentId));
      const lanes = ['New', 'In progress', 'Done'].map((stage, index) => {
        const laneRows = rows.filter(row => row.item.status === stage);
        return '<section class="board-lane lane-' + index + '" data-board-lane="' + stage + '" data-board-date="' + esc(day) + '" aria-label="' + esc(stage) + '">' +
          '<div class="board-lane-heading"><div class="board-lane-title"><i aria-hidden="true"></i><h3>' + stage + '</h3><span>' + laneRows.length + '</span></div>' +
          '<button class="board-lane-add" data-action="board-lane-add" data-stage="' + stage + '" data-day-key="' + esc(day) + '" aria-label="Add item to ' + stage + '">+</button></div>' +
          '<div class="board-lane-cards">' + (laneRows.length ? laneRows.map(card).join('') : '<div class="board-lane-empty">No items</div>') + '</div></section>';
      }).join('');
      return '<section class="board-day-section"><div class="board-day-section-head"><h2>' + esc(label(day)) +
        '</h2><span>' + rows.length + (rows.length === 1 ? ' item' : ' items') + '</span></div><div class="board-lanes" data-board-lanes="' + esc(day) + '">' +
        lanes + '</div></section>';
    }).join('') : '<div class="card board-day-empty"><h3>No study items here</h3><p class="small">Add an item or choose another date.</p></div>') +
    (days.length > limit ? button('Show more days', 'board-more', 'btn-secondary') : '');
}
