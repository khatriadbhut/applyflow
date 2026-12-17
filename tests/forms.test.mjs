import test from 'node:test';
import assert from 'node:assert/strict';
import '../extension/core.js';
const {answer,facts,targetAllowed}=globalThis.ApplyflowCore;
const pack={version:2,profile:{name:'Example Candidate',email:'example@example.test',location:'Kanpur, India',education:'B.Tech, Electrical Engineering | 2023 - May 2027 | CGPA: 8.10/10'},formProfile:{education:[{institution:'Example University',degree:'B.Tech',field:'Electrical Engineering',startMonth:'2023-08',endMonth:'2027-05'}]},answers:[]};
test('confirmed education facts support year, discipline and CGPA without deriving legal declarations',()=>{
 assert.equal(answer({labels:['CGPA']},pack).value,'8.10');assert.equal(answer({labels:['GPA scale']},pack).value,'10');assert.equal(answer({labels:['Current city']},pack).value,'Kanpur');assert.equal(answer({labels:['Discipline']},pack).value,'Electrical Engineering');assert.equal(answer({labels:['End date year']},pack).value,'2027');assert.equal(answer({labels:['Are you an Indian citizen?']},pack),null);
 assert.equal(answer({labels:['City'],context:'Reference employer'},pack),null);
});
test('indexed history uses the selected education entry and does not fall back to another entry',()=>{
 const p={...pack,formProfile:{education:[...pack.formProfile.education,{institution:'Another University',endMonth:'2029-06'}]}};
 assert.equal(answer({labels:['End year'],section:'education',index:1},p).value,'2029');assert.equal(answer({labels:['School']},p),null);assert.equal(answer({labels:['Degree'],section:'education',index:1},p),null);
});
test('learned mappings bind exact questions to a site path and current facts, not copied values',()=>{
 const p={...pack,fieldMappings:[{site:'https://form.test/apply',label:'Your cumulative result',source:'cgpa'}]};
 assert.equal(answer({labels:['Your cumulative result'],site:'https://form.test/apply'},p).value,'8.10');
 assert.equal(answer({labels:['Your cumulative result'],site:'https://other.test/apply'},p),null);assert.equal(answer({labels:['Your cumulative result'],site:'https://form.test/other'},p),null);assert.equal(answer({labels:['Not your cumulative result'],site:'https://form.test/apply'},p),null);
 assert.equal(answer({labels:['Your cumulative result'],site:'https://form.test/apply'},{...p,profile:{...p.profile,education:'B.Tech | CGPA: 8.10/10'}}).value,'8.10');
});
test('unknown mapping sources and conflicting mappings abstain',()=>{
 const field={labels:['Score'],site:'https://form.test/apply'},m={site:field.site,label:'Score',source:'cgpa'};
 assert.equal(answer(field,{...pack,fieldMappings:[{...m,source:'password'}]}),null);assert.equal(answer(field,{...pack,fieldMappings:[m,{...m,source:'gpaScale'}]}),null);
});
test('embedded Greenhouse approvals remain bound to company and requisition tokens',()=>{
 const p={version:2,application:{url:'https://stripe.test/jobs/8031833'},approvedTarget:'https://job-boards.greenhouse.io/embed/job_app?for=stripe&token=8031833'};
 assert(targetAllowed(p,p.approvedTarget));assert(!targetAllowed(p,p.approvedTarget.replace('8031833','1234567')));assert(!targetAllowed(p,p.approvedTarget.replace('for=stripe','for=other')));
});
test('missing CGPA is left unknown and multiple education entries are not conflated',()=>{
 assert.equal(facts({...pack,profile:{name:'Example',education:'B.Tech, 2023 - 2027'}}).cgpa,undefined);assert.equal(facts({...pack,formProfile:{education:[{institution:'A'},{institution:'B'}]}}).school,undefined);
});

test('current employer is resolved only when structured history has a unique current job',()=>{
 const p={...pack,formProfile:{employment:[{company:'Previous',title:'Intern',current:false},{company:'Current',title:'Engineer Intern',current:true}]}};
 assert.equal(facts(p).employer,'Current');assert.equal(facts(p).jobTitle,'Engineer Intern');
 assert.equal(facts({...p,formProfile:{employment:[{company:'One',current:true},{company:'Two',current:true}]}}).employer,undefined);
});
test('option equivalence handles acronym suffixes, explicit boolean elaboration and phone codes without campus guessing',()=>{
 const match=globalThis.ApplyflowCore.equivalentOption;
 assert(match('Indian Institute of Technology Kanpur (IITK)','Indian Institute of Technology Kanpur'));
 assert(!match('Indian Institute of Technology Kanpur (Greater Noida)','Indian Institute of Technology Kanpur'));
 assert(match('Yes, I am currently eligible to work in the country where this role is based.','Yes'));
 assert(match('No, I do not require sponsorship.','No'));
 assert(match('India +91','India',{}, {profile:{phone:'+91 9876501234'}}));
 assert(!match('India +91','India',{}, {profile:{phone:'+1 5555555555'}}));
});

test('conflicting existing salary or identity values require review instead of a ready report',()=>{
 const conflict=globalThis.ApplyflowCore.existingConflict;
 assert(conflict('30-40 LPA','Below 20 LPA'));
 assert(conflict('AlexAlex','Alex'));
 assert(!conflict('+91 98765 01234','+919876501234'));
 assert(!conflict('No, I do not require sponsorship.','No'));
 assert(conflict('Yes, I require sponsorship.','No'));
});

test('confirmed India phone tolerates the native trunk prefix without accepting another number',()=>{
 const p={profile:{phone:'+919876501234'}},f={label:'Phone'};
 assert(!ApplyflowCore.existingConflict('098765 01234','9876501234',f,p));
 assert(ApplyflowCore.existingConflict('098765 01235','9876501234',f,p));
 assert(ApplyflowCore.existingConflict('09876501234','9876501234',{label:'Salary'},p));
 assert(ApplyflowCore.equivalentOption('+91','India',{context:'Phone'},p));
 assert(!ApplyflowCore.equivalentOption('+91','India',{context:'Address'},p));
});
test('form replies survive generated input IDs changing by matching the stable HTML name',()=>{
 const p={profile:{},formAnswers:[{site:'https://form.test/apply',controlId:'country-question',value:'India',questionId:'country'}]};
 assert.equal(answer({site:'https://form.test/apply',controlId:'_r_new_',controlIds:['_r_new_','country-question'],labels:[]},p).value,'India');
 assert.equal(answer({site:'https://other.test/apply',controlIds:['_r_new_','country-question'],labels:[]},p),null);
 assert.equal(answer({site:'https://form.test/apply',controlIds:['_r_new_','different-question'],labels:[]},p),null);
});

test('query-based job targets retain their posting ID',()=>{
 const p={version:2,application:{url:'https://careers.example.test/apply?pid=12345'}};
 assert(targetAllowed(p,'https://careers.example.test/apply?pid=12345&source=test'));
 assert(!targetAllowed(p,'https://careers.example.test/apply?pid=67890'));
});
