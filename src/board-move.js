import { validDay, logBoardActivity } from './core.js';

export const BOARD_STAGES = ['New', 'In progress', 'Done'];

export function boardDay(state, item) {
  if (Object.hasOwn(item, 'studyDay')) return validDay(item.studyDay) ? item.studyDay : '';
  const created = state.activity?.find(a => a.itemId === item.id && a.action === 'created' && validDay(a.day));
  if (created) return created.day;
  const parent = state.items.find(i => i.id === item.parentId);
  if (!parent) return '';
  if (validDay(parent.studyDay)) return parent.studyDay;
  return state.activity?.find(a => a.itemId === parent.id && a.action === 'created' && validDay(a.day))?.day || '';
}

export function possibleParents(items, item) {
  if (items.some(i => i.parentId === item.id)) return [];
  return items.filter(i => !i.parentId && i.id !== item.id);
}

export function applyBoardMove(state, item, { parentId = item.parentId, status = item.status, studyDay = boardDay(state, item), moveChildren = false }) {
  parentId ||= null;
  studyDay ||= null;
  if (!BOARD_STAGES.includes(status) || (studyDay && !validDay(studyDay))) throw new Error('Choose a valid status and date.');
  if (parentId && !possibleParents(state.items, item).some(p => p.id === parentId))
    throw new Error('Choose a valid parent without creating another level.');
  const changed = item.parentId !== parentId || item.status !== status || (boardDay(state, item) || null) !== studyDay;
  const oldStatus = item.status, relationChanged = item.parentId !== parentId, dayChanged = (boardDay(state, item) || null) !== studyDay;
  item.parentId = parentId;
  item.studyDay = studyDay;
  item.status = status;
  if (oldStatus !== status) logBoardActivity(state, item, 'moved', oldStatus, status);
  if (relationChanged || dayChanged) logBoardActivity(state, item, 'updated');
  let childrenChanged = false;
  if (moveChildren && !parentId) {
    for (const child of state.items.filter(i => i.parentId === item.id)) {
      if ((boardDay(state, child) || null) === studyDay) continue;
      child.studyDay = studyDay;
      logBoardActivity(state, child, 'updated');
      childrenChanged = true;
    }
  }
  return changed || childrenChanged;
}
