import { dateFor } from './core.js';

export function journalContent(entries, query, selected, detailOpen, ui) {
  const { esc, dateText, compact, button } = ui;
  const search = query.trim().toLocaleLowerCase();
  const groups = new Map();
  const sorted = [...entries].sort((a, b) => b.day.localeCompare(a.day) ||
    (b.segments.at(-1)?.end || 0) - (a.segments.at(-1)?.end || 0));
  for (const entry of sorted) {
    const title = entry.subject.trim() || 'Untitled study';
    if (search && !(title + ' ' + entry.notes).toLocaleLowerCase().includes(search)) continue;
    const key = title.replace(/\s+/g, ' ').toLocaleLowerCase();
    if (!groups.has(key)) groups.set(key, { key, title, entries: [], duration: 0, notes: 0, latest: entry.day });
    const group = groups.get(key);
    group.entries.push(entry);
    group.duration += entry.duration;
    if (entry.notes.trim()) group.notes++;
  }
  const topics = [...groups.values()];
  const current = groups.get(selected) || topics[0];
  const summary = '<div class="journal-summary">' +
    [['Topics', topics.length], ['Sessions', topics.reduce((n, t) => n + t.entries.length, 0)],
      ['Focused time', compact(topics.reduce((n, t) => n + t.duration, 0))]].map(([label, value]) =>
      '<div class="card journal-stat"><span>' + label + '</span><strong>' + esc(value) + '</strong></div>').join('') + '</div>';
  if (!current) return { selected: null, html: summary + '<div class="card journal-empty"><h2>' +
    (search ? 'No matching sessions' : 'Your journal is empty') + '</h2><p class="small">' +
    (search ? 'Try another topic or note keyword.' : 'Save a focus session or add one to start your journal.') + '</p>' +
    (search ? button('Clear search', 'journal-clear') : '') + '</div>' };
  const topicList = topics.map(topic => '<button class="journal-topic' + (topic === current ? ' selected' : '') +
    '" data-action="journal-topic" data-topic="' + esc(topic.key) + '" aria-pressed="' + (topic === current) + '">' +
    '<span class="journal-topic-title">' + esc(topic.title) + '</span><span class="journal-topic-meta">' +
    topic.entries.length + (topic.entries.length === 1 ? ' session' : ' sessions') + ' · ' + esc(compact(topic.duration)) +
    '</span><span class="journal-topic-date">Last studied ' + esc(dateText(dateFor(topic.latest))) + '</span></button>').join('');
  const dates = new Map();
  for (const entry of current.entries) {
    if (!dates.has(entry.day)) dates.set(entry.day, []);
    dates.get(entry.day).push(entry);
  }
  const notes = [...dates].map(([day, sessions]) => '<section class="journal-date-group"><h3>' +
    esc(dateText(dateFor(day), { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })) + '</h3>' +
    sessions.map(entry => {
      const start = entry.segments[0]?.start;
      const time = entry.manual || !start ? 'Manual session' : new Date(start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      return '<article class="journal-note"><div class="journal-note-head"><div><strong>' + esc(compact(entry.duration)) +
        ' focused</strong><span>' + esc(time) + '</span></div><div class="journal-note-actions">' +
        button('Edit', 'edit', 'btn-quiet', '', 'data-id="' + esc(entry.id) + '"') +
        button('Delete', 'delete', 'btn-quiet', '', 'data-id="' + esc(entry.id) + '"') + '</div></div>' +
        (entry.notes.trim() ? '<p class="journal-note-text">' + esc(entry.notes) + '</p>' :
          '<p class="journal-no-note">No notes for this session.</p>') + '</article>';
    }).join('') + '</section>').join('');
  return { selected: current.key, html: summary + '<div class="journal-workspace' + (detailOpen ? ' detail-open' : '') + '">' +
    '<section class="card journal-topics"><div class="journal-panel-heading"><h2>Topics</h2><span>' + topics.length + '</span></div>' +
    '<div class="journal-topic-list">' + topicList + '</div></section>' +
    '<section class="card journal-detail"><button class="journal-back" data-action="journal-back">‹ All topics</button>' +
    '<div class="journal-detail-heading"><div class="overline">Study notes</div><h2 tabindex="-1" id="journalTopicHeading">' +
    esc(current.title) + '</h2><p class="small">' + current.entries.length + ' sessions · ' + esc(compact(current.duration)) +
    ' focused · ' + current.notes + ' with notes</p></div>' + notes + '</section></div>' };
}
