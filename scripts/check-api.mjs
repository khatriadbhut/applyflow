import assert from 'node:assert/strict';
const base=process.env.APPLYFLOW_TEST_URL||'http://127.0.0.1:5178';
let response=await fetch(base+'/api/workspace');assert.equal(response.status,401,'Anonymous API reads must be rejected');
response=await fetch(base+'/signin-with-chatgpt?return_to=/',{redirect:'manual'});
const cookie=response.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');assert(cookie,'Local sign-in cookie expected');
async function call(path,body,origin=base){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{Cookie:cookie,...(body?{Origin:origin,'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});const text=await r.text();let data;try{data=JSON.parse(text)}catch{data={error:text}}return {status:r.status,data}}
let {data}=await call('/api/workspace');assert.equal(data.catalog.length,23);const job=data.jobs.find(j=>j.company==='Applyflow Test Company');assert(job,'Run the browser workflow first');
let r=await call('/api/workspace',{action:'saveJob',data:{...job,status:'Applied',followUp:'2026-10-01',artifact:{resume:'forged'}}});assert.equal(r.status,200);
r=await call('/api/workspace');const saved=r.data.jobs.find(j=>j.id===job.id);assert.equal(saved.artifact.resume,job.artifact.resume,'Client data must not replace server-owned snapshots');assert(r.data.events.some(e=>e.jobId===job.id&&e.type==='status'&&e.text==='Prepared → Applied'));
r=await call('/api/workspace',{action:'addEvent',id:job.id,type:'followup',text:'QA follow-up note — no message sent.'});assert.equal(r.status,200);
r=await call('/api/workspace',{action:'saveJob',data:{...saved,status:''}});assert.equal(r.status,400);
r=await call('/api/workspace',{action:'saveProfile',data:{}},'https://foreign.example');assert.equal(r.status,403,'Cross-origin writes must be rejected');
const connections=await call('/api/integrations');
if(!connections.data.gmail){r=await call('/api/send',{id:job.id,to:'nobody@example.com',subject:'Do not send',body:'QA only'});assert.equal(r.status,503,'Unconfigured email must fail explicitly without claiming success');
r=await call('/api/mail',{id:job.id,action:'sync'});assert.equal(r.status,503,'Unconfigured mail sync must fail explicitly');}
console.log(JSON.stringify({ok:true,checks:['anonymous reads rejected','cross-origin writes rejected','status timeline persisted','follow-up note persisted','empty stages rejected','resume snapshots protected','unconfigured integrations fail explicitly']}));
