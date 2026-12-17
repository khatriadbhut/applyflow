import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../app/chatgpt-auth';
import { getDb } from '../db';
import { records } from '../db/schema';
import { and, eq } from 'drizzle-orm';
import catalog from '../data/project-catalog.json';

export async function authorize(request?:Request) {
  const user=await getChatGPTUser();
  if(!user)throw new Response(JSON.stringify({error:'Sign in to continue.'}),{status:401,headers:{'Content-Type':'application/json'}});
  if(request && request.method!=='GET' && request.headers.get('origin')!==new URL(request.url).origin) throw new Response(JSON.stringify({error:'This action must come from your workspace.'}),{status:403,headers:{'Content-Type':'application/json'}});
  return user;
}
export async function read(owner:string,kind:string,id:string) {
  const row=await getDb().select().from(records).where(and(eq(records.owner,owner),eq(records.kind,kind),eq(records.id,id))).get();
  if(!row)return null;
  const data=JSON.parse(row.data);
  if(kind==='profile')data.projects=(data.projects||[]).map((p:any)=>({...p,skills:p.skills??catalog.find(c=>c.id===p.id)?.stack??[]}));
  return data;
}
export async function write(owner:string,kind:string,id:string,data:unknown) {
  const value={owner,kind,id,data:JSON.stringify(data),updated:new Date().toISOString()};
  await getDb().insert(records).values(value).onConflictDoUpdate({target:[records.owner,records.kind,records.id],set:{data:value.data,updated:value.updated}});
}
export async function list(owner:string,kind:string) {
  return (await getDb().select().from(records).where(and(eq(records.owner,owner),eq(records.kind,kind))).all()).map(r=>JSON.parse(r.data));
}
export function config() { return env as unknown as Record<string,string|undefined>; }
export function failure(error:unknown) {
  if(error instanceof Response)return error;
  if(error instanceof SyntaxError)return Response.json({error:'Invalid JSON.'},{status:400});
  if(error && typeof error==='object' && 'issues' in error)return Response.json({error:'Check your input.',details:(error as any).issues.map((i:any)=>`${i.path.join('.')}: ${i.message}`).slice(0,5)},{status:400});
  console.error('Workspace request failed', error instanceof Error ? error.name : 'unknown');
  return Response.json({error:'The request could not be completed. Please try again.'},{status:500});
}
export async function readBody(request:Request) {
  if(!request.headers.get('content-type')?.includes('application/json'))throw new Response(JSON.stringify({error:'JSON required.'}),{status:415,headers:{'Content-Type':'application/json'}});
  const body=await request.text();
  if(body.length>1000000)throw new Response(JSON.stringify({error:'Keep each request under 1 MB.'}),{status:413,headers:{'Content-Type':'application/json'}});
  return JSON.parse(body);
}
// Atomic optimistic update: a slow export cannot overwrite a newer job edit.
export async function writeIfUnchanged(owner:string,kind:string,id:string,previous:unknown,data:unknown){
 const row=await getDb().update(records).set({data:JSON.stringify(data),updated:new Date().toISOString()}).where(and(eq(records.owner,owner),eq(records.kind,kind),eq(records.id,id),eq(records.data,JSON.stringify(previous)))).returning({id:records.id}).get();return !!row;
}
