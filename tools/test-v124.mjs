import {spawnSync} from 'node:child_process';
for(const file of ['tools/test-v123.mjs','tests/vfx-v124-compose.mjs']){
 console.log('=== '+file);const r=spawnSync(process.execPath,[file],{stdio:'inherit'});if(r.status!==0)process.exit(r.status??1);
}
