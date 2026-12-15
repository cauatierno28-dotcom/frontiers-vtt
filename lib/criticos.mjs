const limit=1000000000;
const count=v=>Number.isSafeInteger(v)&&v>=0?Math.min(v,limit):0;
export const normalizeCriticals=v=>({critical:count(v?.critical),fumble:count(v?.fumble)});
export function criticalFaces(roll){
 const result={critical:0,fumble:0};
 // The author cannot read a blind roll; their profile must not leak it.
 if(!roll||!['publica','reservada'].includes(roll.mode)||!Array.isArray(roll.dice))return result;
 for(const d of roll.dice){
  if(d.sides!==20||!Array.isArray(d.results))continue;
  // Server results already contain the kept die after advantage; never read advantageRolls.
  const kept=Number.isInteger(d.baseCount)?Math.max(0,Math.min(d.baseCount,d.results.length)):d.results.length;
  for(let i=0;i<kept;i++){
   if(d.results[i]===20)result.critical++;
   else if(d.results[i]===1)result.fumble++;
  }
 }
 return result;
}
