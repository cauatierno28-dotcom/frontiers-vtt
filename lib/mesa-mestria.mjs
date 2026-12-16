import {randomUUID} from 'node:crypto';

const offers=new WeakMap();
const locks=new WeakSet();
export const transferBusy=room=>locks.has(room);
export function lockTransfer(room){locks.add(room);}
export function unlockTransfer(room){locks.delete(room);}
export function readOffer(room,at=Date.now()){
  const p=offers.get(room);
  if(p&&p.expiresAt>at)return p;
  if(p)offers.delete(room);
  return null;
}
export function proposeTransfer(room,from,to,at=Date.now()){
  const p={id:randomUUID(),from:from.id,to:to.id,fromOwner:from.profileOwnerId,toOwner:to.profileOwnerId,expiresAt:at+90_000};
  offers.set(room,p);return p;
}
export function clearTransfer(room){offers.delete(room);}

// Older rooms have no authority binding. Once transferred, a restored room
// has exactly one linked GM; the old room key cannot create another.
export function restoreTransferAuthority(room){
  if(!Object.hasOwn(room,'gmAuthority'))return;
  const a=room.gmAuthority;
  const gm=Array.isArray(room.members)&&room.members.find(m=>m.id===a?.seat&&m.profileOwnerId===a?.account&&!m.kicked);
  if(!gm||typeof a?.account!=='string'||!a.account||!Number.isFinite(a.at))throw Error('vínculo de mestria inválido');
  for(const m of room.members){
    if(m===gm)m.role='mestre';
    else if(m.role==='mestre')m.role='jogador';
  }
}
