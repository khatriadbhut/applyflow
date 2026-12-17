import { and,eq } from 'drizzle-orm';
import { getDb } from '../../../db';
import { records } from '../../../db/schema';
import { read,list,write,failure } from '../../../lib/server';
import { bad,digest,ingest } from '../../../lib/career-server';
import { event } from '../../../lib/timeline';
import {raiseQuestion,cancelFinishedQuestions,applicationFinished} from '../../../lib/form-question-server';
import {getIntegration,removeIntegration} from '../../../lib/integration-vault';
import '../../../extension/core.js';
import { leadKey,normalizeLead } from '../../../lib/leads.mjs';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
export function OPTIONS(){return new Response(null,{status:204,headers:cors})}
export async function POST(request:Request){try{
  const token=request.headers.get('authorization')?.replace(/^Bearer /,'')||'';if(token.length<40)bad('Pair the extension with Applyflow.',401);
  const pair=await getDb().select().from(records).where(and(eq(records.kind,'pair'),eq(records.id,await digest(token)))).get();if(!pair)bad('Pairing expired or revoked. Pair again.',401);
  const raw=await request.text();if(raw.length>200000)bad('Request too large.',413);const input=JSON.parse(raw);const owner=pair.owner;
  if(input.action==='jobs') {const jobs=await list(owner,'job');return Response.json({jobs:jobs.map(j=>({id:j.id,title:j.title,company:j.company,url:j.url,prepared:!!j.artifact,hasPDF:!!j.artifact?.pdf}))},{headers:cors});}
  if(input.action==='capture') {
    const url=String(input.url||'');const title=String(input.title||'').slice(0,500);const description=String(input.description||'').slice(0,60000);
    if(!/^https?:\/\//.test(url))bad('Open a job page.');return Response.json({ok:true,...await ingest(owner,[normalizeLead({url,title,description,company:'',source:'Browser extension'})])},{headers:cors});
  }
  if(input.action==='resumeJobs'){await cancelFinishedQuestions(owner);const questions=(await list(owner,'formQuestion')).filter(q=>q.state==='answered');return Response.json({questions:questions.map(q=>({id:q.id,applicationId:q.applicationId,snapshotId:q.snapshotId,url:q.field.site,kind:q.kind}))},{headers:cors});}
  const job=await read(owner,'job',String(input.id));if(!job)bad('Choose an application.',404);
  if(input.action==='question')return Response.json(await raiseQuestion(owner,job,input),{headers:cors});
  if(input.action==='resumeAcknowledged'){const q=await read(owner,'formQuestion',String(input.questionId));if(!q||q.applicationId!==job.id||q.snapshotId!==input.snapshotId||q.state!=='answered')bad('Continuation does not match this question.',409);if(q.kind==='verification')await removeIntegration(owner,'form-verification:'+q.id);await write(owner,'formQuestion',q.id,{...q,state:'resumed',resumedAt:new Date().toISOString()});return Response.json({ok:true},{headers:cors});}
  if(input.action==='pack'||input.action==='formContext'){
    if(input.includeVerification===true&&applicationFinished(job))bad('This application is already completed or closed.',409);
    if(!job.artifact)bad('Prepare this application in Applyflow first.');const profile=job.artifact.profileSnapshot||await read(owner,'profile','main');const answers=await read(owner,'answers','main')||[];const artifact=job.artifact;
    const resume=artifact.pdf?{name:`${profile.name.replace(/[^a-z0-9]/gi,'-')}-${job.company.replace(/[^a-z0-9]/gi,'-')}.pdf`,type:'application/pdf',data:artifact.pdf,sha256:await digestBytes(artifact.pdf)}:null;
    const applicationPolicy=await read(owner,'applicationPolicy','main');
    const fieldBindings=job.fieldBindings||[];
    let verification:any=null;if(input.includeVerification===true){const questions=(await list(owner,'formQuestion')).filter(q=>q.applicationId===job.id&&q.snapshotId===(artifact.snapshotId||artifact.createdAt)&&q.kind==='verification'&&q.state==='answered');if(questions.length===1){const q=questions[0],secret=await getIntegration(owner,'form-verification:'+q.id);if(secret.value&&Number(secret.expiresAt)>Date.now())verification={questionId:q.id,controlIds:q.verification.controlIds,value:secret.value};}}
    const pack={version:2,profile,applicationPolicy,verification,fieldBindings,formAnswers:job.formAnswers||[],formProfile:artifact.formProfileSnapshot||{},answers,application:{id:job.id,status:job.status,url:job.url,company:job.company,title:job.title,resume:artifact.resume,coverLetter:artifact.body,snapshotId:artifact.snapshotId||artifact.createdAt,resumeHash:resume?.sha256},resume};if(input.action==='formContext'){const events=await list(owner,'event');const reports=events.filter((e:any)=>e.jobId===job.id&&e.formReport).sort((a:any,b:any)=>(b.at||b.createdAt||'').localeCompare(a.at||a.createdAt||''));return Response.json({application:pack.application,facts:(globalThis as any).ApplyflowCore.candidateFacts(pack),policy:applicationPolicy,manifest:reports[0]?.formReport?.manifest||[],diagnostics:reports[0]?.formReport?.diagnostics||[]},{headers:cors});}return Response.json({pack},{headers:cors});
  }
  if(input.action==='report'){
    const report=input.report;if(!report||!Array.isArray(report.fields)||report.fields.length>500)bad('Invalid fill report.');
    if(input.snapshotId!==(job.artifact?.snapshotId||job.artifact?.createdAt))bad('The resume changed since the extension loaded it. Reload the application pack.',409);
    const reportId='fill-'+await digest(JSON.stringify([job.id,input.snapshotId,report]));
    await event(owner,job.id,'filled',`${Number(report.filled)||0} verified fills; ${(report.unanswered||[]).length} fields need attention.`,{snapshotId:input.snapshotId,formReport:report,url:String(input.url||'').slice(0,2000)},reportId);
    if(report.filled>0&&['Saved','Prepared'].includes(job.status))await write(owner,'job',job.id,{...job,status:'Filled',updatedAt:new Date().toISOString()});
    return Response.json({ok:true},{headers:cors});
  }
  if(input.action==='submission'){
    if(!input.evidence||String(input.evidence).length>5000)bad('Include the confirmation shown by the application site.');
    if(input.snapshotId!==(job.artifact?.snapshotId||job.artifact?.createdAt))bad('Reload the application pack before recording submission.',409);
    const url=String(input.url||'');if(new URL(url).hostname!==new URL(job.url).hostname&&new URL(url).host!==input.approvedHost)bad('Confirm submission on the selected application website.');
    await event(owner,job.id,'submission','Submission confirmation captured by your extension.',{url,evidence:String(input.evidence),evidenceSource:'User-confirmed website receipt'});
    await write(owner,'job',job.id,{...job,status:'Applied',updatedAt:new Date().toISOString()});return Response.json({ok:true},{headers:cors});
  }
  bad('Unsupported assistant action.');
}catch(e){const response=failure(e);for(const [k,v] of Object.entries(cors))response.headers.set(k,v);return response}}
async function digestBytes(base64:string){const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');}
