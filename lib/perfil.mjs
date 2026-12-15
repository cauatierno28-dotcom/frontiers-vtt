export const TABLE_KINDS={campaign:'Campanha',oneshot:'One-shot',minicampaign:'Minicampanha',test:'Mesa de teste',other:'Outra'};
export const PROFILE_COLORS=['violeta','ciano','ambar','esmeralda','rosa','cinza'];
export const PROFILE_ICONS=['✧','☾','◆','✦','♜','⬡','⚡','✿'];
export const kindOf=v=>Object.hasOwn(TABLE_KINDS,v||'')?v:'campaign';
function clean(v,n){return typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,n):'';}
export function normalizeProfile(p){
 return {bio:clean(p?.bio,160),color:PROFILE_COLORS.includes(p?.color)?p.color:PROFILE_COLORS[0],
  icon:PROFILE_ICONS.includes(p?.icon)?p.icon:PROFILE_ICONS[0]};
}
export const profileName=clean;
const idOK=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/i.test(v);
export function normalizeSessionHistory(rows){
 if(!Array.isArray(rows))return [];
 return rows.slice(0,1000).filter(x=>idOK(x?.id)&&Number.isFinite(x?.at)&&Array.isArray(x?.attendees)).map(x=>({id:x.id,at:x.at,attendees:[...new Set(x.attendees.filter(idOK))].slice(0,100)}));
}
