export const stages = ['Saved', 'Prepared', 'Filled', 'Awaiting confirmation', 'Applied', 'Assessment', 'Interviewing', 'Offer', 'Rejected', 'Withdrawn', 'Archived'];
export function safeUrl(value) {
  try { const u = new URL(value); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; }
}
export function canonicalUrl(value) {
  const safe = safeUrl(value); if (!safe) return '';
  const u = new URL(safe); u.hash = '';
  if(/^BY_LinkedIn_JobSlots$/i.test(u.searchParams.get('source')||''))u.searchParams.delete('source');
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$|by_?linked_?in_?job_?slots$)/i.test(k)) u.searchParams.delete(k);
  return u.href.replace(/\/$/, '');
}
const vocabulary = ['JavaScript','TypeScript','Python','Java','C++','C','SQL','React','Next.js','Node.js','Express','PostgreSQL','MySQL','MongoDB','Redis','Docker','Kubernetes','AWS','Azure','GCP','BigQuery','dbt','Databricks','PySpark','Spark','Delta Lake','SAP Datasphere','Looker Studio','TensorFlow','PyTorch','Scikit-Learn','XGBoost','Pandas','NumPy','OpenCV','Git','Linux','REST','OAuth','GraphQL','Go','Rust','HTML','CSS','Sequelize','ETL','Data Modeling','Machine Learning','Deep Learning','LLM','OCR','PWA','Firebase','Triton','Swift','Three.js','GSAP','WebGL','Cloudflare Workers','MLflow','Unity Catalog','Prometheus','Kubebuilder','Agent evaluations','Prompt injection','GPU kernels','Security','Accessibility','FFmpeg','Design tokens','Data analytics'];
const aliases = {'node.js':['nodejs','node js'], 'next.js':['nextjs','next js'], 'postgresql':['postgres'], 'javascript':['js'], 'typescript':['ts'], 'scikit-learn':['sklearn','scikit learn'], 'gcp':['google cloud'], 'rest':['rest api','restful'], 'spark':['apache spark'], 'c++':['cpp']};
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function contains(text, term) {
  return [term, ...(aliases[term.toLowerCase()] || [])].some(x => new RegExp('(?<![a-z0-9])' + esc(x.toLowerCase()) + '(?![a-z0-9])', 'i').test(text));
}
export function orderedBullets(entry,wanted=[]) {
  return (entry.bullets||[]).map((text,index)=>({text,index,score:wanted.filter(k=>contains(text,k)).length})).sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.text);
}
export function analyze(profile, job) {
  const jd = [job.title, job.description].join('\n');
  const wanted = vocabulary.filter(s => contains(jd, s));
  const evidence = JSON.stringify({skills:profile.skills, experience:profile.experience, projects:profile.projects}).toLowerCase();
  const matched = wanted.filter(s => contains(evidence, s));
  const missing = wanted.filter(s => !contains(evidence, s));
  const score = wanted.length ? Math.round(matched.length / wanted.length * 100) : null;
  const ranked = (profile.projects || []).map((p, index) => ({...p, relevance: wanted.filter(s => contains(JSON.stringify(p),s)).length, index})).sort((a,b) => b.relevance-a.relevance || a.index-b.index);
  const orderedSkills = [...(profile.skills || [])].sort((a,b) => Number(contains(jd,b))-Number(contains(jd,a)));
  return {wanted, matched, missing, score, projects:ranked.slice(0,3), skills:orderedSkills};
}
/** @param {any} profile @param {any} job @param {any} [layout] */
export function prepare(profile, job, layout = null) {
  if (!profile.name?.trim() || !profile.email?.trim()) throw new Error('Add your name and email to your profile first.');
  if (!job.title?.trim() || !job.company?.trim() || !job.description?.trim()) throw new Error('Add the role, company, and full job description first.');
  const a = analyze(profile,job);
  const count=layout?.bullets||1;
  const selected=layout ? layout.projectNames.map(name=>(profile.projects||[]).find(p=>p.name===name)).filter(Boolean) : a.projects;
  const entryLines=entries=>entries.flatMap(x=>[x.name+(x.period?' | '+x.period:''),x.url||'',x.skills?.length?'Technologies: '+x.skills.join(', '):'',...(layout?.projectBullets?.[x.name]||orderedBullets(x,a.wanted)).slice(0,count).map(b=>'• '+b),'']);
  const blocks={
    education:['EDUCATION',layout?.includeSchool?profile.education:(profile.education||'').split('\n')[0]],
    experience:['EXPERIENCE',...entryLines(profile.experience||[])],
    projects:['SELECTED PROJECTS',...entryLines(selected)],
    skills:['TECHNICAL SKILLS',a.skills.slice(0,24).join(', ')],
    achievements:['ACHIEVEMENTS',...(profile.achievements||[]).slice(0,2).map(b=>'• '+b)],
    leadership:['LEADERSHIP',...(profile.leadership||[]).slice(0,1).map(b=>'• '+b)],
  };
  const lines=[profile.name,profile.headline||'',[profile.email,profile.phone,profile.location].filter(Boolean).join(' | '),[profile.github,profile.linkedin,profile.website].filter(Boolean).join(' | '),''];
  for(const section of layout?.sections||['education','experience','projects','skills','achievements','leadership'])if(blocks[section])lines.push(...blocks[section],'');
  const resume=lines.join('\n');
  const project=selected.find(p=>a.wanted.some(s=>contains(JSON.stringify(p),s)));
  const body=`Hello ${job.contactName?.trim()||'Hiring Team'},\n\nI’m applying for the ${job.title} role at ${job.company}. ${profile.headline||''}.${a.matched.length?` My background includes ${a.matched.slice(0,5).join(', ')}.`:''}\n\n${project?`A relevant project is ${project.name}: ${orderedBullets(project,a.wanted)[0]||''}${project.url?'\n'+project.url:''}\n\n`:''}I’ve attached my resume for your consideration. I’d appreciate the opportunity to discuss how I could contribute to your team.\n\nThank you,\n${profile.name}\n${profile.email}${profile.phone?'\n'+profile.phone:''}`;
  return {resume,subject:`Application: ${job.title} — ${profile.name}`,body,to:job.contactEmail||'',analysis:{...a,projects:selected},createdAt:new Date().toISOString(),source:profile.source||'Your profile',mode:'Evidence-based selection and ordering'};
}
export function parseCSV(text) {
  const rows=[]; let row=[], cell='', quoted=false;
  text=text.replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++) { const c=text[i]; if(c==='"') { if(quoted && text[i+1]==='"') {cell+='"'; i++;} else quoted=!quoted; } else if(c===','&&!quoted) {row.push(cell);cell='';} else if((c==='\n'||c==='\r')&&!quoted) {if(c==='\r'&&text[i+1]==='\n')i++; row.push(cell); if(row.some(x=>x.trim()))rows.push(row); row=[];cell='';} else cell+=c; }
  if(quoted)throw new Error('CSV contains an unclosed quoted field.');
  row.push(cell);if(row.some(x=>x.trim()))rows.push(row);
  const headers=(rows.shift()||[]).map(s=>s.trim().toLowerCase().replace(/[^a-z0-9]/g,''));
  return rows.map(r=>Object.fromEntries(headers.map((h,i)=>[h,(r[i]||'').trim()])));
}
export function importCompanies(text) {
  return parseCSV(text).map(r=>({name:r.companyname||r.company||r.name||'',website:safeUrl(r.website||r.domain||''),sector:r.sector||r.industry||r.description||'',stage:r.fundingstage||r.stage||'',location:r.location||r.headquarters||'',funding:r.totalfunding||r.funding||'',careers:safeUrl(r.careersurl||r.careers||''),source:'Tracxn CSV'})).filter(r=>r.name);
}
// Promotional source links are provenance, never application targets.
export function isOpportunityUrl(value){
 const safe=safeUrl(value);if(!safe)return false;const u=new URL(safe),h=u.hostname.toLowerCase().replace(/^www\./,'');
 if(h==='whatsapp.com'||h==='chat.whatsapp.com'||h==='wa.me'||h==='t.me'||h==='telegram.me')return false;
 if(h==='linkedin.com'&&/^\/(?:in|company)\//.test(u.pathname))return false;
 return true;
}
export function importWhatsApp(text) {
  const blocks=text.replace(/\r/g,'').split(/\n(?=(?:\[?\d{1,4}[\/.\-]\d{1,2}[\/.\-]\d{1,4}[^\n]{0,35}(?:\]| - )))/);
  const chunks=blocks.length>1 ? blocks : text.split(/\n\s*\n(?=(?:role|company|hiring|job|position|we are|https?:\/\/))/i);
  const jobs=[];const seen=new Set();
  for(const raw of chunks){ const urls=[...raw.matchAll(/https?:\/\/[^\s<>]+/g)].map(m=>m[0].replace(/[),.;]+$/,'')); if(!urls.length)continue;
    const url=urls.find(isOpportunityUrl);if(!url)continue;
    const key=canonicalUrl(url); if(!key||seen.has(key))continue;seen.add(key);
    const field = names => raw.match(new RegExp('(?:^|\\n)\\s*(?:[-•>*_]\\s*)*(?:'+names+')\\s*[:–-]\\s*([^\\n]+)','i'))?.[1]?.replace(/[*_]/g,'').trim()||'';
    const title=field('role|position|job title|job') || raw.split('\n').find(l=>/engineer|developer|analyst|intern|designer|scientist|manager/i.test(l))?.replace(/^.*? - [^:]+: /,'').replace(/[*_]/g,'').trim().slice(0,160) || 'Imported job — review role';
    jobs.push({title,company:field('company(?: name)?|organisation|organization'),location:field('location|work location'),url,description:raw.trim(),source:'WhatsApp',status:'Saved',needsReview:true,contactEmail:raw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]||''});
  }
  return jobs;
}
