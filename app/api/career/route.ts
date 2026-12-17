import { z } from 'zod';
import { and,eq } from 'drizzle-orm';
import { getDb } from '../../../db';
import { records } from '../../../db/schema';
import { authorize,read,write,writeIfUnchanged,list,config,failure,readBody } from '../../../lib/server';
import { assessLead,parseMessages,parseLeadInput,leadKey } from '../../../lib/leads.mjs';
import { classifyMail } from '../../../lib/intelligence.mjs';
import { event } from '../../../lib/timeline';
import '../../../extension/core.js';
import { bad,digest,ingest,syncSource,syncGmail,syncTelegram,syncTracxn,importMail,proposeTailoring } from '../../../lib/career-server';
import {integrationConfig,getIntegration} from '../../../lib/integration-vault';
const text=(max=500)=>z.string().max(max);
const sourceSchema=z.object({id:text().optional(),provider:z.enum(['greenhouse','lever','ashby','rss','jsonfeed']),board:z.string().min(1).max(2000),company:text().min(1)}).superRefine((s,ctx)=>{if(['rss','jsonfeed'].includes(s.provider)){try{const u=new URL(s.board);if(u.protocol!=='https:'||u.username||u.password)throw new Error()}catch{ctx.addIssue({code:'custom',path:['board'],message:'Use a public HTTPS feed URL.'})}}else if(!/^[a-zA-Z0-9_-]{1,100}$/.test(s.board))ctx.addIssue({code:'custom',path:['board'],message:'Use the board slug from its careers URL.'})});
const docSchema=z.object({id:text().optional(),title:text().min(1),projectName:text(),source:text(2000),text:text(50000).min(1),verified:z.boolean(),revision:z.number().int().optional()});
export async function GET(){try{
  const user=await authorize();const c=await integrationConfig(user.userId),whatsapp=await getIntegration(user.userId,'whatsapp');const kinds=['lead','source','knowledge','preferences','message','sync','formProfile','applicationPolicy'];
  const values=await Promise.all(kinds.map(k=>list(user.userId,k)));const result=Object.fromEntries(kinds.map((k,i)=>[k,values[i]]));
  const profile=await read(user.userId,'profile','main');const prefs=result.preferences[0]||{};const jobs=await list(user.userId,'job');const applied=new Set(jobs.map(leadKey));
  return Response.json({applicationPolicy:result.applicationPolicy[0]||null,formProfile:result.formProfile[0]||{education:[],employment:[]},leads:result.lead.map((l:any)=>({...l,assessment:profile?assessLead(profile,l,prefs,result.knowledge):null,alreadyTracked:applied.has(l.key)})).sort((a:any,b:any)=>(b.assessment?.score||0)-(a.assessment?.score||0)),sources:result.source,knowledge:result.knowledge,preferences:prefs,messages:result.message.sort((a:any,b:any)=>b.receivedAt.localeCompare(a.receivedAt)),sync:result.sync,connections:{gmail:!!(c.GMAIL_CLIENT_ID&&c.GMAIL_CLIENT_SECRET&&c.GMAIL_REFRESH_TOKEN),telegram:!!(c.TELEGRAM_BOT_TOKEN&&c.TELEGRAM_CHAT_IDS),tracxn:!!(c.TRACXN_API_URL&&c.TRACXN_API_TOKEN),whatsapp:!!(whatsapp.hookId&&whatsapp.verifyToken&&whatsapp.appSecret),model:!!(c.OLLAMA_URL&&c.OLLAMA_MODEL),compiler:!!(c.LATEX_COMPILER_URL&&c.LATEX_COMPILER_TOKEN)}},{headers:{'Cache-Control':'no-store'}});
}catch(e){return failure(e)}}
export async function POST(request:Request){try{
  const user=await authorize(request);const owner=user.userId;const input=await readBody(request);const now=new Date().toISOString();
  if(input.action==='saveFieldPlan'){
    const data=z.object({id:text(),snapshotId:text(),bindings:z.array(z.object({site:z.string().url().max(2000),controlId:text(),label:text(1000),sourceId:text(),option:text(2000).optional(),relation:z.enum(['alias','category']).optional(),reviewed:z.boolean().optional(),reason:text(2000).optional()})).max(200)}).parse(input);
    const job=await read(owner,'job',data.id);if(!job)bad('Application not found.',404);if(data.snapshotId!==(job.artifact?.snapshotId||job.artifact?.createdAt))bad('The application snapshot changed.',409);
    const pack={profile:job.artifact.profileSnapshot,formProfile:job.artifact.formProfileSnapshot||{},answers:await read(owner,'answers','main')||[],application:job};const core=(globalThis as any).ApplyflowCore;
    const events=(await list(owner,'event')).filter(e=>e.jobId===job.id&&e.snapshotId===data.snapshotId&&e.formReport);
    for(const binding of data.bindings){const value=core.answer({controlId:binding.controlId,site:binding.site,label:binding.label,labels:[binding.label]},{...pack,fieldBindings:[binding]});if(!value)bad('The field plan contains an unsupported fact or option.',422);if(binding.option&&!events.some(e=>(e.formReport.diagnostics||[]).some((d:any)=>d.label===binding.label&&d.options?.includes(binding.option))||(e.formReport.manifest||[]).some((f:any)=>f.controlId===binding.controlId&&f.options?.includes(binding.option))))bad('The chosen option was not observed on this application form.',422);}
    const next={...job,fieldBindings:data.bindings,updatedAt:now};if(!await writeIfUnchanged(owner,'job',job.id,job,next))bad('The application changed while saving its answer plan.',409);return Response.json({ok:true});
  }
  if(input.action==='saveApplicationPolicy'){const data=z.object({communications:z.object({recruiting:z.boolean(),marketing:z.boolean()}),internships:z.object({preferredMonths:z.number().int().min(1).max(24),allowImmediateShorter:z.boolean(),avoidNextSummer:z.boolean()}),prioritizeFullTime:z.boolean()}).parse(input.data);await write(owner,'applicationPolicy','main',{...data,id:'main',updatedAt:now});return Response.json({ok:true});}
  if(input.action==='saveFormProfile'){const month=z.string().regex(/^$|^\d{4}-\d{2}$/);const base={startMonth:month.optional(),endMonth:month.optional(),current:z.boolean().optional()};const data=z.object({education:z.array(z.object({...base,institution:text(),degree:text(),field:text()})).max(10),employment:z.array(z.object({...base,company:text(),title:text(),city:text(),description:text(10000)})).max(20)}).parse(input.data);await write(owner,'formProfile','main',{...data,id:'main'});return Response.json({ok:true});}
  if(input.action==='savePreferences'){
    const data=z.object({roles:z.array(text(100)).max(20),locations:z.array(text(100)).max(20),remoteOnly:z.boolean(),graduationYear:z.number().int().min(1950).max(2100).nullable(),yearsExperience:z.number().min(0).max(60).nullable()}).parse(input.data);
    await write(owner,'preferences','main',{...data,id:'main'});return Response.json({ok:true});
  }
  if(input.action==='saveSource') {const data=sourceSchema.parse(input.data);const old=(await list(owner,'source')).find(s=>s.provider===data.provider&&s.board===data.board);const source={...old,...data,id:old?.id||data.id||crypto.randomUUID()};await write(owner,'source',source.id,source);return Response.json({ok:true,source});}
  if(input.action==='syncSource'){const source=await read(owner,'source',String(input.id));if(!source)bad('Source not found.',404);return Response.json({ok:true,...await syncSource(owner,source)});}
  if(input.action==='removeSource'||input.action==='removeDocument') {const kind=input.action==='removeSource'?'source':'knowledge';await getDb().delete(records).where(and(eq(records.owner,owner),eq(records.kind,kind),eq(records.id,String(input.id))));return Response.json({ok:true});}
  if(input.action==='importLeads'){const data=z.object({text:text(200000),source:z.string().min(1).max(100)}).parse(input);let items;try{items=parseLeadInput(data.text,data.source)}catch(e){bad((e as Error).message)}if(!items.length)bad('No application links found. Include the original job URL.');return Response.json({ok:true,...await ingest(owner,items)});}
  if(input.action==='setApplicationRoute'){
    const data=z.object({id:text(),kind:z.enum(['job','lead']),method:z.enum(['email','web_form','linkedin','unverified']),target:text(2000),sourceUrl:z.string().url().max(2000),reason:text(2000).min(1),blocker:text(3000).default(''),reviewState:z.enum(['ready','blocked','excluded']).optional()}).parse(input);
    const old=await read(owner,data.kind,data.id);if(!old)bad('Opportunity not found.',404);
    if(data.method==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.target))bad('Enter the verified hiring email.');
    if(['web_form','linkedin'].includes(data.method)){const u=new URL(data.target);if(u.protocol!=='https:'||u.username||u.password)bad('Enter the verified HTTPS hiring destination.');}
    const applicationRoute={method:data.method,target:data.target,sourceUrl:data.sourceUrl,reason:data.reason,blocker:data.blocker,verifiedAt:now};
    await write(owner,data.kind,old.id,{...old,applicationRoute,reviewState:data.reviewState||old.reviewState,updatedAt:now});
    if(data.kind==='job'&&old.originLeadId){const lead=await read(owner,'lead',old.originLeadId);if(lead)await write(owner,'lead',lead.id,{...lead,applicationRoute});}
    return Response.json({ok:true});
  }
  if(input.action==='verifyLead'){
    const old=await read(owner,'lead',String(input.id));if(!old)bad('Lead not found.',404);
    const data=z.object({title:text().min(1),company:text().min(1),location:text(),description:text(60000).min(1),url:z.string().url().max(2000),availability:z.enum(['open','closed']),reason:text(2000).min(1)}).parse(input.data);
    const target=new URL(data.url);if(target.protocol!=='https:'||target.username||target.password)bad('Use the public HTTPS hiring page.');
    const next={...old,...data,sourceDescription:old.sourceDescription||old.description,key:leadKey(data),lastChecked:now,needsReview:false,verification:{sourceUrl:data.url,at:now,reason:data.reason}};
    await write(owner,'lead',old.id,next);return Response.json({ok:true,lead:next});
  }
  if(input.action==='updateLead') {const old=await read(owner,'lead',String(input.id));if(!old)bad('Lead not found.',404);const data=z.object({title:text(),company:text(),location:text(),description:text(60000),contactEmail:z.string().email().or(z.literal('')),state:z.enum(['new','saved','dismissed']).optional()}).parse(input.data);await write(owner,'lead',old.id,{...old,...data});return Response.json({ok:true});}
  if(input.action==='dismissLead'){const old=await read(owner,'lead',String(input.id));if(!old)bad('Lead not found.',404);await write(owner,'lead',old.id,{...old,state:input.restore?'new':'dismissed'});return Response.json({ok:true});}
  if(input.action==='promoteLead') {
    const lead=await read(owner,'lead',String(input.id));if(!lead)bad('Lead not found.',404);if(!lead.company?.trim()||!lead.title?.trim())bad('Review the role and company first.');
    const old=(await list(owner,'job')).find(j=>leadKey(j)===lead.key);const job=old||{...lead,id:crypto.randomUUID(),status:'Saved',createdAt:now,updatedAt:now,originLeadId:lead.id};if(!old){await write(owner,'job',job.id,job);await event(owner,job.id,'saved',`Saved from ${lead.source}.`);}
    await write(owner,'lead',lead.id,{...lead,state:'saved',applicationId:job.id});return Response.json({ok:true,job,existing:!!old});
  }
  if(input.action==='saveDocument'){
    const data=docSchema.parse(input.data);const id=data.id||crypto.randomUUID();const old=await read(owner,'knowledge',id);if(old&&data.revision!==old.revision)bad('This evidence changed in another tab. Reload before saving.',409);
    const document={...data,id,revision:(old?.revision||0)+1,updatedAt:now};if(old){if(!await writeIfUnchanged(owner,'knowledge',id,old,document))bad('This evidence changed while saving. Reload before editing.',409);}else await write(owner,'knowledge',id,document);return Response.json({ok:true,document});
  }
  if(input.action==='tailor'){
    const profile=await read(owner,'profile','main');if(!profile)bad('Save your profile first.');const job=input.id?await read(owner,'job',String(input.id)):z.object({title:text(),description:text(60000)}).parse(input.job);if(!job)bad('Application not found.',404);
    const chosen=z.array(text()).max(6).parse(input.projectNames||[]);return Response.json({ok:true,...await proposeTailoring(owner,profile,job,chosen)});
  }
  if(input.action==='syncGmail')return Response.json({ok:true,...await syncGmail(owner)});
  if(input.action==='syncTelegram')return Response.json({ok:true,...await syncTelegram(owner)});
  if(input.action==='syncTracxn')return Response.json({ok:true,...await syncTracxn(owner)});
  if(input.action==='importMail'){
    const m=z.object({from:text(),subject:text(1000),body:text(50000),at:text().optional()}).parse(input.message);return Response.json({ok:true,...await importMail(owner,{...m,provider:'Pasted email',at:m.at||now})});
  }
  if(input.action==='applyMail'){
    const m=await read(owner,'message',String(input.id));if(!m)bad('Message not found.',404);if(m.state==='accepted')return Response.json({ok:true,alreadyAccepted:true});
    const job=await read(owner,'job',String(input.jobId||m.jobId));if(!job)bad('Choose the application this message belongs to.');
    const classification=classifyMail(m,[job]);const next=input.updateStatus&&classification.suggestedStage?classification.suggestedStage:job.status;
    await event(owner,job.id,m.kind==='confirmation'?'confirmation':'reply',m.subject,{sender:m.from,snippet:m.body?.slice(0,5000)||m.snippet,providerId:m.providerId,threadId:m.threadId,evidenceSource:m.provider},'message-'+m.id+'-'+job.id);
    await write(owner,'job',job.id,{...job,status:next,gmailThreadId:m.provider==='Gmail'?m.threadId:job.gmailThreadId,updatedAt:now});
    await write(owner,'message',m.id,{...m,state:'accepted',jobId:job.id,acceptedAt:now});return Response.json({ok:true});
  }
  if(input.action==='dismissMail'){const m=await read(owner,'message',String(input.id));if(!m)bad('Message not found.',404);await write(owner,'message',m.id,{...m,state:'dismissed'});return Response.json({ok:true});}
  if(input.action==='recordProgress'){
    const data=z.object({id:text(),status:text(80).min(1),note:text(5000).min(1),followUp:text(10).optional()}).parse(input);const job=await read(owner,'job',data.id);if(!job)bad('Application not found.',404);
    await write(owner,'job',job.id,{...job,status:data.status,followUp:data.followUp??job.followUp,updatedAt:now});await event(owner,job.id,'status',`${job.status} → ${data.status}: ${data.note}`,{evidenceSource:'Your update'});return Response.json({ok:true});
  }
  if(input.action==='createPairing'){
    // Revoking prior pairings makes disconnect/reconnect deterministic.
    for(const old of await list(owner,'pair'))await getDb().delete(records).where(and(eq(records.owner,owner),eq(records.kind,'pair'),eq(records.id,old.id)));
    const token=crypto.randomUUID()+crypto.randomUUID();const id=await digest(token);await write(owner,'pair',id,{id,createdAt:now});return Response.json({ok:true,token,origin:new URL(request.url).origin});
  }
  if(input.action==='revokeInbox'){await getDb().delete(records).where(and(eq(records.owner,owner),eq(records.kind,'inboxKey')));return Response.json({ok:true});}
  if(input.action==='revokePairing'){await getDb().delete(records).where(and(eq(records.owner,owner),eq(records.kind,'pair')));return Response.json({ok:true});}
  if(input.action==='createWebhook'){
    const token=crypto.randomUUID()+crypto.randomUUID();const id=await digest(token);await write(owner,'inboxKey',id,{id,createdAt:now});return Response.json({ok:true,token,url:new URL('/api/inbox',request.url).href});
  }
  if(input.action==='exportData'){
    const kinds=['profile','job','event','resume','answers','lead','source','knowledge','preferences','message','formProfile','applicationPolicy','desk'];const values=await Promise.all(kinds.map(k=>list(owner,k)));return Response.json({version:2,exportedAt:now,data:Object.fromEntries(kinds.map((k,i)=>[k,values[i]]))});
  }
  bad('Unknown career action.');
}catch(e){return failure(e)}}
