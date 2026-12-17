import { authorize, read, write, failure, readBody } from '../../../lib/server';
import {integrationConfig} from '../../../lib/integration-vault';
import { event } from '../../../lib/timeline';
import { getDb } from '../../../db';
import { deliveries } from '../../../db/schema';
import { and, eq } from 'drizzle-orm';
import { buildMime, base64 } from '../../../lib/mail';
export async function POST(request:Request){try{
  const user=await authorize(request);const {id,to,subject,body,snapshotId,pdfHash}=await readBody(request);const c=await integrationConfig(user.userId);
  if(!(c.GMAIL_CLIENT_ID&&c.GMAIL_CLIENT_SECRET&&c.GMAIL_REFRESH_TOKEN))return Response.json({error:'Gmail is not configured. Set the server credentials in Integrations; you can export an email draft now.'},{status:503});
  const job=await read(user.userId,'job',String(id));if(!job?.artifact)return Response.json({error:'Prepare this application first.'},{status:400});
  if(['Paused','Applied','Rejected','Withdrawn','Archived'].includes(job.status))return Response.json({error:'This application is paused, completed or closed.'},{status:409});
  if(snapshotId!==undefined&&snapshotId!==job.artifact.snapshotId||pdfHash!==undefined&&pdfHash!==job.artifact.pdfHash)return Response.json({error:'The application resume changed. Review the current attachment before sending.'},{status:409});
  if(typeof to!=='string'||typeof subject!=='string'||typeof body!=='string'||body.length>30000)return Response.json({error:'Check your email fields.'},{status:400});
  let mime;try{mime=buildMime(to,subject,body,job.artifact.resume,job.artifact.pdf)}catch(e){return Response.json({error:(e as Error).message},{status:400})}
  const where=and(eq(deliveries.owner,user.userId),eq(deliveries.jobId,job.id));
  const tokenResponse=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:c.GMAIL_CLIENT_ID!,client_secret:c.GMAIL_CLIENT_SECRET!,refresh_token:c.GMAIL_REFRESH_TOKEN!,grant_type:'refresh_token'}),signal:AbortSignal.timeout(15000)});
  const token:any=await tokenResponse.json();if(!tokenResponse.ok||!token.access_token)return Response.json({error:'Gmail authorization failed. Reconnect the sending account.'},{status:502});
  const claimed=await getDb().insert(deliveries).values({owner:user.userId,jobId:job.id,status:'sending',updated:new Date().toISOString()}).onConflictDoNothing().returning();
  if(!claimed.length)return Response.json({error:'A send was already attempted for this application. Check Gmail Sent and the delivery log before sending again.'},{status:409});
  try{
    const response=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{Authorization:`Bearer ${token.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({raw:base64(mime).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}),signal:AbortSignal.timeout(20000)});
    const result:any=await response.json();
    if(!response.ok||!result.id){await getDb().update(deliveries).set({status:'failed',updated:new Date().toISOString()}).where(where);return Response.json({error:'Gmail rejected the message. Check your account and delivery log. Nothing has been marked applied.'},{status:502});}
    await getDb().update(deliveries).set({status:'sent',providerId:result.id,updated:new Date().toISOString()}).where(where);
    await write(user.userId,'job',job.id,{...job,gmailThreadId:result.threadId});
    await event(user.userId,job.id,'email',`Email sent to ${to}: ${subject}`,{providerId:result.id,threadId:result.threadId},'gmail-'+job.id+'-'+result.id);
    return Response.json({ok:true,id:result.id});
  }catch{await getDb().update(deliveries).set({status:'unknown',updated:new Date().toISOString()}).where(where);return Response.json({error:'The send result is unknown. Check Gmail Sent before retrying; automatic retries are blocked to avoid duplicates.'},{status:502});}
}catch(e){return failure(e)}}
