import { canonicalUrl, importWhatsApp, safeUrl, parseCSV, isOpportunityUrl } from './domain.mjs';
import { tailorEvidence } from './intelligence.mjs';
export function leadKey(job) {
  const u=canonicalUrl(job.url||'');if(!u)return '';
  const url=new URL(u);const id=url.searchParams.get('gh_jid');
  if(url.hostname.endsWith('greenhouse.io')&&url.pathname==='/embed/job_app'&&/^\d+$/.test(url.searchParams.get('token')||''))return 'greenhouse:'+url.searchParams.get('token');
  if(url.hostname.endsWith('greenhouse.io')&&/\/jobs\/\d+/.test(url.pathname))return 'greenhouse:'+url.pathname.match(/\/jobs\/(\d+)/)[1];
  if(id&&/^\d+$/.test(id))return 'greenhouse:'+id;
  return u;
}
export function normalizeLead(job,source='Manual') {
  const now=new Date().toISOString();return {id:job.id||crypto.randomUUID(),title:String(job.title||'Review role').slice(0,500),company:String(job.company||'').slice(0,500),description:String(job.description||'').slice(0,60000),url:safeUrl(job.url),location:String(job.location||'').slice(0,500),source:job.source||source,contactEmail:job.contactEmail||'',publishedAt:job.publishedAt||null,firstSeen:job.firstSeen||now,lastSeen:now,lastChecked:job.lastChecked||null,availability:job.availability||'unverified',sources:job.sources||[{name:source,url:safeUrl(job.url),at:now,availability:job.availability||'unverified',checkedAt:job.lastChecked||null}],state:job.state||'new',key:leadKey(job),needsReview:!job.company||!job.title||!job.description};
}
export function mergeLead(old,incoming) {
  return {...old,...incoming,id:old.id,availability:incoming.lastChecked?incoming.availability:old.availability,lastChecked:incoming.lastChecked||old.lastChecked,publishedAt:incoming.publishedAt||old.publishedAt,title:incoming.title==='Review role'||incoming.title.startsWith('Imported opportunity')?old.title:incoming.title,company:incoming.company||old.company,location:incoming.location||old.location,contactEmail:incoming.contactEmail||old.contactEmail,firstSeen:old.firstSeen,state:old.state,applicationId:old.applicationId,description:incoming.description.length>old.description.length?incoming.description:old.description,sources:[...new Map([...(old.sources||[]),...(incoming.sources||[])].map(s=>[s.name+'|'+s.url,s])).values()],lastSeen:new Date().toISOString()};
}
export function closeSourceLead(lead,sourceName,checkedAt=new Date().toISOString()) {
 const sources=(lead.sources||[]).map(s=>s.name===sourceName?{...s,availability:'closed',checkedAt}:s);
 return {...lead,sources,availability:sources.some(s=>s.availability==='open')?'open':'closed',lastChecked:checkedAt};
}
export function assessLead(profile,lead,prefs={},documents=[]) {
  const t=tailorEvidence(profile,lead,documents);const text=[lead.title,lead.description].join('\n');const exclusions=[],questions=[],reasons=[];
  if(lead.availability==='closed')exclusions.push('The original source no longer lists this role.');
  if(prefs.yearsExperience!==undefined&&prefs.yearsExperience!==null){const m=text.match(/\b(\d{1,2})\+?\s*(?:-|to)?\s*\d*\s*years?(?: of)? (?:relevant |professional |industry )?experience/i);if(m&&+m[1]>prefs.yearsExperience)exclusions.push(`Requires ${m[1]} years of experience; your preference is ${prefs.yearsExperience}.`);}
  if(prefs.graduationYear){const graduation=text.match(/(?:graduat(?:e|ing|ion)|class of)[^\n.]{0,55}(20\d{2})(?:\s*[-–/]\s*(20\d{2}))?/i);if(graduation&&(+prefs.graduationYear<+graduation[1]||+prefs.graduationYear>+(graduation[2]||graduation[1])))exclusions.push(`Published graduation requirement: ${graduation[0]}`);}
  if(prefs.remoteOnly&&/\b(?:on.?site only|no remote|fully on.?site)\b/i.test(text+' '+lead.location))exclusions.push('Explicitly on-site; you selected remote only.');
  if(/\b(?:citizen|citizenship|visa|sponsor\w*|work authori[sz]\w*|country|must reside|US only|India only)\b/i.test(text))questions.push('Check country, work authorization, and sponsorship requirements.');
  const locations=(prefs.locations||[]).filter(Boolean);if(locations.length&&lead.location&&!locations.some(l=>lead.location.toLowerCase().includes(l.toLowerCase()))){if(/\bremote\b/i.test(lead.location+' '+text))questions.push('Check whether remote hiring includes your preferred locations.');else questions.push('Published location is outside your preferred locations.');}
  if(!lead.location)questions.push('Location is not specified.');
  if(!lead.publishedAt)questions.push('Original publication date is unknown.');
  const titleMatch=(prefs.roles||[]).filter(r=>lead.title.toLowerCase().includes(r.toLowerCase()));if(titleMatch.length)reasons.push(`Target role: ${titleMatch.join(', ')}`);
  if(t.coverage.matched.length)reasons.push(`Profile evidence: ${t.coverage.matched.slice(0,6).join(', ')}`);
  if(t.projects[0])reasons.push(`Relevant work: ${t.projects[0].name}`);
  const coverage=t.coverage.matched.length/Math.max(1,t.coverage.matched.length+t.coverage.missing.length);
  const score=Math.min(100,Math.round(coverage*65+(titleMatch.length?20:0)+(lead.availability==='open'?10:0)+(lead.publishedAt&&Date.now()-new Date(lead.publishedAt).getTime()<7*86400000?5:0)));
  return {score,label:'Evidence fit',eligibility:exclusions.length?'excluded':questions.length?'review':'matches',exclusions,questions,reasons,missing:t.coverage.missing,projects:t.projects.map(p=>p.name),focus:t.focus};
}
export function parseLeadInput(text,source='Manual') {
  const value=String(text||'').trim();let rows=null;
  if(value.startsWith('[')||value.startsWith('{')){try{const parsed=JSON.parse(value);rows=Array.isArray(parsed)?parsed:parsed.jobs||[parsed];}catch{try{rows=value.split('\n').filter(Boolean).map(line=>JSON.parse(line));}catch{throw new Error('Invalid JSON or JSONL job export.');}}}
  else if(/(?:job_url|joburl|application.?url|url)/i.test(value.split('\n')[0])&&value.split('\n')[0].includes(','))rows=parseCSV(value);
  if(!rows)return parseMessages(value,source);
  if(!Array.isArray(rows))throw new Error('Provide an array of job records.');
  return rows.slice(0,500).map(row=>{const date=row.publishedAt||row.date_posted||row.dateposted;return normalizeLead({url:row.url||row.job_url||row.joburl||row.applicationurl,title:row.title||row.role,company:row.company||row.companyname,location:row.location,description:stripHTML(row.description||row.content),source:row.site?source+' / '+row.site:source,publishedAt:date&&!Number.isNaN(new Date(date).getTime())?new Date(date).toISOString():null},row.site?source+' / '+row.site:source)}).filter(row=>row.url);
}
export function parseMessages(text,source='WhatsApp') {
  const results=importWhatsApp(text).map(j=>normalizeLead({...j,source},source));
  const seen=new Set(results.map(j=>j.key));
  for(const m of text.matchAll(/https?:\/\/[^\s<>]+/g)){const url=m[0].replace(/[),.;]+$/,'');if(!/(?:jobs|careers|apply|greenhouse|lever|ashby|forms\.gle|docs\.google\.com\/forms)/i.test(url))continue;const key=leadKey({url});if(!isOpportunityUrl(url)||!key||seen.has(key))continue;seen.add(key);results.push(normalizeLead({url,title:'Imported opportunity — review',description:text,source},source));}
  return results;
}
export function stripHTML(s) {let value=String(s||'');for(let i=0;i<2;i++)value=value.replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<\/(?:p|div|li|h\d)>|<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,' ');return value.replace(/\n\s*\n/g,'\n').trim();}
export function boardEndpoint(provider,board){
  if(['rss','jsonfeed'].includes(provider)){try{const u=new URL(board);if(u.protocol!=='https:'||u.username||u.password)throw new Error();return u.href;}catch{throw new Error('Use a public HTTPS RSS, Atom, or JSON Feed URL.');}}
  if(!/^[a-zA-Z0-9_-]{1,100}$/.test(board))throw new Error('Use the board name from the company careers URL.');
  return {greenhouse:`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`,lever:`https://api.lever.co/v0/postings/${board}?mode=json`,ashby:`https://api.ashbyhq.com/posting-api/job-board/${board}?includeCompensation=true`}[provider]||null;
}
const decodeXML=s=>String(s||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&#(x[\da-f]+|\d+);/gi,(_,n)=>String.fromCharCode(n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n))).replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;|&#39;/g,"'").trim();
function xmlValue(block,name){const tag=block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`,'i'))?.[1];if(tag!==undefined)return decodeXML(tag);if(name==='link'){const href=block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i)?.[1];return decodeXML(href);}return '';}
export function normalizeFeed(provider,payload,sourceUrl,company=''){
 let rows=[];
 if(provider==='jsonfeed'){const feed=typeof payload==='string'?JSON.parse(payload):payload;rows=Array.isArray(feed?.items)?feed.items.map(x=>({title:x.title,url:x.url||x.external_url,description:x.content_text||x.content_html||x.summary,publishedAt:x.date_published,company:x.author?.name||company})):[];}
 else {const xml=String(payload);const entries=[...xml.matchAll(/<(item|entry)\b[^>]*>[\s\S]*?<\/\1>/gi)].map(m=>m[0]);rows=entries.map(block=>({title:xmlValue(block,'title'),url:xmlValue(block,'link')||xmlValue(block,'id'),description:xmlValue(block,'description')||xmlValue(block,'content:encoded')||xmlValue(block,'summary')||xmlValue(block,'content'),publishedAt:xmlValue(block,'pubDate')||xmlValue(block,'published')||xmlValue(block,'updated')}));}
 return rows.slice(0,500).map(row=>{let url='';try{url=new URL(row.url,sourceUrl).href;}catch{}const content=stripHTML(row.description||'');const title=String(row.title||'').trim();if(!url||!title)return null;const inferred=title.match(/^(.{2,120}?)\s+(?:at|@)\s+(.{2,100})$/i);return normalizeLead({title:inferred?.[1]||title,company:row.company||company||inferred?.[2]||'',url,description:content,publishedAt:row.publishedAt,availability:'open',lastChecked:new Date().toISOString(),source:provider},`${provider}:${new URL(sourceUrl).host}`);}).filter(Boolean);
}
export function normalizeBoard(provider,board,company,payload) {
  const rows=Array.isArray(payload)?payload:payload.jobs||[];
  return rows.slice(0,500).filter(j=>j.isListed!==false).map(j=>normalizeLead({title:j.title||j.text,company:company||board,url:j.absolute_url||j.hostedUrl||j.jobUrl||j.applyUrl,description:stripHTML(provider==='lever'?[j.descriptionPlain||j.description,...(j.lists||[]).map(x=>x.text+'\n'+stripHTML(x.content)),j.additionalPlain||j.additional].filter(Boolean).join('\n'):j.content||j.descriptionPlain||j.description),location:j.location?.name||j.categories?.location||j.location||'',publishedAt:j.publishedAt||j.createdAt&&new Date(j.createdAt).toISOString()||null,availability:'open',lastChecked:new Date().toISOString(),source:provider},`${provider}:${board}`));
}
