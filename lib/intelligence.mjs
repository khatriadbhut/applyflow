// Local retrieval over explicit profile evidence. Generated wording never becomes a fact.
import { analyze, contains, orderedBullets } from './domain.mjs';
const stop = new Set('a an the and or to of in on for with as is are be by from your our you we this that will have using'.split(' '));
export function tokens(text) { return (String(text||'').toLowerCase().match(/[a-z][a-z0-9+#.]*/g)||[]).map(t=>t.replace(/\.+$/,'')).filter(t=>t.length>1&&!stop.has(t)); }
export const roleTerms = {
  backend:['backend','back-end','api','database','postgresql','node.js','server','distributed','authentication','rest'],
  frontend:['frontend','front-end','react','interface','accessibility','design','ui','webgl','three.js'],
  data:['data','analytics','pipeline','sql','etl','dbt','bigquery','spark','databricks','warehouse'],
  ml:['machine learning','deep learning','model','prediction','pytorch','tensorflow','evaluation','training'],
  infrastructure:['kubernetes','docker','cloud','operator','linux','reliability','deployment','devops'],
};
export function roleFocus(query) {
  return Object.entries(roleTerms).map(([role,terms])=>({role,score:terms.filter(t=>contains(query,t)).length})).sort((a,b)=>b.score-a.score)[0]?.role||'backend';
}
export function evidenceIndex(profile, documents=[]) {
  const facts=[];
  for(const kind of ['projects','experience']) for(const [i,p] of (profile[kind]||[]).entries()) {
    (p.bullets||[]).forEach((text,b)=>facts.push({id:`${kind}:${p.id||i}:${b}`,text,entry:p.name,kind,source:p.url||profile.source||'Profile',skills:p.skills||[],verified:true}));
  }
  for(const d of documents.filter(d=>d.verified)) for(const [i,text] of String(d.text||'').split(/\n\s*\n|\n(?=[-*•])/).entries()) if(text.trim()) facts.push({id:`document:${d.id}:${i}`,text:text.trim(),entry:d.projectName||d.title,kind:'document',source:d.source||d.title,skills:[],verified:true});
  return facts;
}
export function retrieveEvidence(profile, query, documents=[], limit=12) {
  const index=evidenceIndex(profile,documents); const wanted=[...new Set(tokens(query))];
  const expanded=[...new Set([...wanted,...roleTerms[roleFocus(query)]||[]])];
  const corpus=index.map(f=>tokens(f.text+' '+f.entry+' '+f.skills.join(' ')));
  const average=corpus.reduce((n,words)=>n+words.length,0)/Math.max(index.length,1);
  const df=new Map();for(const words of corpus)for(const term of new Set(words))df.set(term,(df.get(term)||0)+1);
  return index.map((fact,i)=>{
    const words=corpus[i],counts=new Map();for(const term of words)counts.set(term,(counts.get(term)||0)+1);
    let score=0;
    for(const t of expanded){const tf=counts.get(t)||0;if(!tf)continue;score+=Math.log(1+(index.length-(df.get(t)||0)+.5)/((df.get(t)||0)+.5))*tf*2.2/(tf+1.2*(.25+.75*words.length/Math.max(1,average)));}
    return {...fact,score,index:i};
  }).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,limit);
}
export function tailorEvidence(profile, job, documents=[], chosen=[]) {
  const query=[job.title,job.description].join('\n');const a=analyze(profile,job);const focus=roleFocus(query);
  const retrieved=retrieveEvidence(profile,query,documents,100);
  const ranked=(profile.projects||[]).map((p,index)=>({name:p.name,index,score:retrieved.filter(f=>f.entry===p.name).slice(0,2).reduce((n,f)=>n+f.score,0),keywords:a.wanted.filter(k=>contains(JSON.stringify(p),k))})).sort((a,b)=>b.score-a.score||a.index-b.index);
  const names=chosen.length?chosen:ranked.slice(0,3).map(p=>p.name);
  const projects=names.map(name=>{
    const p=profile.projects.find(p=>p.name===name);if(!p)return null;
    const facts=retrieved.filter(f=>f.entry===name);
    // Extract whole source sentences; never invent a technology, metric, or achievement.
    const best=facts[0]||{text:orderedBullets(p,a.wanted)[0]||'',id:'',source:p.url||profile.source};
    const sentences=best.text.split(/(?<=[.!?])\s+(?=[A-Z])/);
    const text=sentences.length>1?sentences.map((text,i)=>({text,i,score:a.wanted.filter(k=>contains(text,k)).length})).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,2).sort((a,b)=>a.i-b.i).map(x=>x.text).join(' '):best.text;
    return {name,bullets:[text],citations:[{id:best.id,source:best.source,text:best.text}],reason:ranked.find(p=>p.name===name)?.keywords.join(', ')||`Relevant ${focus} evidence`,mode:'source-extract'};
  }).filter(Boolean);
  return {focus,projects,ranked,retrieved:retrieved.slice(0,12),coverage:{matched:a.matched,missing:a.missing},mode:'Source-backed retrieval and sentence selection'};
}
export function validateProposal(proposal, evidence) {
  const errors=[];
  for(const item of proposal.projects||[]){
    const available=evidence.filter(f=>f.entry===item.name);
    if(!available.length){errors.push(`${item.name}: no source evidence`);continue;}
    const supporting=available.filter(f=>(item.sourceIds||[]).includes(f.id));
    if(!supporting.length){errors.push(`${item.name}: missing evidence citation`);continue;}
    const source=supporting.map(f=>f.text).join(' ').toLowerCase();
    const numbers=new Set(source.match(/\b\d+(?:[.,]\d+)*(?:%|\+|[kKmMbB])?/g)||[]);
    for(const bullet of item.bullets||[]) {
      for(const metric of bullet.match(/\b\d+(?:[.,]\d+)*(?:%|\+|[kKmMbB])?/g)||[]) if(!numbers.has(metric.toLowerCase()))errors.push(`${item.name}: unsupported number ${metric}`);
      const claim=analyze({skills:[],experience:[],projects:[]},{description:bullet}).wanted;
      for(const skill of claim)if(!contains(source,skill))errors.push(`${item.name}: unsupported skill ${skill}`);
    }
  }
  return {ok:!errors.length,errors:[...new Set(errors)],requiresReview:true};
}
export function resumeChecks(profile,layout,job,tailoring=null) {
  const a=analyze(profile,job);const chosen=(profile.projects||[]).filter(p=>layout.projectNames.includes(p.name));
  const text=chosen.map(p=>(layout.projectBullets?.[p.name]||tailoring?.projects?.find(t=>t.name===p.name)?.bullets||orderedBullets(p,a.wanted)).slice(0,layout.bullets).join(' ')).join('\n');
  const parts=[];
  if(layout.sections.includes('projects'))parts.push(text,...chosen.map(p=>(p.skills||[]).join(' ')));
  if(layout.sections.includes('skills'))parts.push(a.skills.slice(0,24).join(' '));
  if(layout.sections.includes('experience'))parts.push(...(profile.experience||[]).map(p=>orderedBullets(p,a.wanted).slice(0,layout.bullets).join(' ')));
  if(layout.sections.includes('education'))parts.push(layout.includeSchool?profile.education:String(profile.education).split('\n')[0]);
  if(layout.sections.includes('achievements'))parts.push(...profile.achievements.slice(0,2));
  if(layout.sections.includes('leadership'))parts.push(...profile.leadership.slice(0,1));
  const selectedEvidence=parts.join('\n');
  const matched=a.wanted.filter(k=>contains(selectedEvidence,k));
  const warnings=[];if(!profile.email)warnings.push('Add an application email.');if(!layout.sections.includes('projects')&&layout.projectNames.length)warnings.push('Projects are selected but their section is hidden.');if(layout.projectNames.length>4)warnings.push('Many projects may make one-page text too dense.');
  return {label:'JD evidence coverage',matched,missing:a.wanted.filter(k=>!matched.includes(k)),percent:a.wanted.length?Math.round(matched.length/a.wanted.length*100):null,warnings,textCharacters:text.length,format:'Single column, selectable text; compilation verifies pages.',guarantee:false};
}
export function classifyMail(message, jobs) {
  const body=String(message.body||message.snippet||'').split(/\n(?:On .{3,160}wrote:|[- ]*Original Message[- ]*|From: .+@)/i)[0].split('\n').filter(line=>!/^\s*>/.test(line)).join('\n');
  const text=[message.subject,body].join('\n');
  let kind='note',stage=null;
  if(/(?:unfortunately|not (?:be )?moving forward|other candidates|not selected|regret to inform|unsuccessful)/i.test(text)){kind='rejection';stage='Rejected';}
  else if(/(?:offer of employment|pleased to offer|offer letter|employment offer)/i.test(text)){kind='offer';stage='Offer';}
  else if(/(?:interview|schedule a (?:call|conversation)|assessment|take.home|coding challenge)/i.test(text)){kind='interview';stage='Interviewing';}
  else if(/(?:application (?:has been |was )?received|thank you for applying|thanks for applying|received your application)/i.test(text)){kind='confirmation';stage='Applied';}
  const candidates=jobs.map(job=>{
    let score=0;const reasons=[];
    if(job.gmailThreadId&&job.gmailThreadId===message.threadId){score+=100;reasons.push('Linked conversation');}
    if(job.contactEmail&&(String(message.from||'').toLowerCase().match(/[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}/g)||[]).includes(job.contactEmail.toLowerCase())){score+=30;reasons.push('Recruiter address');}
    if(job.company&&contains(text,job.company)){score+=20;reasons.push('Company name');}
    const words=tokens(job.title);const matches=words.filter(w=>tokens(text).includes(w));if(words.length&&matches.length===words.length){score+=35;reasons.push('Full role title');}
    return {id:job.id,title:job.title,company:job.company,score,reasons};
  }).filter(j=>j.score>=20).sort((a,b)=>b.score-a.score);
  const best=candidates[0];const confident=!!best&&(best.score>=100||best.score>=55&&(!candidates[1]||best.score-candidates[1].score>=20));
  return {kind,suggestedStage:stage,candidates:candidates.slice(0,4),jobId:confident?best.id:null,confidence:confident?'high':'review',evidence:text.slice(0,1200)};
}
