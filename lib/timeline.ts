import { write } from './server';
export async function event(owner:string,jobId:string,type:string,text:string,extra:Record<string,unknown>={},id=crypto.randomUUID()) {
  const value={id,jobId,type,text,at:new Date().toISOString(),...extra};
  await write(owner,'event',id,value);return value;
}
