import test from 'node:test';import assert from 'node:assert/strict';
import {classifyInput,contactRows,rowIssues,draftsCSV} from '../lib/desk.mjs';
test('one intake distinguishes contacts, job URLs and background without requiring a mode',()=>{
 assert.equal(classifyInput('https://github.com/person'),'background-link');assert.equal(classifyInput('https://jobs.lever.co/company/id'),'job-link');assert.equal(classifyInput('','resume.pdf'),'background');assert.equal(classifyInput('Role,Company,Email\nEngineer,Acme,person@acme.com'),'batch');assert.equal(classifyInput('Education\nCollege\nme@example.com\nTechnical skills\nPython'),'background');assert.equal(classifyInput('{"name":"Me","projects":[]}','resume.json'),'profile-json');
});
test('contact CSV keeps role, recipient and full multiline JD distinct and flags missing fields',()=>{
 const rows=contactRows('Recruiter Email,Job Title,Company Name,Job Description,Application URL\n"a@company.com","Backend Engineer","Company","Build APIs, queues\nand tests","https://company.com/jobs/1"\n"wrong","ML Engineer","","Python",');assert.equal(rows.length,2);assert.equal(rows[0].title,'Backend Engineer');assert.equal(rows[0].contactEmail,'a@company.com');assert.equal(rows[0].description,'Build APIs, queues\nand tests');assert.deepEqual(rowIssues(rows[0]),[]);assert.deepEqual(rowIssues(rows[1]),['Company missing','Check email']);assert.equal(rows[1].url,'');
});
test('mail-draft CSV escapes formula prefixes and multiline quotes without implying sent status',()=>{
 const csv=draftsCSV([{company:'=UNTRUSTED()',title:'Engineer',contactEmail:'x@example.com',state:'prepared',artifact:{subject:'Hello "team"',body:'A\nB'}}]);assert(csv.includes("'=UNTRUSTED()"));assert(csv.includes('Hello ""team""'));assert(csv.includes('"A\nB"'));assert(!csv.includes('sent'));
});
