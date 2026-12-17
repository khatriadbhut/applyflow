import { randomBytes } from 'node:crypto';
import { existsSync,readFileSync,writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
let contents=existsSync('.dev.vars')?readFileSync('.dev.vars','utf8'):'';
if(!/^LATEX_COMPILER_TOKEN=/m.test(contents))contents+='\nLATEX_COMPILER_TOKEN='+randomBytes(32).toString('hex')+'\n';
if(!/^LATEX_COMPILER_URL=/m.test(contents))contents+='LATEX_COMPILER_URL=http://127.0.0.1:4317/compile\n';
if(!/^INTEGRATION_ENCRYPTION_KEY=/m.test(contents))contents+='INTEGRATION_ENCRYPTION_KEY='+randomBytes(32).toString('hex')+'\n';
if(!/^WHATSAPP_BRIDGE_TOKEN=/m.test(contents))contents+='WHATSAPP_BRIDGE_TOKEN='+randomBytes(32).toString('hex')+'\n';
writeFileSync('.dev.vars',contents,{mode:0o600});
for(const tool of ['tectonic','pdfinfo']){try{execFileSync(tool,['--version'],{stdio:'ignore'})}catch{if(tool==='pdfinfo'){try{execFileSync(tool,['-v'],{stdio:'ignore'});continue}catch{}}console.warn('Missing '+tool+'. On macOS: brew install tectonic poppler');}}
console.log('Local compiler configuration saved in ignored .dev.vars. No credentials were printed.');
