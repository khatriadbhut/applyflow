import assert from 'node:assert/strict';
const base='http://127.0.0.1:5178';let r=await fetch(base+'/signin-with-chatgpt?return_to=/',{redirect:'manual'});const cookie=r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
const get=async()=>{const r=await fetch(base+'/api/workspace',{headers:{Cookie:cookie}});return r.json()};const original=(await get()).answers||[];
const answers=[...original,{label:'Applyflow QA only',value:'Persistence check'}];
r=await fetch(base+'/api/workspace',{method:'POST',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify({action:'saveAnswers',data:answers})});assert.equal(r.status,200);assert.deepEqual((await get()).answers,answers);
r=await fetch(base+'/api/workspace',{method:'POST',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify({action:'saveAnswers',data:original})});assert.equal(r.status,200);
console.log('Reusable answer persistence verified; original answers restored.');
