import {authorize,read,readBody,failure} from '../../../../lib/server';
import {answerQuestion,applicationFinished} from '../../../../lib/form-question-server';
import {gmailToken,mailBody,bad} from '../../../../lib/career-server';
import {getIntegration} from '../../../../lib/integration-vault';
import {verificationIssuer,extractVerificationCode} from '../../../../lib/verification-mail.mjs';
import {z} from 'zod';
export async function POST(request:Request){try{
 const user=await authorize(request),input=z.object({id:z.string().min(1).max(200)}).parse(await readBody(request));
 const q=await read(user.userId,'formQuestion',input.id);
 if(!q||q.kind!=='verification'||q.state!=='pending')bad('No current verification request.',409);
 const job=await read(user.userId,'job',q.applicationId),issuer=verificationIssuer(q.field.site);
 if(!job||applicationFinished(job)||q.snapshotId!==(job.artifact?.snapshotId||job.artifact?.createdAt))bad('The verification request is no longer current.',409);
 if(!issuer||job.company!==issuer.company)bad('This verification issuer requires review.',422);
 const email=String(job.artifact?.profileSnapshot?.email||'').toLowerCase(),gmail=await getIntegration(user.userId,'gmail');
 if(!email||email!==String(gmail.googleEmail||'').toLowerCase())bad('The connected mailbox differs from this application.',409);
 const since=Date.parse(q.createdAt);if(!Number.isFinite(since)||Date.now()-since>10*60000)bad('This verification request expired. Request a new code on the site.',409);
 const token=await gmailToken(user.userId),headers={Authorization:`Bearer ${token}`};
 async function get(path:string){const r=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/'+path,{headers,redirect:'manual',signal:AbortSignal.timeout(15000)});if(!r.ok)bad('Gmail could not check the current verification message.',502);return r.json() as Promise<any>}
 const query=`{${issuer.senderDomains.map(domain=>'from:'+domain).join(' ')}} to:${email} after:${Math.floor((since-60000)/1000)} -in:trash -in:spam`;
 const found=await get('messages?maxResults=3&q='+encodeURIComponent(query));const matches=[];
 if(!(found.messages||[]).length){
  const related=await get('messages?maxResults=3&q='+encodeURIComponent(`to:${email} amazon after:${Math.floor((since-60000)/1000)} -in:trash`));
  const senders=[];
  for(const m of related.messages||[]){const info=await get('messages/'+encodeURIComponent(m.id)+'?format=metadata&metadataHeaders=From');const from=(info.payload?.headers||[]).find((h:any)=>h.name.toLowerCase()==='from')?.value||'';senders.push({from:String(from).replace(/\b[0-9]{4,8}\b/g,'[redacted]'),receivedAt:new Date(Number(info.internalDate)).toISOString()});}
  return Response.json({ok:true,resumeQueued:false,reason:'No fresh message from the reviewed issuer yet.',messagesChecked:0,relatedSenders:senders});
 }

 for(const m of found.messages||[]){
  const message=await get('messages/'+encodeURIComponent(m.id)+'?format=full');
  if((message.labelIds||[]).some((s:string)=>['SENT','DRAFT'].includes(s)))continue;
  const hs=message.payload?.headers||[],header=(n:string)=>hs.find((h:any)=>h.name.toLowerCase()===n)?.value||'';
  const code=extractVerificationCode({from:header('from'),to:header('to'),body:mailBody(message.payload).slice(0,20000),receivedAt:Number(message.internalDate)},{sender:issuer.sender,senderDomains:issuer.senderDomains,email,since,length:q.verification.length});
  if(code)matches.push(code);
 }
 if(new Set(matches).size!==1)return Response.json({ok:true,resumeQueued:false,reason:matches.length?'Ambiguous current verification messages.':'No matching current verification message yet.',messagesChecked:(found.messages||[]).length});
 // answerQuestion encrypts the transient code and expires it after five minutes.
 // Never return the code or message body, or save either as a candidate fact.
 return Response.json(await answerQuestion(user.userId,q.id,matches[0]));
}catch(e){return failure(e)}}
