import fs from 'node:fs/promises';
const base=new URL(process.env.APPLYFLOW_TRACKER_URL||'http://127.0.0.1:5174');
if(!['127.0.0.1','localhost'].includes(base.hostname)||!['http:','https:'].includes(base.protocol)||base.username||base.password)throw Error('Use the local signed-in Applyflow workspace.');
let lastRows='';
async function refresh(){
const response=await fetch(new URL('/api/tracker',base),{headers:{Cookie:'__sites_local_auth=1'},redirect:'manual'});
if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error('Start Applyflow and sign in before refreshing the tracker.');
const data=await response.json();
const fingerprint=JSON.stringify(data.rows);if(fingerprint===lastRows)return;
const directory=new URL('../output/spreadsheets/',import.meta.url);await fs.mkdir(directory,{recursive:true});
const output=new URL('Applyflow-Applications.csv',directory),temp=new URL('Applyflow-Applications.tmp.csv',directory);
const csvResponse=await fetch(new URL('/api/tracker?format=csv',base),{headers:{Cookie:'__sites_local_auth=1'},redirect:'manual'});
if(!csvResponse.ok||!csvResponse.headers.get('content-type')?.includes('text/csv'))throw Error('Could not retrieve the current CSV export.');
await fs.writeFile(temp,await csvResponse.text(),{mode:0o600});await fs.rename(temp,output);
lastRows=fingerprint;
console.log(JSON.stringify({updatedAt:data.updatedAt,rows:data.rows.length,categories:data.rows.reduce((counts,row)=>(counts[row.category]=(counts[row.category]||0)+1,counts),{}),file:output.pathname}));

}
try{await refresh()}catch(error){if(!process.argv.includes('--watch'))throw error;console.error('Tracker refresh waiting for Applyflow.')}
if(process.argv.includes('--watch')){
 let running=false;
 const timer=setInterval(async()=>{if(running)return;running=true;try{await refresh()}catch(error){console.error('Tracker refresh paused:',error.message)}finally{running=false}},15000);
 process.on('SIGTERM',()=>{clearInterval(timer);process.exit(0)});
 process.on('SIGINT',()=>{clearInterval(timer);process.exit(0)});
}
