import { and,eq } from 'drizzle-orm';
import { getDb } from '../../../db';
import { records } from '../../../db/schema';
import { digest,ingest,importMail } from '../../../lib/career-server';
import { parseMessages } from '../../../lib/leads.mjs';
import { whatsappLeads } from '../../../lib/whatsapp-import.mjs';
import { failure } from '../../../lib/server';
export async function POST(request:Request){try{
  const token=request.headers.get('authorization')?.replace(/^Bearer /,'')||'';if(token.length<40)return Response.json({error:'An inbox key is required.'},{status:401});
  const row=await getDb().select().from(records).where(and(eq(records.kind,'inboxKey'),eq(records.id,await digest(token)))).get();if(!row)return Response.json({error:'Invalid inbox key.'},{status:401});
  const raw=await request.text();if(raw.length>200000)return Response.json({error:'Keep messages under 200 KB.'},{status:413});
  const payload=JSON.parse(raw);
  if(JSON.parse(row.data).purpose==='whatsapp-personal') {
    if(payload.kind==='reply'||payload.source!=='WhatsApp'||!payload.whatsapp)return Response.json({error:'This key is only for WhatsApp job imports.'},{status:403});
    return Response.json({ok:true,...await ingest(row.owner,whatsappLeads(payload))});
  }
  if(payload.kind==='reply'&&payload.message){const m=payload.message;if(typeof m.from!=='string'||typeof m.subject!=='string'||typeof m.body!=='string'||m.body.length>50000)return Response.json({error:'Provide from, subject and body.'},{status:400});const result=await importMail(row.owner,{provider:String(payload.source||'Relay').slice(0,80),providerId:typeof m.id==='string'?m.id:undefined,from:m.from.slice(0,500),subject:m.subject.slice(0,1000),body:m.body,at:typeof m.at==='string'?m.at:new Date().toISOString()});return Response.json({ok:true,duplicate:result.duplicate});}
  let source=String(payload.source||'Webhook').slice(0,80);let text=String(payload.text||'');
  // Supports incoming WhatsApp Cloud payloads forwarded by an authenticated relay.
  if(payload.entry){source='WhatsApp';text=(payload.entry||[]).flatMap((e:any)=>(e.changes||[]).flatMap((c:any)=>(c.value?.messages||[]).map((m:any)=>m.text?.body||m.document?.caption||''))).join('\n\n');}
  if(payload.message||payload.channel_post){const m=payload.message||payload.channel_post;source='Telegram';text=m.text||m.caption||'';}
  return Response.json({ok:true,...await ingest(row.owner,parseMessages(text,source))});
}catch(e){return failure(e)}}
