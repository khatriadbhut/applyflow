import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import '../extension/core.js';

const [configPath,outputPath]=process.argv.slice(2);
if(!configPath||!outputPath)throw Error('Usage: node scripts/build-form-pack.mjs config.json pack.json');
const config=JSON.parse(await readFile(configPath,'utf8'));
if(!config.application?.id||!config.application?.company||!config.application?.url)throw Error('An explicit application identity and URL are required.');
for(const value of [config.application.url,config.approvedTarget].filter(Boolean))if(new URL(value).protocol!=='https:')throw Error('Application targets must use HTTPS.');
const bytes=await readFile(config.resumePath);
if(bytes.subarray(0,5).toString()!=='%PDF-')throw Error('Expected a compiled PDF.');
const sha256=createHash('sha256').update(bytes).digest('hex');
const pack={...config,version:2,offline:true,application:{...config.application,resumeHash:sha256,snapshotId:createHash('sha256').update(JSON.stringify(config)).update(bytes).digest('hex')},resume:{name:config.resumeName,type:'application/pdf',sha256,data:bytes.toString('base64')}};
delete pack.resumePath;delete pack.resumeName;
if(!pack.resume.name||!globalThis.ApplyflowCore.validPack(pack))throw Error('Invalid application pack.');
await writeFile(outputPath,JSON.stringify(pack),{mode:0o600});
console.log(JSON.stringify({company:pack.application.company,answers:pack.answers?.length||0,resume:pack.resume.name,output:outputPath}));
