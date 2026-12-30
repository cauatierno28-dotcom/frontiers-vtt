import {spawnSync} from 'node:child_process';
for(const file of ['tools/test-v122.mjs','tests/grade-v123.mjs']){
  console.log('=== '+file);
  const r=spawnSync(process.execPath,[file],{stdio:'inherit'});
  if(r.status!==0)process.exit(r.status??1);
}
