import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { defaultLayout } from '../lib/resume.mjs';
const text=await readFile('lib/master-profile.ts','utf8');const profile=JSON.parse(text.split('export const masterProfile: Profile = ')[1].trim().replace(/;\s*$/,''));
const job={title:'Full Stack Engineer',description:'React, Node.js, PostgreSQL, REST APIs, AWS, Docker and OAuth.'};const layout={...defaultLayout(profile,job),template:process.env.RESUME_TEMPLATE||'classic'};
const response=await fetch(process.env.LATEX_COMPILER_URL,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+process.env.LATEX_COMPILER_TOKEN},body:JSON.stringify({profile,layout,job}),signal:AbortSignal.timeout(120000)});
const result=await response.json();if(!response.ok)throw new Error(result.error);if(result.pages!==1)throw new Error('Expected exactly one page.');
await mkdir('output/pdf',{recursive:true});await writeFile('output/pdf/Resume.pdf',Buffer.from(result.pdf,'base64'));await writeFile('output/pdf/Resume.tex',result.latex);
console.log(JSON.stringify({pages:result.pages,font:result.font,projects:layout.projectNames,pdf:'output/pdf/Resume.pdf'}));
