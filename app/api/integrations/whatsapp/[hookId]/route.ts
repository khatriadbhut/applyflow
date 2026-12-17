import {and,eq} from 'drizzle-orm';
import {getDb} from '../../../../../db';
import {records} from '../../../../../db/schema';
import {getIntegration} from '../../../../../lib/integration-vault';
import {ingest} from '../../../../../lib/career-server';
import {parseMessages} from '../../../../../lib/leads.mjs';

type Context={params:Promise<{hookId:string}>};
async function hookOwner(hookId:string){
 const row=await getDb().select().from(records).where(and(eq(records.kind,'whatsapp_hook'),eq(records.id,hookId))).get();
 return row?.owner||null;
}
function same(a:string,b:string){if(a.length!==b.length)return false;let mismatch=0;for(let i=0;i<a.length;i++)mismatch|=a.charCodeAt(i)^b.charCodeAt(i);return mismatch===0;}
function hex(bytes:ArrayBuffer){return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');}

export async function GET(request:Request,{params}:Context){
 const {hookId}=await params,owner=await hookOwner(hookId);if(!owner)return new Response('Unknown webhook.',{status:404});
 const query=new URL(request.url).searchParams,mode=query.get('hub.mode')||'',token=query.get('hub.verify_token')||'',challenge=query.get('hub.challenge')||'';
 const config=await getIntegration(owner,'whatsapp');
 if(mode!=='subscribe'||!config.verifyToken||!same(token,config.verifyToken)||!challenge)return new Response('Webhook verification failed.',{status:403});
 return new Response(challenge,{status:200,headers:{'Content-Type':'text/plain','Cache-Control':'no-store'}});
}

export async function POST(request:Request,{params}:Context){
 const {hookId}=await params,owner=await hookOwner(hookId);if(!owner)return Response.json({error:'Unknown webhook.'},{status:404});
 const config=await getIntegration(owner,'whatsapp');if(!config.appSecret)return Response.json({error:'Webhook is not connected.'},{status:503});
 const length=Number(request.headers.get('content-length')||0);if(length>200000)return Response.json({error:'Webhook payload is too large.'},{status:413});
 const raw=await request.arrayBuffer();if(raw.byteLength>200000)return Response.json({error:'Webhook payload is too large.'},{status:413});
 const signature=request.headers.get('x-hub-signature-256')||'',expected='sha256='+hex(await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',new TextEncoder().encode(config.appSecret),{name:'HMAC',hash:'SHA-256'},false,['sign']),raw));
 if(!same(signature,expected))return Response.json({error:'Invalid Meta signature.'},{status:401});
 let payload:any;try{payload=JSON.parse(new TextDecoder().decode(raw))}catch{return Response.json({error:'Invalid webhook JSON.'},{status:400});}
 if(payload.object!=='whatsapp_business_account')return Response.json({ok:true,ignored:true});
 const texts=(payload.entry||[]).flatMap((entry:any)=>(entry.changes||[]).filter((change:any)=>change.field==='messages').flatMap((change:any)=>(change.value?.messages||[]).map((message:any)=>message.text?.body||message.image?.caption||message.document?.caption||message.video?.caption||''))).filter((text:string)=>typeof text==='string'&&text.trim());
 let added=0,duplicates=0;for(const text of texts){const result=await ingest(owner,parseMessages(text,'WhatsApp'));added+=result.added;duplicates+=result.duplicates;}
 return Response.json({ok:true,added,duplicates});
}
