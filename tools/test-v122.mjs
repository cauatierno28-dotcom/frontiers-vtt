import {spawnSync} from 'node:child_process';
const tests=['tools/test-v121.mjs','tests/pointer-v122.cjs','tests/vfx-v122.mjs','tests/vfx-v122-http.mjs','tests/v122-studio-render.mjs'];
for(const file of tests){
  console.log('=== '+file);
  const r=spawnSync(process.execPath,[file],{stdio:'inherit'});
  if(r.status!==0)process.exit(r.status??1);
}
