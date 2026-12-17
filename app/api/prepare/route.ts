import { authorize, read, write, writeIfUnchanged, failure, readBody } from '../../../lib/server';
import { prepare } from '../../../lib/domain.mjs';
import { defaultLayout, resumeLatex } from '../../../lib/resume.mjs';
import { event } from '../../../lib/timeline';
import { digest } from '../../../lib/career-server';
import { hasJobDescription } from '../../../lib/intake.mjs';
export async function POST(request:Request){try{
  const user=await authorize(request);const {id}=await readBody(request);
  const profile=await read(user.userId,'profile','main');const job=await read(user.userId,'job',String(id));
  if(!profile||!job)return Response.json({error:'Save your profile and job first.'},{status:400});
  if(!hasJobDescription(job.description))return Response.json({error:'Read and save the actual job description before preparing this application.'},{status:422});
  let artifact;try{artifact={...prepare(profile,job),layout:defaultLayout(profile,job),latex:resumeLatex(profile,defaultLayout(profile,job),job)}}catch(e){return Response.json({error:(e as Error).message},{status:400})}
  const formProfile=await read(user.userId,'formProfile','main');
  artifact={...artifact,profileSnapshot:profile,formProfileSnapshot:formProfile,snapshotId:await digest(JSON.stringify({profile,formProfile,layout:artifact.layout,job:{title:job.title,description:job.description}}))};
  const history=[...(job.history||[]),...(job.artifact?[job.artifact]:[])].slice(-10);
  if(!await writeIfUnchanged(user.userId,'job',job.id,job,{...job,artifact,history,status:['Saved','Prepared'].includes(job.status)?'Prepared':job.status,needsReview:false,updatedAt:new Date().toISOString()}))return Response.json({error:'The application changed while preparing. Try again.'},{status:409});
  await event(user.userId,job.id,'prepared','Prepared a tailored resume and email draft.');
  return Response.json({ok:true,artifact});
}catch(e){return failure(e)}}
