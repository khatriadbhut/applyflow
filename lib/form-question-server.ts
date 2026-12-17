import {z} from 'zod';
import {list,read,write,writeIfUnchanged} from './server';
import {bad,digest} from './career-server';
import {questionDecision} from './form-questions.mjs';
import {event} from './timeline';
import {saveIntegration,removeIntegration} from './integration-vault';
const fieldSchema=z.object({label:z.string().min(1).max(1000),controlId:z.string().max(500).default(''),context:z.string().max(2000).default(''),site:z.string().url().max(2000),required:z.boolean(),type:z.string().max(100).default('text'),options:z.array(z.string().max(1000)).max(300).default([])});
export const applicationFinished=(job:any)=>['Paused','Applied','Assessment','Interviewing','Offer','Rejected','Withdrawn','Archived'].includes(job?.status);
export async function cancelFinishedQuestions(owner:string){
 const jobs=new Map((await list(owner,'job')).map(j=>[j.id,j]));
 for(const q of await list(owner,'formQuestion'))if(['pending','answered'].includes(q.state)&&applicationFinished(jobs.get(q.applicationId))){
  if(q.kind==='verification')await removeIntegration(owner,'form-verification:'+q.id);
  await write(owner,'formQuestion',q.id,{...q,state:'cancelled',cancelledAt:new Date().toISOString(),reason:'Application already completed or closed.'});
 }
}
export async function raiseQuestion(owner:string,job:any,input:any){
 if(applicationFinished(job))bad('This application is already completed or closed.',409);
 if(input.snapshotId!==(job.artifact?.snapshotId||job.artifact?.createdAt))bad('Reload the current application before asking a question.',409);
 const field=fieldSchema.parse(input.field);const url=new URL(field.site);if(!/^https?:$/.test(url.protocol)||url.username||url.password)bad('Invalid question destination.');
 const profile=job.artifact?.profileSnapshot||await read(owner,'profile','main');
 const pack={profile,application:job,formProfile:job.artifact?.formProfileSnapshot||{},answers:await read(owner,'answers','main')||[],applicationPolicy:await read(owner,'applicationPolicy','main'),formAnswers:job.formAnswers||[],fieldBindings:job.fieldBindings||[]};
 const verification=input.kind==='verification'?z.object({controlIds:z.array(z.string().min(1).max(500)).min(1).max(32),length:z.number().int().min(4).max(32)}).parse(input.verification):null;
 const decision=verification?{kind:'ask',reason:'The application website requires a one-time verification code.'}:questionDecision(field,pack,input.review);
 if(decision.kind!=='ask')return {ok:true,decision};
 const id='question-'+await digest(JSON.stringify([job.id,input.snapshotId,field.site,field.controlId||field.label]));
 const old=await read(owner,'formQuestion',id);if(old)return {ok:true,question:old,decision};
 const question={id,applicationId:job.id,snapshotId:input.snapshotId,company:job.company,role:job.title,field,kind:verification?'verification':'candidate_fact',verification,whyMissing:decision.reason,state:'pending',createdAt:new Date().toISOString(),resumeStatus:job.status};
 await write(owner,'formQuestion',id,question);await event(owner,job.id,'question','Application paused for missing information.',{questionId:id,label:field.label});return {ok:true,question,decision};
}
export async function answerQuestion(owner:string,id:string,value:string){
 const question=await read(owner,'formQuestion',id);if(!question)bad('Question not found.',404);
 if(question.state!=='pending')bad('This question has already been answered.',409);
 if(!value.trim()||value.length>10000)bad('Enter an answer under 10,000 characters.');
 const job=await read(owner,'job',question.applicationId);if(!job)bad('Application no longer exists.',404);
 if(applicationFinished(job))bad('This application is already completed or closed.',409);
 if(question.snapshotId!==(job.artifact?.snapshotId||job.artifact?.createdAt))bad('The application changed. Review the current question instead of answering a stale one.',409);
 if(question.kind==='verification'){
  const code=value.trim().replace(/\s/g,'');if(code.length!==question.verification.length||!/^[a-z0-9]+$/i.test(code))bad('Enter the verification code exactly as shown in the email.');
  await saveIntegration(owner,'form-verification:'+id,{value:code,expiresAt:String(Date.now()+5*60*1000)});
  await write(owner,'formQuestion',id,{...question,state:'answered',answeredAt:new Date().toISOString()});
  await event(owner,job.id,'answer','One-time verification supplied; continuation is queued.',{questionId:id});return {ok:true,applicationId:job.id,resumeQueued:true};
 }
 const answer={questionId:id,...question.field,value:value.trim(),source:'User reply',answeredAt:new Date().toISOString()};
 const next={...job,formAnswers:[...(job.formAnswers||[]).filter((a:any)=>a.questionId!==id),answer],updatedAt:new Date().toISOString()};
 if(!await writeIfUnchanged(owner,'job',job.id,job,next))bad('The application changed while saving. Retry with its latest version.',409);
 await write(owner,'formQuestion',id,{...question,state:'answered',answeredAt:answer.answeredAt});
 await event(owner,job.id,'answer','Missing information supplied; continuation is queued.',{questionId:id});return {ok:true,applicationId:job.id,resumeQueued:true};
}
export async function pendingQuestions(owner:string){await cancelFinishedQuestions(owner);return (await list(owner,'formQuestion')).filter(q=>q.state==='pending').sort((a,b)=>a.createdAt.localeCompare(b.createdAt));}
