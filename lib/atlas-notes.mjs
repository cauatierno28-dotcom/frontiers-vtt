export const ATLAS_PER_MAP = 36;
export const ATLAS_PER_ROOM = 180;
const scopePattern = /^(principal|map-[a-f0-9]{32}|reg-[a-zA-Z0-9_-]{8,80}|scene-[a-f0-9-]{36})$/;
const validId = value => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value);
const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0,limit) : '';
export function atlasPoint(x,y) {
  const coord = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100000;
  return coord(x) && coord(y) ? {x:Math.round(x*10)/10,y:Math.round(y*10)/10} : null;
}
export function atlasFields(input) {
  const title = text(input?.title,80), detail = text(input?.detail,1200);
  const kind = ['place','clue','scene'].includes(input?.kind) ? input.kind : 'place';
  return title ? {title,detail,kind} : null;
}
export function normalizeAtlas(source) {
  let total = 0;
  const scopes = {};
  for (const [scope,items] of Object.entries(source || {})) {
    if (!scopePattern.test(scope) || !Array.isArray(items)) continue;
    const notes = [];
    for (const item of items.slice(0, ATLAS_PER_MAP)) {
      const fields = atlasFields(item), point = atlasPoint(item?.x,item?.y);
      if (total >= ATLAS_PER_ROOM) break;
      if (fields && point && validId(item.id) && validId(item.version) && !notes.some(n=>n.id===item.id)) {
        notes.push({id:item.id,version:item.version,...point,...fields});
        total++;
      }
    }
    if (notes.length) scopes[scope] = notes;
  }
  return scopes;
}
export const atlasTotal = room => Object.values(room.atlasScopes || {}).reduce((n,items)=>n+items.length,0);
export function atlasNotes(room, scope) {
  return (room.atlasScopes || {})[scope] ?? [];
}
export function atlasStore(room, scope, notes) {
  if (!scopePattern.test(scope)) return;
  room.atlasScopes ||= {};
  if (notes.length) room.atlasScopes[scope] = notes;
  else delete room.atlasScopes[scope];
}
export function atlasCopy(room, origin, destination, uid) {
  const items = atlasNotes(room,origin);
  if (atlasTotal(room) + items.length > ATLAS_PER_ROOM) return false;
  atlasStore(room,destination,items.map(note=>({...note,id:uid(),version:uid()})));
  return true;
}
