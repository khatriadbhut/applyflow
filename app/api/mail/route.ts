import { authorize,read,write,failure,readBody } from '../../../lib/server';
import {integrationConfig} from '../../../lib/integration-vault';
import { getDb } from '../../../db';
import { records } from '../../../db/schema';
import { and,eq } from 'drizzle-orm';
export async function POST(request:Request){try{
 const user=await authorize(request);const {id,action,threadId}=await readBody(request);const c=await integrationConfig(user.userId);
 const job=await read(user.userId,'job',String(id));if(!job)return Response.json({error:'Application not found.'},{status:404});
 if(!c.GMAIL_REFRESH_TOKEN||!c.GMAIL_CLIENT_ID||!c.GMAIL_CLIENT_SECRET)return Response.json({error:'Configure Gmail with gmail.send and gmail.readonly permissions to track replies.'},{status:503});
 const tr=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:c.GMAIL_CLIENT_ID,client_secret:c.GMAIL_CLIENT_SECRET,refresh_token:c.GMAIL_REFRESH_TOKEN,grant_type:'refresh_token'}),signal:AbortSignal.timeout(15000)});
 const token:any=await tr.json();if(!tr.ok||!token.access_token)return Response.json({error:'Gmail authorization failed.'},{status:502});
 async function gmail(path:string){const r=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/'+path,{headers:{Authorization:`Bearer ${token.access_token}`},signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Response(JSON.stringify({error:'Gmail could not read messages. Check gmail.readonly access and the thread ID.'}),{status:502,headers:{'Content-Type':'application/json'}});return r.json() as Promise<any>}
 if(action==='search'){
  if(!job.contactEmail)return Response.json({error:'Add the recruiter email to search for replies.'},{status:400});
  const q=`{from:${job.contactEmail} to:${job.contactEmail}} newer_than:1y`;
  const list=await gmail('messages?maxResults=10&q='+encodeURIComponent(q));const ids=[...new Set((list.messages||[]).map((m:any)=>m.threadId))].slice(0,5);
  const threads=await Promise.all(ids.map(async(t)=>{const result=await gmail('threads/'+encodeURIComponent(String(t))+'?format=metadata');const msg=result.messages?.at(-1);const h=msg?.payload?.headers||[];return {id:t,subject:h.find((x:any)=>x.name.toLowerCase()==='subject')?.value||'(No subject)',snippet:msg?.snippet||''}}));
  return Response.json({threads});
 }
 const selected=action==='link'?threadId:job.gmailThreadId;
 if(typeof selected!=='string'||! /^[a-zA-Z0-9_-]{5,100}$/.test(selected))return Response.json({error:'Link a Gmail conversation first. Use Find replies to choose it.'},{status:400});
 const thread=await gmail('threads/'+encodeURIComponent(selected)+'?format=full');
 const values=(thread.messages||[]).filter((m:any)=>!(m.labelIds||[]).some((l:string)=>['DRAFT','SPAM','TRASH'].includes(l))).map((m:any)=>{const h=m.payload?.headers||[];const header=(n:string)=>h.find((x:any)=>x.name.toLowerCase()===n)?.value||'';return {id:'gmail-'+job.id+'-'+m.id,jobId:job.id,type:(m.labelIds||[]).includes('SENT')?'email':'reply',text:header('Subject'),at:new Date(Number(m.internalDate)||Date.now()).toISOString(),sender:header('From'),snippet:m.snippet||'',threadId:selected,providerId:m.id}});
 if(values.length)await getDb().batch(values.map((v:any)=>getDb().insert(records).values({owner:user.userId,kind:'event',id:v.id,data:JSON.stringify(v),updated:new Date().toISOString()}).onConflictDoNothing()));
 await write(user.userId,'job',job.id,{...job,gmailThreadId:selected,lastMailSync:new Date().toISOString()});
 return Response.json({ok:true,count:values.length});
}catch(e){return failure(e)}}
