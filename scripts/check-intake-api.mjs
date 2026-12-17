import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const base=process.env.APPLYFLOW_TEST_URL||'http://127.0.0.1:5178';
const login=await fetch(base+'/signin-with-chatgpt?return_to=/',{redirect:'manual'});
const cookie=login.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');
async function intake(data){const r=await fetch(base+'/api/intake',{method:'POST',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify(data)});return {status:r.status,...await r.json()}}
const checks=[];
assert.equal((await fetch(base+'/api/intake',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,401);
assert.equal((await intake({action:'job',url:'https://127.0.0.1/'})).status,400);
checks.push('authenticated imports and private-address rejection');
const parsed=await intake({action:'background',text:'Jane Example\njane@example.com\nEducation\nB.Tech, Example University\nProjects\nQueue Lab\n- Implemented a bounded queue in C.\nSkills\nC, Python',source:'QA text fixture'});
assert.equal(parsed.status,200,parsed.error);assert.equal(parsed.candidate.name,'Jane Example');assert.equal(parsed.candidate.projects[0].name,'Queue Lab');checks.push('text extraction proposes facts without saving');
const pdf=await readFile('tmp/qa/career-verified-resume.pdf');const extracted=await intake({action:'extract',name:'resume.pdf',data:pdf.toString('base64')});assert.equal(extracted.status,200,extracted.error);assert.match(extracted.text,/@/);checks.push('PDF text extraction');
const docx=execFileSync('python3',['-c',`import io,zipfile,base64
b=io.BytesIO()
with zipfile.ZipFile(b,'w') as z:z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Jane Example</w:t></w:r></w:p><w:p><w:r><w:t>jane@example.com</w:t></w:r></w:p><w:p><w:r><w:t>Projects</w:t></w:r></w:p><w:p><w:r><w:t>Queue Lab</w:t></w:r></w:p></w:body></w:document>')
print(base64.b64encode(b.getvalue()).decode())`],{encoding:'utf8'}).trim();
const doc=await intake({action:'extract',name:'resume.docx',data:docx});assert.equal(doc.status,200,doc.error);assert.match(doc.text,/Jane Example\njane@example.com\nProjects/);assert.equal((await intake({action:'extract',name:'fake.pdf',data:Buffer.from('not a PDF').toString('base64')})).status,400);checks.push('DOCX paragraph extraction and mismatched-file rejection');
const publicRepo=await intake({action:'background',url:'https://github.com/zeldebro/k8s-autoheal-operator'});assert.equal(publicRepo.status,200,publicRepo.error);assert(publicRepo.candidate.projects.some(p=>p.name==='k8s-autoheal-operator'));assert.equal(publicRepo.candidate.education,'');checks.push('live public GitHub import with missing personal facts left blank');
const feed=await fetch('https://api.ashbyhq.com/posting-api/job-board/linear');assert(feed.ok);const board=await feed.json();const jobURL=board.jobs.find(j=>j.jobUrl&&j.descriptionPlain)?.jobUrl;assert(jobURL);
const job=await intake({action:'job',url:jobURL});assert.equal(job.status,200,job.error);assert(job.job.title);assert(job.job.description.length>100);assert.equal(job.job.url,jobURL);checks.push('live application URL import from Ashby');
console.log(JSON.stringify({ok:true,checks,importedRole:job.job.title,importedRepo:publicRepo.candidate.projects[0].name}));
