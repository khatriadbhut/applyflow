import test from 'node:test';
import assert from 'node:assert/strict';
import {applicationCategory,trackerRows,trackerCSV} from '../lib/application-tracker.mjs';
test('hiring route is distinct from discovery source and a contact email alone does not establish email application',()=>{
 assert.equal(applicationCategory({source:'WhatsApp',contactEmail:'recruiter@example.test'}),'Unverified');
 assert.equal(applicationCategory({source:'WhatsApp',applicationRoute:{method:'email'}}),'Email');
});
test('tracker deduplicates promoted leads and keeps blocked emails separate from actual sends',()=>{
 const lead={id:'lead',url:'https://example.test/jobs/1',title:'Engineer',company:'Example',source:'WhatsApp'};
 const rows=trackerRows({leads:[lead],jobs:[{...lead,id:'job',originLeadId:'lead',status:'Awaiting approval',applicationRoute:{method:'email',target:'jobs@example.test'}}]});
 assert.equal(rows.length,1);assert.equal(rows[0].category,'Email');assert.equal(rows[0].status,'Awaiting approval');assert.equal(rows[0].deliveryStatus,'');assert.equal(rows[0].providerId,'');
 const sent=trackerRows({jobs:[{...lead,status:'Applied'}],deliveries:[{jobId:'lead',status:'sent',providerId:'receipt'}]});assert.equal(sent[0].deliveryStatus,'sent');assert.equal(sent[0].providerId,'receipt');
});
test('promotional channels are not applications and CSV protects formulas and multiline data',()=>{
 const rows=trackerRows({leads:[{id:'x',url:'https://whatsapp.com/channel/promo',company:'=HYPERLINK("bad")',title:'A\nB'}]});
 assert.equal(rows[0].category,'Not an application');assert.equal(rows[0].status,'Source link only');
 const csv=trackerCSV(rows);assert(csv.includes("'=HYPERLINK"));assert(csv.includes('"A\nB"'));
});

test('reviewed eligibility gaps and execution blockers are distinct from unreviewed roles',()=>{
 const base={id:'gap',url:'https://example.test/jobs/42',company:'Example',title:'Engineer'};
 assert.equal(trackerRows({leads:[{...base,reviewState:'excluded'}]})[0].status,'Not eligible');
 assert.equal(trackerRows({leads:[{...base,reviewState:'blocked'}]})[0].status,'Blocked');
 assert.equal(trackerRows({leads:[{...base,reviewState:'ready'}]})[0].status,'Ready for preparation');
 assert.equal(trackerRows({leads:[{...base,availability:'closed',reviewState:'blocked'}]})[0].status,'Closed');
});
