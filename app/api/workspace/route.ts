import { getDb } from '../../../db';
import { records, deliveries } from '../../../db/schema';
import { and, eq } from 'drizzle-orm';
import { authorize, read, write, failure, readBody } from '../../../lib/server';
import { profileSchema,jobSchema,companySchema,answersSchema } from '../../../lib/validation';
import { masterProfile } from '../../../lib/master-profile';
import { event } from '../../../lib/timeline';
import catalog from '../../../data/project-catalog.json';
import {z} from 'zod';
export async function GET(){try{
  const user=await authorize();
  const rows=await getDb().select().from(records).where(eq(records.owner,user.userId)).all();
  const emailDeliveries=await getDb().select({jobId:deliveries.jobId,status:deliveries.status,providerId:deliveries.providerId,updated:deliveries.updated}).from(deliveries).where(eq(deliveries.owner,user.userId)).all();
  return Response.json({profile:await read(user.userId,'profile','main'),desk:await read(user.userId,'desk','main'),jobs:rows.filter(r=>r.kind==='job').map(r=>JSON.parse(r.data)),companies:rows.filter(r=>r.kind==='company').map(r=>JSON.parse(r.data)),events:rows.filter(r=>r.kind==='event').map(r=>JSON.parse(r.data)),catalog,answers:rows.find(r=>r.kind==='answers')?JSON.parse(rows.find(r=>r.kind==='answers')!.data):[],resume:rows.find(r=>r.kind==='resume') ? JSON.parse(rows.find(r=>r.kind==='resume')!.data):null,deliveries:emailDeliveries},{headers:{'Cache-Control':'no-store'}});
}catch(e){return failure(e)}}
export async function POST(request:Request){try{
  const user=await authorize(request);const input=await readBody(request);
  if(input.action==='saveDesk'){
    const position={x:z.number().min(5).max(95),y:z.number().min(8).max(88)};
    const node=z.object({id:z.string().max(100),type:z.string().max(100),name:z.string().max(100),...position,linked:z.boolean().optional(),lastError:z.string().max(500).optional(),url:z.string().max(2000).optional(),mode:z.enum(['link','posts','batch','background','board','mail','companies','relay']).optional()});
    const data=z.object({nodes:z.array(node).max(16),background:z.object(position).optional()}).parse(input.data);await write(user.userId,'desk','main',data);return Response.json({ok:true});
  }
  if(input.action==='bootstrap'){
    if(await read(user.userId,'profile','main'))return Response.json({error:'A profile already exists. Import through the profile editor to replace it.'},{status:409});
    await write(user.userId,'profile','main',masterProfile);return Response.json({ok:true,profile:masterProfile});
  }
  if(input.action==='saveAnswers'){const data=answersSchema.parse(input.data);await write(user.userId,'answers','main',data);return Response.json({ok:true});}
  if(input.action==='saveProfile'){const data=profileSchema.parse(input.data);await write(user.userId,'profile','main',data);return Response.json({ok:true});}
  if(input.action==='saveJob'){
    const data=jobSchema.parse(input.data);const old=await read(user.userId,'job',data.id);
    // Prepared resume snapshots are server-owned. Profile changes never rewrite them.
    await write(user.userId,'job',data.id,{...old,...data,artifact:old?.artifact,history:old?.history,gmailThreadId:old?.gmailThreadId,lastMailSync:old?.lastMailSync,updatedAt:new Date().toISOString()});
    if(!old)await event(user.userId,data.id,'saved',`Saved from ${data.source}.`);
    else if(old.status!==data.status)await event(user.userId,data.id,'status',`${old.status} → ${data.status}`);
    return Response.json({ok:true});
  }
  if(input.action==='saveCompanies'){
    if(!Array.isArray(input.data)||input.data.length>500)return Response.json({error:'Import up to 500 companies at a time.'},{status:400});
    const data=input.data.map((c:unknown)=>companySchema.parse(c));
    if(data.length)await getDb().batch(data.map((c:any)=>getDb().insert(records).values({owner:user.userId,kind:'company',id:c.id,data:JSON.stringify(c),updated:new Date().toISOString()}).onConflictDoNothing()));return Response.json({ok:true});
  }
  if(input.action==='addEvent'){
    const job=await read(user.userId,'job',String(input.id));if(!job)return Response.json({error:'Job not found.'},{status:404});
    if(typeof input.text!=='string'||!input.text.trim()||input.text.length>5000)return Response.json({error:'Write a note under 5,000 characters.'},{status:400});
    if(!['note','followup','reply','interview'].includes(input.type))return Response.json({error:'Choose an event type.'},{status:400});
    await event(user.userId,job.id,input.type,input.text.trim());return Response.json({ok:true});
  }
  if(input.action==='deleteCompany'){await getDb().delete(records).where(and(eq(records.owner,user.userId),eq(records.kind,'company'),eq(records.id,String(input.id))));return Response.json({ok:true});}
  return Response.json({error:'Unknown action.'},{status:400});
}catch(e){return failure(e)}}
