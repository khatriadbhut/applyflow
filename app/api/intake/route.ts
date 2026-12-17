import {z} from 'zod';
import {resolve4,resolve6} from 'node:dns/promises';
import {authorize,readBody,read,write,config,failure} from '../../../lib/server';
import {publicURL,publicAddress,jobFromHTML,profileFromText,emptyProfile} from '../../../lib/intake.mjs';
import {normalizeBoard,stripHTML} from '../../../lib/leads.mjs';
import {bad} from '../../../lib/career-server';
function checkedURL(value:string){try{return publicURL(value)}catch(error){bad((error as Error).message,400)}}
async function resolveHost(hostname:string):Promise<string[]>{
 const c=config();
 if(c.LATEX_COMPILER_URL&&c.LATEX_COMPILER_TOKEN){
  const endpoint=new URL(c.LATEX_COMPILER_URL);endpoint.pathname='/resolve';
  try{const response=await fetch(endpoint.href,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+c.LATEX_COMPILER_TOKEN},body:JSON.stringify({hostname}),signal:AbortSignal.timeout(8000)});const value:any=await response.json();if(!response.ok||!Array.isArray(value.addresses))bad(value.error||'Could not verify this website’s address.',502);return value.addresses}catch(error){if(error instanceof Response)throw error;bad('The local import service is unavailable. Restart it, or paste the source text.',502)}
 }
 const answers=await Promise.all([resolve4,resolve6].map(async resolve=>{let timer:ReturnType<typeof setTimeout>|undefined;try{return await Promise.race([resolve(hostname),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('DNS timeout')),7000)})])}catch(error){if(['ENODATA','ENOTFOUND'].includes((error as any).code))return [];bad('Could not verify this website’s address. Try again, or paste the source text.',502)}finally{clearTimeout(timer)}}));return answers.flat();
}
async function bounded(response:Response,max=2000000){const reader=response.body?.getReader();if(!reader)bad('This page has no readable content.');let size=0;const decoder=new TextDecoder();let text='';while(true){const {done,value}=await reader!.read();if(done)break;size+=value.length;if(size>max){await reader!.cancel();bad('This page is too large to import. Paste the job description instead.');}text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}
async function publicFetch(address:string,accept='text/html, application/json'){
 let url=checkedURL(address);
 for(let i=0;i<4;i++){
  // Validate each redirect's public DNS answers. No cookies or workspace credentials are forwarded.
  const answers=await resolveHost(url.hostname);
  if(!answers.length||answers.some(ip=>!publicAddress(ip)))bad('This link does not resolve to a public website.');
  let r:Response;try{r=await fetch(url.href,{redirect:'manual',headers:{Accept:accept,'User-Agent':'Applyflow-Personal-Importer/1.0'},signal:AbortSignal.timeout(15000)})}catch{bad('This website could not be reached. Try again, or paste the source text.',422)}
  if([301,302,303,307,308].includes(r.status)){const target=r.headers.get('location');if(!target)bad('The page redirected without a destination.');url=checkedURL(new URL(target,url).href);continue}
  if(!r.ok)bad(`The website returned ${r.status}. Paste the job description or capture the page with the extension.`,422);
  return {text:await bounded(r),url:url.href};
 }
 bad('Too many redirects. Paste the job description instead.');
}
async function github(path:string){const {text}=await publicFetch('https://api.github.com'+path,'application/vnd.github+json');return JSON.parse(text);}
export async function POST(request:Request){try{
 const user=await authorize(request);const input=await readBody(request);
 if(input.action==='job'){
  const url=checkedURL(z.string().max(2000).parse(input.url));const parts=url.pathname.split('/').filter(Boolean);let job:any;
  if(/(^|\.)greenhouse\.io$/.test(url.hostname)&&parts.length>=3&&parts[1]==='jobs'&&/^\d+$/.test(parts[2])){const {text}=await publicFetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(parts[0])}/jobs/${parts[2]}`,'application/json');const data=JSON.parse(text);const b=await publicFetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(parts[0])}`,'application/json');job={title:data.title,company:JSON.parse(b.text).name||'',description:stripHTML(data.content),location:data.location?.name||'',url:data.absolute_url||url.href,source:'Greenhouse',contactEmail:''};}
  else if(url.hostname==='jobs.lever.co'&&parts.length>=2){const {text}=await publicFetch(`https://api.lever.co/v0/postings/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}`,'application/json');const data=JSON.parse(text);job=normalizeBoard('lever',parts[0],data.company||parts[0],[data])[0];}
  else if(url.hostname==='jobs.ashbyhq.com'&&parts.length>=2){const {text}=await publicFetch(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(parts[0])}`,'application/json');const data=JSON.parse(text);const item=data.jobs?.find((j:any)=>j.id===parts[1]||j.jobUrl?.includes('/'+parts[1]));if(!item)bad('This role is no longer listed on its job board.',422);job=normalizeBoard('ashby',parts[0],data.organizationName||parts[0],{jobs:[item]})[0];}
  else{const page=await publicFetch(url.href);job=jobFromHTML(page.text,page.url);}
  if(!job)bad('The page did not contain a readable role. Paste the job description instead.',422);
  return Response.json({job,needsReview:!job.title||!job.company||!job.description||job.description.length<100||job.extraction?.startsWith('Page text')},{headers:{'Cache-Control':'no-store'}});
 }
 if(input.action==='background'){
  const source=z.string().max(2000).parse(input.url||'');let candidate:any,warnings:string[]=[],original='';
  if(source){const url=checkedURL(source),parts=url.pathname.split('/').filter(Boolean);
   if(url.hostname==='github.com'&&parts.length){const login=parts[0];if(!/^[a-zA-Z0-9-]{1,39}$/.test(login))bad('Use a public GitHub profile or repository URL.');const account=await github('/users/'+encodeURIComponent(login));const repositories=parts[1]?[await github('/repos/'+encodeURIComponent(login)+'/'+encodeURIComponent(parts[1]))]:await github('/users/'+encodeURIComponent(login)+'/repos?per_page=30&sort=updated&type=owner');const owned=repositories.filter((r:any)=>!r.fork&&r.description).slice(0,12);candidate={...emptyProfile,name:account.name||'',email:account.email||'',location:account.location||'',github:account.html_url||url.href,summary:account.bio||'',website:account.blog&&/^https:\/\//.test(account.blog)?account.blog:'',projects:owned.map((r:any)=>({id:'github-'+r.id,name:r.name,url:r.html_url,period:'',skills:r.language?[r.language]:[],bullets:[r.description]})),skills:[...new Set(owned.map((r:any)=>r.language).filter(Boolean))],source:url.href};original=JSON.stringify({account:{name:account.name,bio:account.bio,html_url:account.html_url},repositories:owned.map((r:any)=>({name:r.name,url:r.html_url,description:r.description,language:r.language}))},null,2);warnings=['We read up to 12 described, non-fork public repositories from the latest 30. Review each description and confirm your own contribution.','GitHub often has no education, work history or public email. Add a resume or fill missing details.'];}
   else{const page=await publicFetch(url.href);original=stripHTML(page.text).slice(0,50000);const parsed=profileFromText(original,url.href);candidate={...parsed.candidate,name:'',summary:''};warnings=['Portfolio text is imported as source material. Confirm your identity and contributions before saving.',...parsed.warnings];}
  }else{original=z.string().min(20).max(100000).parse(input.text);const parsed=profileFromText(original,z.string().max(500).parse(input.source||'Imported resume'));candidate=parsed.candidate;warnings=parsed.warnings;}
  return Response.json({candidate,warnings,original:original.slice(0,100000)},{headers:{'Cache-Control':'no-store'}});
 }
 if(input.action==='extract'){
  const data=z.object({name:z.string().max(200),data:z.string().max(850000)}).parse(input);const c=config();if(!c.LATEX_COMPILER_URL||!c.LATEX_COMPILER_TOKEN)bad('File import needs the local document service. Paste resume text or import a profile JSON instead.',503);
  const endpoint=new URL(c.LATEX_COMPILER_URL);endpoint.pathname='/extract';const r=await fetch(endpoint.href,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+c.LATEX_COMPILER_TOKEN},body:JSON.stringify(data),signal:AbortSignal.timeout(25000)});const result:any=await r.json();if(!r.ok)bad(result.error||'This document could not be read.',r.status);return Response.json(result,{headers:{'Cache-Control':'no-store'}});
 }
 bad('Unknown import action.');
}catch(e){return failure(e)}}
