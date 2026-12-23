import {spawnSync} from 'node:child_process';
const tests=['tests/v121-identity.mjs','tests/dice-v121.mjs','tests/image-upload.mjs','tools/test-durable-store-v121.mjs','tools/test-durable-server-v121.mjs','tools/test-v121-load.mjs'];
for(const file of tests){console.log('=== '+file);const r=spawnSync(process.execPath,[file],{stdio:'inherit'});if(r.status!==0)process.exit(r.status??1)}
