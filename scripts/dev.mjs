import { spawn,execFileSync } from 'node:child_process';
execFileSync(process.execPath,['scripts/setup-local.mjs'],{stdio:'inherit'});
const processes=[spawn(process.execPath,['--env-file=.dev.vars','scripts/latex-server.mjs'],{stdio:'inherit'}),spawn(process.execPath,['--env-file=.dev.vars','scripts/whatsapp-bridge.mjs'],{stdio:'inherit'}),spawn('npm',['run','dev'],{stdio:'inherit'}),spawn(process.execPath,['scripts/refresh-application-tracker.mjs','--watch'],{stdio:'inherit'})];
let closing=false;
function close(code=0){if(closing)return;closing=true;for(const p of processes)p.kill('SIGTERM');process.exitCode=code;}
for(const p of processes)p.on('exit',code=>{if(!closing)close(code||0)});
process.on('SIGINT',()=>close());process.on('SIGTERM',()=>close());
