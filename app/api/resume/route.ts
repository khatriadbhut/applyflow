import { z } from 'zod';
import { authorize,read,write,writeIfUnchanged,list,config,failure,readBody } from '../../../lib/server';
import { digest } from '../../../lib/career-server';
import { evidenceIndex,validateProposal,resumeChecks } from '../../../lib/intelligence.mjs';
import { prepare } from '../../../lib/domain.mjs';
import { resumeLatex } from '../../../lib/resume.mjs';
import { event } from '../../../lib/timeline';
import { hasJobDescription } from '../../../lib/intake.mjs';
const layoutSchema=z.object({sections:z.array(z.enum(['education','experience','projects','skills','achievements','leadership'])).max(6).refine(a=>new Set(a).size===a.length),projectNames:z.array(z.string().max(500)).max(6).refine(a=>new Set(a).size===a.length),bullets:z.number().int().min(1).max(3),includeSchool:z.boolean(),template:z.enum(['classic','modern']).default('classic'),projectBullets:z.record(z.array(z.string().min(1).max(3000)).max(3)).optional(),sourceIds:z.array(z.string().max(500)).max(100).optional(),reviewed:z.boolean().optional()});
export async function POST(request:Request){try{
 const user=await authorize(request);const input=await readBody(request);const layout=layoutSchema.parse(input.layout);
 const profile=await read(user.userId,'profile','main');const job=input.id?await read(user.userId,'job',String(input.id)):null;
 if(!profile?.name)return Response.json({error:'Save your profile first.'},{status:400});
 if(input.id&&!job)return Response.json({error:'Application not found.'},{status:404});
 if(job&&!hasJobDescription(job.description))return Response.json({error:'Read and save the actual job description before tailoring this application resume.'},{status:422});
 const target=job||{description:typeof input.targetJD==='string'?input.targetJD.slice(0,60000):''};
 if(layout.projectNames.some(name=>!profile.projects.some((p:any)=>p.name===name)))return Response.json({error:'A selected project no longer exists. Choose projects again.'},{status:409});
 const evidence=evidenceIndex(profile,await list(user.userId,'knowledge'));
 if(layout.projectBullets){
   const proposal={projects:Object.entries(layout.projectBullets).map(([name,bullets])=>({name,bullets,sourceIds:layout.sourceIds||[]}))};
   const check=validateProposal(proposal,evidence);if(!check.ok)return Response.json({error:'A rewrite contains unsupported claims.',details:check.errors},{status:422});
   const changed=proposal.projects.some(p=>p.bullets.some(b=>!evidence.some(f=>f.entry===p.name&&f.text.includes(b))));
   if(changed&&!layout.reviewed)return Response.json({error:'Review generated rewrites before exporting.'},{status:422});
 }
 const formProfile=await read(user.userId,'formProfile','main');
 if(job&&input.baseSnapshotId!==undefined&&input.baseSnapshotId!==(job.artifact?.snapshotId||null))return Response.json({error:'This application has a newer resume in another tab. Reload before exporting.'},{status:409});
 const snapshotId=await digest(JSON.stringify({profile,formProfile,layout,target}));
 let result:any={profileSnapshot:profile,formProfileSnapshot:formProfile,latex:resumeLatex(profile,layout,target),layout,snapshotId,checks:resumeChecks(profile,layout,target),evidence:evidence.filter(f=>(layout.sourceIds||[]).includes(f.id)),createdAt:new Date().toISOString(),source:profile.source};
 if(input.compile){
  const c=config();if(!c.LATEX_COMPILER_URL||!c.LATEX_COMPILER_TOKEN)return Response.json({error:'The LaTeX compiler is not configured. Download the .tex file, or start the included local compiler. See Integrations.'},{status:503});
  const r=await fetch(c.LATEX_COMPILER_URL,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${c.LATEX_COMPILER_TOKEN}`},body:JSON.stringify({profile,layout,job:target}),signal:AbortSignal.timeout(55000)});
  if(!r.ok)return Response.json({error:r.status===422?'This selection exceeds one page at 9pt. Remove a project, section, or bullet and compile again.':'The LaTeX compiler could not complete the resume. Check that it is running.'},{status:r.status===422?422:502});
  const compiled:any=await r.json();
  if(compiled.pages!==1||typeof compiled.pdf!=='string'||compiled.pdf.length>1500000)return Response.json({error:'The compiler did not return a verified one-page PDF.'},{status:502});
  result={...result,pdf:compiled.pdf,pages:compiled.pages,font:compiled.font,latex:compiled.latex,pdfChecks:compiled.checks,pdfHash:compiled.sha256};
 }
 if(job){const current=await read(user.userId,'job',job.id);if((current?.artifact?.snapshotId||null)!==(job.artifact?.snapshotId||null))return Response.json({error:'A newer resume was saved while compiling. Reload the application.'},{status:409});const artifact={...prepare(profile,job,layout),...result};const next={...current,artifact,history:[...(current.history||[]),...(current.artifact?[current.artifact]:[])].slice(-10),status:['Saved','Prepared'].includes(current.status)?'Prepared':current.status,updatedAt:new Date().toISOString()};if(!await writeIfUnchanged(user.userId,'job',job.id,current,next))return Response.json({error:'The application changed while saving. Retry with its latest version.'},{status:409});await event(user.userId,job.id,'resume',input.compile?'Compiled and verified a one-page LaTeX resume.':'Saved a LaTeX resume snapshot.');}
 else await write(user.userId,'resume','main',result);
 return Response.json({ok:true,...result});
}catch(e){return failure(e)}}
