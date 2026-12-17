'use client';
import { useEffect, useRef, useState, useId, cloneElement, isValidElement, type ReactNode } from 'react';
import { ArrowUpRight, ArrowDown, ArrowUp, BriefcaseBusiness, Check, ChevronRight, CircleHelp, Clock3, Download, FileText, FolderGit2, GripVertical, LayoutDashboard, ListFilter, Mail, MessageCircle, Plus, Search, Settings2, Sparkles, SquareArrowOutUpRight, Trash2, UserRound, WandSparkles, X, Columns3, List, CheckCircle2, Circle, Link2, Send, Copy, MousePointer2, ShieldCheck, ChevronDown, ExternalLink, RotateCcw } from 'lucide-react';
import { analyze, orderedBullets, canonicalUrl, importCompanies, importWhatsApp, safeUrl, stages } from '../lib/domain.mjs';
import { defaultLayout, sections as allSections } from '../lib/resume.mjs';
import ResumePaper from './resume-paper';
import Desk from './desk';
import FormHistory from './form-history';
import CareerPanel from './career-panel';
import {TailoringReview,ApplicationTools} from './career-tools';
import { applicationCategory } from '../lib/application-tracker.mjs';
import { placeProject } from '../lib/resume-placement.mjs';
import { blankProfile, type Profile, type Job, type Company, type Entry } from '../lib/types';

type View='apply'|'leads'|'tracker'|'resume'|'profile'|'sources'|'autofill';
type Layout={sections:string[];projectNames:string[];bullets:number;includeSchool:boolean;template?:string;projectBullets?:Record<string,string[]>;sourceIds?:string[];reviewed?:boolean};
type TimelineEvent={id:string;jobId:string;type:string;text:string;at:string;sender?:string;snippet?:string;threadId?:string};
type Snapshot={profile:Profile|null;jobs:Job[];companies:Company[];events:TimelineEvent[];resume:any;desk?:any;deliveries:any[];catalog:any[];answers:{label:string;value:string}[]};
const fresh:Snapshot={profile:null,jobs:[],companies:[],events:[],resume:null,deliveries:[],catalog:[],answers:[]};
const labels:Record<string,string>={education:'Education',experience:'Experience',projects:'Selected projects',skills:'Technical skills',achievements:'Achievements',leadership:'Leadership'};
const nav=[{id:'leads',label:'Leads',icon:Search},{id:'tracker',label:'Tracker',icon:BriefcaseBusiness},{id:'resume',label:'Resume studio',icon:FileText},{id:'profile',label:'Profile & projects',icon:UserRound},{id:'autofill',label:'Application autofill',icon:MousePointer2},{id:'sources',label:'Connections',icon:Link2}];
function date(s?:string){if(!s)return '—';return new Date(s).toLocaleDateString(undefined,{day:'numeric',month:'short'})}
function uid(){return crypto.randomUUID()}
function file(name:string,content:string,type='text/plain'){const u=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function pdfFile(content:string,name='Resume.pdf'){const bytes=Uint8Array.from(atob(content),c=>c.charCodeAt(0));const u=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
async function api(path:string,data?:unknown):Promise<any>{const r=await fetch(path,{method:data?'POST':'GET',headers:data?{'Content-Type':'application/json'}:undefined,body:data?JSON.stringify(data):undefined});const v:any=await r.json();if(!r.ok)throw new Error([v.error,...(v.details||[])].join(' '));return v}
function Field({label,children,hint}:{label:string;children:ReactNode;hint?:string}){const generated=useId();const id=(children as any)?.props?.id||generated;return <div className="field"><label htmlFor={id}>{label}</label>{isValidElement(children)?cloneElement(children as any,{id,...(hint?{'aria-describedby':id+'-hint'}:{})}):children}{hint&&<small id={id+'-hint'}>{hint}</small>}</div>}
function Tag({children,tone='neutral'}:{children:ReactNode;tone?:string}){return <span className={'tag '+tone}>{children}</span>}
function Empty({icon:Icon=BriefcaseBusiness,title,children,action}:{icon?:any;title:string;children:ReactNode;action?:ReactNode}){return <div className="empty"><div className="empty-icon"><Icon size={25}/></div><h3>{title}</h3><p>{children}</p>{action}</div>}
function Modal({title,children,onClose,wide=false}:{title:string;children:ReactNode;onClose:()=>void;wide?:boolean}){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{ref.current?.showModal()},[]);return <dialog ref={ref} aria-label={title} className={'modal '+(wide?'wide':'')} onCancel={onClose} onClick={e=>{if(e.target===ref.current)onClose()}}><header><h2>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20}/></button></header>{children}</dialog>}
function newJob():Job{return {id:uid(),title:'',company:'',description:'',url:'',location:'',source:'Manual',status:'Saved',contactEmail:'',notes:'',deadline:'',followUp:'',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}}
function reorder<T>(items:T[],from:number,to:number){const next=[...items];const [item]=next.splice(from,1);next.splice(to,0,item);return next}

export default function Workspace(){
 const [view,setView]=useState<View>('apply');const [data,setData]=useState<Snapshot>(fresh);const [ready,setReady]=useState(false);const [error,setError]=useState('');const [busy,setBusy]=useState('');const [toast,setToast]=useState('');const [connections,setConnections]=useState<any>({});const [selected,setSelected]=useState<Job|null>(null);const [modal,setModal]=useState('');const [query,setQuery]=useState('');const [stage,setStage]=useState('All');const [category,setCategory]=useState('All');const [board,setBoard]=useState(false);const [resumeJob,setResumeJob]=useState('');const [dragJob,setDragJob]=useState('');const [incoming,setIncoming]=useState<any>(null);const [assistantJob,setAssistantJob]=useState('');
 async function refresh(){const [d,c]=await Promise.all([api('/api/workspace'),api('/api/integrations')]);setData(d);setConnections(c);return d as Snapshot}
 useEffect(()=>{let live=true;(async()=>{try{const d=await api('/api/workspace');if(live){await refresh();setReady(true)}}catch(e){if(live)setError((e as Error).message)}})();const syncView=()=>{const hash=window.location.hash.slice(1);setView(nav.some(n=>n.id===hash)?hash as View:'apply')};syncView();const params=new URLSearchParams(window.location.search),connected=params.get('connected'),oauthError=params.get('connect_error');if(connected==='gmail')setToast('Gmail connected');if(oauthError){const messages:Record<string,string>={invalid_state:'Google sign-in expired. Try again.',expired_state:'Google sign-in expired. Try again.',access_denied:'Google access was cancelled.',missing_code:'Google did not return an authorization code.',missing_client:'Add your Google OAuth client details and try again.',token_exchange:'Google could not exchange the code. Check the redirect URI and OAuth client.',missing_scope:'Allow Gmail read and send access to connect.',gmail_check:'Gmail API check failed. Enable the Gmail API and try again.'};setToast(messages[oauthError]||'Google connection failed. Check the Google Cloud setup and try again.')}if(connected||oauthError)window.history.replaceState(null,'',window.location.pathname+'#apply');window.addEventListener('hashchange',syncView);return()=>{live=false;window.removeEventListener('hashchange',syncView)}},[]);
 useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(''),6000);return()=>clearTimeout(t)}},[toast]);
 function go(v:View){setView(v);window.location.hash=v}
 async function run(label:string,fn:()=>Promise<void>){if(busy)return;setBusy(label);try{await fn()}catch(e){setToast((e as Error).message)}finally{setBusy('')}}
 async function saveJob(j:Job){await api('/api/workspace',{action:'saveJob',data:j});const d=await refresh();return d.jobs.find(x=>x.id===j.id)!}
 async function changeStage(j:Job,status:string){await run('Updating status',async()=>{await saveJob({...j,status});setToast('Application status updated.')})}
 const profile=data.profile||blankProfile;const filtered=data.jobs.filter(j=>(stage==='All'||j.status===stage)&&(category==='All'||applicationCategory(j)===category)&&[j.company,j.title,j.location,j.source].join(' ').toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
 const pipelineStages=[...new Set([...stages,...data.jobs.map(j=>j.status)])];
 const active=data.jobs.filter(j=>!['Rejected','Archived'].includes(j.status));const replies=data.events.filter(e=>e.type==='reply');const due=data.jobs.filter(j=>j.followUp&&j.followUp<=new Date().toISOString().slice(0,10)&&!['Offer','Rejected','Archived'].includes(j.status));
 const counts=[{label:'In your pipeline',value:active.length,detail:'Every opportunity, in one place',icon:BriefcaseBusiness},{label:'Applications sent',value:data.jobs.filter(j=>['Applied','Interviewing','Offer'].includes(j.status)).length,detail:'Submission status you recorded',icon:Send},{label:'Conversations',value:new Set(replies.map(e=>e.jobId)).size,detail:'Applications with a recorded reply',icon:MessageCircle},{label:'Follow-ups due',value:due.length,detail:'Keep the conversation moving',icon:Clock3}];
 return <div className={'shell af-workspace dk-workspace '+(view==='apply'?'af-home':'af-tools-open')}>
 <header className="af-header"><button className="af-brand" aria-label="Applyflow home" onClick={()=>go('apply')}><span className="af-brand-object"><ArrowUpRight size={21}/></span>applyflow<span className="af-brand-period">.</span></button><div className="af-header-actions"><button className={'af-tracker-link '+(view==='tracker'?'is-active':'')} onClick={()=>go('tracker')}><BriefcaseBusiness size={15}/>Tracker{data.jobs.length>0&&<span>{data.jobs.length}</span>}</button><details className="af-menu" onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;(e.currentTarget.querySelector('summary') as HTMLElement)?.focus()}}}><summary aria-label="Workspace options"><span>{profile.name?profile.name.split(' ').map(x=>x[0]).join('').slice(0,2):<UserRound size={17}/>}</span><ChevronDown size={12}/></summary><div className="af-menu-content"><small>YOUR WORKSPACE</small>{nav.filter(n=>n.id!=='tracker').map(n=><button key={n.id} onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');go(n.id as View)}}><n.icon size={15}/>{n.label}</button>)}</div></details></div></header>
 <div className="main-shell"><main className="af-main">
 {view!=='apply'&&<div className="af-tool-back"><button onClick={()=>go('apply')} aria-label="Back to desk"><ArrowDown size={14}/> Desk</button><span>{nav.find(n=>n.id===view)?.label}</span></div>}

 {error?<Empty icon={CircleHelp} title="Let’s reconnect your workspace">{error}<br/><a href="/signin-with-chatgpt?return_to=/" target="_top">Sign in again</a></Empty>:!ready?<div className="loading"><span className="spinner"/> Opening your workspace…</div>:<>
 <div hidden={view!=='apply'}><Desk saved={data.desk} profile={profile} jobs={data.jobs} connections={connections} onRefresh={refresh} incoming={incoming} onOpen={(v:View,id?:string)=>{if(v==='autofill')setAssistantJob(id||'');go(v)}} onCustomize={(id:string)=>{setResumeJob(id);go('resume')}}/></div>
 {view==='leads'&&<CareerPanel mode="leads" profile={profile} jobs={data.jobs} onRefresh={refresh} onApplication={async(j:Job,prepare:boolean)=>{await refresh();if(prepare){setIncoming({...j,_selection:uid()});go('apply')}else setToast('Saved to your tracker.')}}/>}
 {view==='tracker'&&<><div className="page-heading"><div><h1>Applications</h1></div><button className="primary" onClick={()=>setSelected(newJob())}><Plus size={17}/> Add</button></div>
 <div className="pipeline-summary" aria-label="Application overview">{counts.map(c=><div key={c.label}><strong>{c.value}</strong><span>{c.label}</span></div>)}</div>
 {due.length>0&&<div className="notice"><Clock3 size={17}/><span>{due.length} follow-up{due.length===1?' is':'s are'} due. <button className="text-button" onClick={()=>setSelected(due[0])}>Open the next one <ArrowUpRight size={14}/></button></span></div>}
 <section className="panel"><div className="panel-heading"><div className="inline"><h2>Application pipeline</h2><Tag>{data.jobs.length} total</Tag></div><div className="inline"><a className="secondary small" href="/api/tracker?format=csv" download><Download size={15}/> Spreadsheet</a><button className="secondary small" onClick={()=>go('leads')}><MessageCircle size={15}/> Import job posts</button><div className="segmented"><button aria-label="List view" className={!board?'chosen':''} onClick={()=>setBoard(false)}><List size={16}/></button><button aria-label="Board view" className={board?'chosen':''} onClick={()=>setBoard(true)}><Columns3 size={16}/></button></div></div></div>
 <div className="filters"><div className="search"><Search size={16}/><input aria-label="Search applications" placeholder="Search roles, companies, locations…" value={query} onChange={e=>setQuery(e.target.value)}/></div><label className="filter-select"><ListFilter size={15}/><select aria-label="Filter application category" value={category} onChange={e=>setCategory(e.target.value)}>{['All','Email','Web forms','LinkedIn','Unverified'].map(c=><option key={c}>{c}</option>)}</select></label><label className="filter-select"><select aria-label="Filter application status" value={stage} onChange={e=>setStage(e.target.value)}>{['All',...pipelineStages].map(s=><option key={s}>{s}</option>)}</select></label></div>
 {!data.jobs.length?<Empty title="No applications yet">Add a job or import a WhatsApp post to get started.</Empty>:!filtered.length?<Empty title="No matching applications">Try another search or status filter.</Empty>:board?<div className="kanban">{pipelineStages.filter(s=>s!=='Archived'||filtered.some(j=>j.status===s)).map(s=><div key={s} className="kanban-column" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const j=data.jobs.find(j=>j.id===dragJob);if(j)void changeStage(j,s);setDragJob('')}}><div className="column-title"><span className={'stage-dot '+s.toLowerCase()}/>{s}<small>{filtered.filter(j=>j.status===s).length}</small></div>{filtered.filter(j=>j.status===s).map(j=><button key={j.id} draggable onDragStart={()=>setDragJob(j.id)} onClick={()=>setSelected(j)} className="job-card"><span className="company-initial">{j.company?.[0]||'?'}</span><strong>{j.title}</strong><span>{j.company||'Review company'}</span><small>{j.location||'Location not added'}</small><div><Tag tone={j.source==='WhatsApp'?'green':'neutral'}>{j.source}</Tag>{j.artifact&&<FileText size={14}/>}</div></button>)}</div>)}</div>:<div className="table-wrap"><table><thead><tr><th>OPPORTUNITY</th><th>STATUS</th><th>CATEGORY / SOURCE</th><th>RESUME</th><th>FOLLOW-UP</th><th/></tr></thead><tbody>{filtered.map(j=><tr key={j.id}><td><button className="job-link" onClick={()=>setSelected(j)}><span className="company-initial">{j.company?.[0]||'?'}</span><span><strong>{j.title}</strong><small>{j.company||'Review company'}{j.location?' · '+j.location:''}</small></span></button></td><td><Tag tone={j.status==='Offer'?'green':j.status==='Rejected'?'red':j.status==='Interviewing'?'purple':'neutral'}><span className={'stage-dot '+j.status.toLowerCase()}/>{j.status}</Tag></td><td><Tag>{applicationCategory(j)}</Tag><span className="source-label">{j.source==='WhatsApp'?<MessageCircle size={14}/>:<Link2 size={14}/>} {j.source}</span></td><td>{j.artifact?<button className="text-button" onClick={()=>{setResumeJob(j.id);go('resume')}}><FileText size={14}/> Prepared</button>:<span className="muted">Not prepared</span>}</td><td>{date(j.followUp)}</td><td><button aria-label={'Open '+j.title} className="icon-button" onClick={()=>setSelected(j)}><ArrowUpRight size={17}/></button></td></tr>)}</tbody></table></div>}
 </section><CareerPanel mode="activity" profile={profile} jobs={data.jobs} onRefresh={refresh}/></>}
 {view==='resume'&&<ResumeBuilder profile={profile} jobs={data.jobs} initialJob={resumeJob} saved={data.resume} connections={connections} busy={busy} run={run} refresh={refresh} notify={setToast}/>}
 {view==='profile'&&<><CareerPanel mode="knowledge" profile={profile} jobs={data.jobs} onRefresh={refresh}/><ProfileEditor key={profile.source+profile.name} profile={profile} catalog={data.catalog} busy={busy} onSave={(p:Profile)=>run('Saving profile',async()=>{await api('/api/workspace',{action:'saveProfile',data:p});await refresh();setToast('Profile saved. Existing application snapshots stay unchanged.')})}/></>}
 {view==='sources'&&<CareerPanel mode="connections" profile={profile} jobs={data.jobs} companies={data.companies} onRefresh={refresh} onImportCompanies={()=>setModal('csv')} onOpenLeads={()=>go('leads')}/>}
 {view==='autofill'&&<Autofill initialJob={assistantJob} profile={profile} jobs={data.jobs} savedAnswers={data.answers} notify={setToast} busy={busy} onSave={(answers:{label:string;value:string}[])=>run('Saving reusable answers',async()=>{await api('/api/workspace',{action:'saveAnswers',data:answers});await refresh();setToast('Reusable answers saved.')})}/>}
 </>}
 </main></div>
 {toast&&<div role="status" className="toast"><CircleHelp size={17}/><span>{toast}</span><button aria-label="Dismiss notification" onClick={()=>setToast('')}><X size={16}/></button></div>}
 {busy&&<div className="busy" role="status"><span className="spinner"/>{busy}…</div>}
 {selected&&<JobEditor job={selected} events={data.events.filter(e=>e.jobId===selected.id)} delivery={data.deliveries.find(d=>d.jobId===selected.id)} busy={busy} connections={connections} onClose={()=>setSelected(null)} onSave={(j:Job)=>run('Saving opportunity',async()=>{const saved=await saveJob(j);setSelected(saved);setToast('Opportunity saved.')})} onPrepare={(j:Job)=>run('Preparing application',async()=>{await saveJob(j);await api('/api/prepare',{id:j.id});const d=await refresh();setSelected(d.jobs.find(x=>x.id===j.id)!);setToast('Tailored resume and email draft are ready.')})} onOpenResume={(j:Job)=>{setResumeJob(j.id);go('resume');setSelected(null)}} onAction={(label:string,fn:()=>Promise<void>)=>run(label,async()=>{await fn();const d=await refresh();setSelected(d.jobs.find(x=>x.id===selected.id)||null)})} notify={setToast}/>}
 {['whatsapp','csv'].includes(modal)&&<ImportDialog kind={modal} busy={busy} onClose={()=>setModal('')} onImport={text=>run('Importing',async()=>{if(modal==='whatsapp'){const incoming=importWhatsApp(text);let added=0;const urls=new Set(data.jobs.map(j=>canonicalUrl(j.url)).filter(Boolean));for(const j of incoming){const url=canonicalUrl(j.url);if(urls.has(url))continue;urls.add(url);await api('/api/workspace',{action:'saveJob',data:{...newJob(),...j}});added++}if(!incoming.length)throw new Error('No job links found. Include the original application URL in each message.');setToast(`${added} opportunities imported. ${incoming.length-added} duplicates skipped. Review the company and role before preparing.`)}else{const incoming=importCompanies(text);if(!incoming.length)throw new Error('No companies found. Include a Company Name, Company, or Name header.');const known=new Set(data.companies.map(c=>c.name.toLowerCase()));const unique=incoming.filter(c=>{const k=c.name.toLowerCase();if(known.has(k))return false;known.add(k);return true}).map(c=>({...c,id:uid()}));await api('/api/workspace',{action:'saveCompanies',data:unique});setToast(`${unique.length} companies imported.`)}await refresh();setModal('')})}/>}
 {['gmail','compiler'].includes(modal)&&<Modal title={modal==='gmail'?'Connect your sending account':'Compile a one-page LaTeX resume'} onClose={()=>setModal('')}><div className="modal-body prose">{modal==='gmail'?<><p>Gmail is {connections.gmail?'configured on the server':'not configured yet'}. Add these server environment variables using your own Google OAuth app:</p><code>GMAIL_CLIENT_ID<br/>GMAIL_CLIENT_SECRET<br/>GMAIL_REFRESH_TOKEN</code><p>Request <strong>gmail.send</strong> to send applications and <strong>gmail.readonly</strong> to sync replies. The refresh token should belong to your sending account.</p><p>You can already prepare emails and download drafts. Sending records a delivery receipt. Gmail conversations appear on the timeline when you sync or link them.</p><a href="https://developers.google.com/workspace/gmail/api/auth/web-server" target="_blank" rel="noreferrer">Google’s server-side authorization guide <ExternalLink size={14}/></a></>:<><p>The project includes a local compiler using Tectonic and Poppler. It tries 10, 9.5, then 9 pt, and returns a PDF only after verifying it contains exactly one page.</p><code>npm run setup:local<br/>npm run compiler<br/>npm run dev</code><p>Local configuration is created in the ignored <strong>.dev.vars</strong> file. For the hosted workspace, configure a reachable compiler service through <strong>LATEX_COMPILER_URL</strong> and <strong>LATEX_COMPILER_TOKEN</strong>.</p><p>You can download LaTeX source and use browser Print / Save PDF without a compiler connection. Browser printing does not verify the LaTeX page count.</p></>}</div></Modal>}
 </div>
}

function SourceCard({icon:Icon,title,tag,text,action,onClick}:any){return <section className="source-card"><div className="inline spread"><span className="source-icon"><Icon size={23}/></span><Tag tone={tag.includes('ready')||tag==='Configured'?'green':'neutral'}>{tag}</Tag></div><h3>{title}</h3><p>{text}</p><button className="text-button" onClick={onClick}>{action}<ArrowUpRight size={15}/></button></section>}
function ImportDialog({kind,busy,onClose,onImport}:{kind:string;busy:string;onClose:()=>void;onImport:(s:string)=>void}){const [text,setText]=useState('');return <Modal title={kind==='whatsapp'?'Bring in your job posts':'Import your company watchlist'} onClose={onClose}><div className="modal-body"><p className="muted">{kind==='whatsapp'?'Paste forwarded messages or a WhatsApp text export. Include application links; role, company and location labels improve extraction.':'Upload a Tracxn CSV export. Supported columns include Company Name, Website, Sector, Funding Stage, Location, Total Funding, and Careers URL.'}</p><Field label={kind==='whatsapp'?'Job messages':'CSV contents'}><textarea rows={12} value={text} onChange={e=>setText(e.target.value)} placeholder={kind==='whatsapp'?'Company: Example\nRole: Backend Engineer\nLocation: Bengaluru\nhttps://example.com/careers/backend':'Company Name,Website,Sector,Funding Stage\nExample,https://example.com,SaaS,Series A'}/></Field><Field label="Or choose a file"><input type="file" accept={kind==='whatsapp'?'.txt':'.csv'} onChange={async e=>{const f=e.target.files?.[0];if(f&&f.size<=1000000)setText(await f.text());else if(f)alert('Choose a file smaller than 1 MB.')}}/></Field></div><div className="modal-footer"><button className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={!!busy||!text.trim()} onClick={()=>onImport(text)}>Import <ArrowUpRight size={15}/></button></div></Modal>}

function JobEditor({job,events,delivery,busy,connections,onClose,onSave,onPrepare,onOpenResume,onAction,notify}:any){
 const [j,setJ]=useState<Job>(job);const [tab,setTab]=useState('details');const [note,setNote]=useState('');const [eventType,setEventType]=useState('note');const [threads,setThreads]=useState<any[]>([]);const [email,setEmail]=useState({to:job.artifact?.to||job.contactEmail||'',subject:job.artifact?.subject||'',body:job.artifact?.body||''});
 useEffect(()=>{setJ(job);if(job.artifact)setEmail({to:job.artifact.to||job.contactEmail||'',subject:job.artifact.subject||'',body:job.artifact.body||''})},[job]);
 const set=(k:keyof Job,v:string)=>setJ({...j,[k]:v});
 const artifact=job.artifact;
 return <Modal title={job.company?job.title:'A new opportunity'} onClose={onClose} wide><div className="dialog-tabs">{['details','timeline','email'].map(t=><button key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t==='details'?'Job details':t==='timeline'?`Timeline · ${events.length}`:'Email & resume'}</button>)}</div>
 {tab==='details'&&<div className="modal-body"><div className="form-grid"><Field label="Role / job title"><input value={j.title} onChange={e=>set('title',e.target.value)} placeholder="e.g. Software Engineer" required/></Field><Field label="Company"><input value={j.company} onChange={e=>set('company',e.target.value)} placeholder="Company name" required/></Field><Field label="Application URL"><input type="url" value={j.url} onChange={e=>set('url',e.target.value)} placeholder="https://…"/></Field><Field label="Location"><input value={j.location} onChange={e=>set('location',e.target.value)} placeholder="Remote, Bengaluru…"/></Field><Field label="Status"><select value={j.status} onChange={e=>set('status',e.target.value)}>{[...new Set([...stages,j.status])].map(s=><option key={s}>{s}</option>)}</select></Field><Field label="Source"><select value={j.source} onChange={e=>set('source',e.target.value)}>{['Manual','WhatsApp','LinkedIn','Company website','Referral','Tracxn','Other'].map(s=><option key={s}>{s}</option>)}</select></Field><Field label="Recruiter email"><input type="email" value={j.contactEmail} onChange={e=>set('contactEmail',e.target.value)} placeholder="Optional"/></Field><Field label="Recruiter name"><input value={j.contactName||''} onChange={e=>set('contactName',e.target.value)} placeholder="Optional"/></Field><Field label="Application deadline"><input type="date" value={j.deadline||''} onChange={e=>set('deadline',e.target.value)}/></Field><Field label="Follow-up date"><input type="date" value={j.followUp||''} onChange={e=>set('followUp',e.target.value)}/></Field></div><Field label="Job description" hint="Paste the full JD for useful keyword matching and project selection."><textarea rows={9} value={j.description} onChange={e=>set('description',e.target.value)} placeholder="Responsibilities, required skills and qualifications…"/></Field><Field label="Your notes"><textarea rows={3} value={j.notes||''} onChange={e=>set('notes',e.target.value)} placeholder="Referral, compensation, questions to ask…"/></Field>{j.needsReview&&<div className="notice">Imported from a job post. Check the role, company and description before preparing.</div>}</div>}
 {tab==='timeline'&&<div className="modal-body"><ApplicationTools job={job} busy={busy} onAction={onAction}/><div className="inline spread"><p className="muted">The story of this application, from first save to next steps.</p><button className="secondary small" disabled={!!busy} onClick={()=>onAction('Syncing replies',async()=>{await api('/api/mail',{action:'sync',id:job.id});notify('Gmail conversation synced. Repeated messages are skipped.')})}><Mail size={15}/> Sync replies</button></div><div className="timeline">{events.length?[...events].sort((a:any,b:any)=>b.at.localeCompare(a.at)).map((e:TimelineEvent)=><div className="timeline-event" key={e.id}><span className={'event-dot '+e.type}>{e.type==='reply'?<Mail size={14}/>:e.type==='status'?<ArrowUp size={14}/>:<Check size={14}/>}</span><div><div className="inline spread"><strong>{e.type==='reply'?'Email reply':e.type==='prepared'?'Application prepared':e.type==='status'?'Status changed':e.type==='saved'?'Opportunity saved':e.type==='resume'?'Resume saved':e.type==='email'?'Outgoing email':e.type==='interview'?'Interview':e.type==='followup'?'Follow-up':'Note'}</strong><small>{new Date(e.at).toLocaleString()}</small></div><p>{e.text}</p>{e.sender&&<small>From: {e.sender}</small>}{e.snippet&&<blockquote>{e.snippet}</blockquote>}</div></div>):<p className="muted">Save this opportunity to start its timeline.</p>}</div><div className="note-form"><Field label="Add an update"><textarea rows={3} value={note} onChange={e=>setNote(e.target.value)} placeholder="Interview scheduled, follow-up sent, recruiter replied…"/></Field><div className="inline spread"><select aria-label="Timeline update type" value={eventType} onChange={e=>setEventType(e.target.value)}>{['note','followup','reply','interview'].map(t=><option key={t}>{t}</option>)}</select><button className="primary small" disabled={!!busy||!note.trim()} onClick={()=>onAction('Adding update',async()=>{await api('/api/workspace',{action:'addEvent',id:job.id,type:eventType,text:note});setNote('')})}><Plus size={15}/> Add update</button></div></div></div>}
 {tab==='email'&&<div className="modal-body">{!artifact?<Empty icon={FileText} title="Prepare your application first">Save the full JD, then choose Prepare application.<br/>Your resume and email draft will appear here.</Empty>:<><div className="resume-summary"><FileText size={25}/><div><strong>Your tailored resume</strong><small>Saved {date(artifact.createdAt)} · {artifact.analysis?.projects?.length||0} selected projects · {artifact.pdf?'Verified one-page PDF':'LaTeX & text source'}</small></div><button className="secondary small" onClick={()=>onOpenResume(j)}>Open studio <ArrowUpRight size={14}/></button></div><details className="cp-snapshots"><summary>Resume versions · {(job.history?.length||0)+1}</summary>{[artifact,...(job.history||[]).slice().reverse()].map((a:any,i:number)=><p key={a.snapshotId||i}>{new Date(a.createdAt).toLocaleString()} · {a.layout?.projectNames?.join(', ')} {a.pdf&&<button className="text-button" onClick={()=>pdfFile(a.pdf,`Resume-${i+1}.pdf`)}>Download PDF</button>} <button className="text-button" onClick={()=>file(`Resume-${i+1}.tex`,a.latex)}>LaTeX</button></p>)}</details><div className="chips">{(artifact.analysis?.matched||[]).map((s:string)=><Tag key={s} tone="green">{s}</Tag>)}</div><div className="form-grid"><Field label="To"><input type="email" value={email.to} onChange={e=>setEmail({...email,to:e.target.value})}/></Field><Field label="Subject"><input value={email.subject} onChange={e=>setEmail({...email,subject:e.target.value})}/></Field></div><Field label="Email draft"><textarea rows={13} value={email.body} onChange={e=>setEmail({...email,body:e.target.value})}/></Field><p className="muted small-text">Attachment: {artifact.pdf?'Resume.pdf (verified one page)':'Resume.txt — compile a PDF in the studio to attach it instead.'} Sending an email does not mark a website application as submitted.</p>{delivery&&<div className="notice">Delivery: <strong>{delivery.status}</strong>{delivery.providerId?' · Gmail receipt '+delivery.providerId:''}</div>}<div className="inline wrap"><button className="secondary" onClick={()=>{const text=`To: ${email.to}\nSubject: ${email.subject}\n\n${email.body.replace('I’ve attached my resume','I’m sharing my resume')}`;file('application-email.txt',text);notify('Draft downloaded. Attach your resume before sending.')}}><Download size={15}/> Download draft</button><button className="primary" disabled={!!busy||!connections.gmail||!!delivery||!email.to} onClick={()=>onAction('Sending application email',async()=>{await api('/api/send',{id:job.id,...email});notify('Email sent. Delivery receipt saved to the timeline.')})}><Send size={15}/>{delivery?.status==='sent'?'Email sent':connections.gmail?'Send via Gmail':'Gmail setup needed'}</button></div></>}
 <div className="link-conversation"><h3>Link an existing conversation</h3><p className="muted">Find recent threads with the recruiter, then choose the conversation for this application. Status changes remain yours to record.</p><button className="secondary small" disabled={!!busy||!connections.gmail} onClick={()=>onAction('Finding conversations',async()=>{const r=await api('/api/mail',{action:'search',id:job.id});setThreads(r.threads);if(!r.threads.length)notify('No recent recruiter conversations found.')})}><Search size={14}/> Find replies</button>{threads.map(t=><div className="thread-option" key={t.id}><div><strong>{t.subject}</strong><p>{t.snippet}</p></div><button className="secondary small" onClick={()=>onAction('Linking conversation',async()=>{await api('/api/mail',{action:'link',id:job.id,threadId:t.id});setThreads([]);notify('Conversation linked and replies added to the timeline.')})}>Link</button></div>)}</div></div>}
 <div className="modal-footer"><div>{safeUrl(j.url)&&<a className="text-button" href={safeUrl(j.url)} target="_blank" rel="noreferrer">Open application <ExternalLink size={14}/></a>}</div><div className="inline"><button className="secondary" disabled={!!busy} onClick={()=>onSave(j)}>Save details</button><button className="primary" disabled={!!busy||!j.title.trim()||!j.company.trim()||!j.description.trim()} onClick={()=>onPrepare(j)}><WandSparkles size={16}/> Prepare application</button></div></div></Modal>
}

function ResumeBuilder({profile,jobs,initialJob,saved,connections,busy,run,refresh,notify}:any) {
  type DragItem = {kind:'project';name:string}|{kind:'section';index:number};
  const [jobId,setJobId] = useState(initialJob||'');
  const job = jobs.find((j:Job)=>j.id===jobId);
  const [layout,setLayout] = useState<Layout>(()=>job?.artifact?.layout||saved?.layout||defaultLayout(profile,job||{}));
  const [result,setResult] = useState<any>(job?.artifact||saved);
  const [jd,setJd] = useState('');
  const [panel,setPanel] = useState<'layout'|'tailor'|null>(null);
  const [projectSearch,setProjectSearch] = useState('');
  const [drag,setDrag] = useState<DragItem|null>(null);
  const [overPage,setOverPage] = useState(false);
  const [dropBefore,setDropBefore] = useState<string|null>(null);
  const [showPdf,setShowPdf] = useState(false);
  const [history,setHistory] = useState<Layout[]>([]);
  const draftKey='applyflow-resume-draft-'+(jobId||'general');
  const exportMenu = useRef<HTMLDetailsElement>(null);
  const target = job||{description:jd};
  const analysis = analyze(profile,target);
  const matches = profile.projects.filter((p:Entry)=>[p.name,...(p.skills||[])].join(' ').toLowerCase().includes(projectSearch.toLowerCase()));

  useEffect(()=>{
    const selectedJob=jobs.find((j:Job)=>j.id===jobId);
    let draft:any=null;try{draft=JSON.parse(localStorage.getItem('applyflow-resume-draft-'+(jobId||'general'))||'null')}catch{}
    const restored=draft?.layout?.projectNames?.every((name:string)=>profile.projects.some((p:Entry)=>p.name===name))?draft.layout:null;
    setLayout(restored||selectedJob?.artifact?.layout||(!jobId?saved?.layout:null)||defaultLayout(profile,selectedJob||{}));
    setResult(restored?null:selectedJob?.artifact||(!jobId?saved:null));
    setShowPdf(false);
    setHistory([]);
  },[jobId]);

  function change(next:Layout) {
    setHistory(previous=>[...previous.slice(-19),layout]);
    if(next.projectBullets)next={...next,projectBullets:Object.fromEntries(Object.entries(next.projectBullets).filter(([name])=>next.projectNames.includes(name)))};
    setLayout(next);
    localStorage.setItem(draftKey,JSON.stringify({layout:next,at:new Date().toISOString()}));
    setResult(null);
    setShowPdf(false);
  }
  function undo() {
    const previous=history.at(-1);
    if(!previous)return;
    setLayout(previous);
    localStorage.setItem(draftKey,JSON.stringify({layout:previous,at:new Date().toISOString()}));
    setHistory(history.slice(0,-1));
    setResult(null);
    setShowPdf(false);
  }
  function endDrag() { setDrag(null);setOverPage(false);setDropBefore(null); }
  function startProject(event:React.DragEvent,name:string) {
    event.stopPropagation();
    event.dataTransfer.setData('application/x-applyflow-project',name);
    event.dataTransfer.effectAllowed='copyMove';
    setDrag({kind:'project',name});
    setShowPdf(false);
  }
  function addProject(name:string,before:string|null=null) {
    if(!profile.projects.some((p:Entry)=>p.name===name))return;
    if(!layout.projectNames.includes(name)&&layout.projectNames.length>=6) {
      notify('The page has six projects. Remove one before adding another.');
      return;
    }
    const names=placeProject(layout.projectNames,name,before);
    if(names!==layout.projectNames) {
      change({...layout,projectNames:names,sections:layout.sections.includes('projects')?layout.sections:[...layout.sections,'projects']});
    }
    endDrag();
  }
  function editProjectBullet(name:string,index:number,value:string){
    const entry=profile.projects.find((p:Entry)=>p.name===name);if(!entry)return;
    const bullets=[...(layout.projectBullets?.[name]||orderedBullets(entry,analysis.wanted).slice(0,layout.bullets))];
    bullets[index]=value;
    change({...layout,projectBullets:{...layout.projectBullets,[name]:bullets}});
  }
  function projectFromDrop(event:React.DragEvent) {
    return event.dataTransfer.getData('application/x-applyflow-project')||(drag?.kind==='project'?drag.name:'');
  }
  function acceptsProject(event:React.DragEvent) {
    return drag?.kind==='project'||event.dataTransfer.types.includes('application/x-applyflow-project');
  }
  function overCanvas(event:React.DragEvent) {
    if(!acceptsProject(event))return;
    event.preventDefault();
    event.dataTransfer.dropEffect='copy';
    setOverPage(true);
    setDropBefore(null);
  }
  function dropOnCanvas(event:React.DragEvent) {
    if(!acceptsProject(event))return;
    event.preventDefault();event.stopPropagation();
    const name=projectFromDrop(event);
    if(name)addProject(name);else endDrag();
  }
  function overProject(event:React.DragEvent,name:string) {
    if(!acceptsProject(event))return;
    event.preventDefault();event.stopPropagation();
    const box=event.currentTarget.getBoundingClientRect();
    const index=layout.projectNames.indexOf(name);
    const before=event.clientY<box.top+box.height/2?name:layout.projectNames[index+1]||null;
    setOverPage(true);setDropBefore(before);
  }
  function dropOnProject(event:React.DragEvent,name:string) {
    if(!acceptsProject(event))return;
    event.preventDefault();event.stopPropagation();
    const box=event.currentTarget.getBoundingClientRect();
    const index=layout.projectNames.indexOf(name);
    const before=event.clientY<box.top+box.height/2?name:layout.projectNames[index+1]||null;
    addProject(projectFromDrop(event),before);
  }
  async function exportResume(compile:boolean) {
    if(exportMenu.current)exportMenu.current.open=false;
    await run(compile?'Compiling resume':'Saving resume',async()=>{
      const response=await api('/api/resume',{id:jobId||undefined,layout,baseSnapshotId:job?.artifact?.snapshotId||null,targetJD:!jobId?jd:undefined,compile});
      setResult(response);localStorage.removeItem(draftKey);await refresh();
      if(compile) {
        pdfFile(response.pdf);file('Resume.tex',response.latex);setShowPdf(true);
        notify(`One-page PDF verified at ${response.font} pt. PDF and LaTeX downloaded.`);
      } else {
        file('Resume.tex',response.latex);notify('Resume saved and LaTeX downloaded.');
      }
    });
  }
  function moveSection(index:number,to:number) {
    change({...layout,sections:reorder(layout.sections,index,to)});
  }

  return <div className="resume-studio">
    <header className="rs-heading">
      <div><h1>Resume studio</h1></div>
      <div className="rs-actions">
        <button className="rs-tool" aria-label="Undo last resume change" title="Undo" disabled={!history.length} onClick={undo}><RotateCcw size={16}/></button>
        <button className="rs-tool" onClick={()=>setPanel('tailor')}><WandSparkles size={15}/><span>Tailor to JD</span></button>
        <button className="rs-tool" onClick={()=>setPanel('layout')}><Settings2 size={15}/><span>Layout</span></button>
        <details className="rs-export" ref={exportMenu}>
          <summary className="primary"><Download size={15}/> Export <ChevronDown size={13}/></summary>
          <div className="rs-export-menu">
            <button disabled={!!busy} onClick={()=>void exportResume(false)}><FileText size={15}/> Download LaTeX</button>
            <button disabled={!!busy} onClick={()=>void exportResume(true)}><Download size={15}/> Compile one-page PDF</button>
            <button onClick={()=>{if(exportMenu.current)exportMenu.current.open=false;setShowPdf(false);requestAnimationFrame(()=>window.print())}}><ExternalLink size={15}/> Print / Save PDF</button>
          </div>
        </details>
      </div>
    </header>
    <div className="rs-workspace">
      <aside className="rs-library" aria-label="Project library">
        <div className="rs-library-heading"><h2>Projects <span>{profile.projects.length}</span></h2><p>Drag in · tap +</p></div>
        <div className="rs-search"><Search size={15}/><input aria-label="Find projects" placeholder="Search projects…" value={projectSearch} onChange={e=>setProjectSearch(e.target.value)}/></div>
        <div className="rs-project-list" role="list">
          {matches.map((p:Entry)=>{
            const included=layout.projectNames.includes(p.name);
            return <div key={p.id||p.name} role="listitem" className={'rs-project-card '+(included?'included':'')} data-project-name={p.name} draggable onDragStart={e=>startProject(e,p.name)} onDragEnd={endDrag}>
              <GripVertical className="rs-card-grip" size={15}/>
              <div><h3>{p.name.split(' — ')[0]}</h3><p>{included?'On your resume':(p.skills||[]).slice(0,3).join(' · ')||p.bullets[0]?.slice(0,70)}</p></div>
              {included?<button className="rs-add-project rs-included" aria-label={'Remove '+p.name+' from resume'} title="Remove from resume" onClick={()=>change({...layout,projectNames:layout.projectNames.filter(n=>n!==p.name)})}><Check size={15}/></button>:<button className="rs-add-project" aria-label={'Add '+p.name+' to resume'} title="Add to resume" onClick={()=>addProject(p.name)}><Plus size={16}/></button>}
            </div>;
          })}
          {!matches.length&&<p className="rs-no-results">No projects match this search.</p>}
        </div>
        <div className="rs-library-footer"><GripVertical size={14}/><span>Drag onto the page, or use +</span></div>
      </aside>
      <section className="rs-canvas" aria-label="Resume canvas">
        <div className="rs-canvas-toolbar">
          <div><span>{job?job.company+' · '+job.title:'Your resume'}</span><small>{layout.projectNames.length} projects · click text to edit</small></div>
          {result?.pdf&&<button className="text-button" onClick={()=>setShowPdf(!showPdf)}>{showPdf?'Edit page':'View compiled PDF'}</button>}
          {result&&!result.pdf&&<span className="rs-saved"><Check size={12}/> Saved</span>}
        </div>
        <div className={'rs-page-stage '+(overPage&&drag?.kind==='project'?'rs-drop-active':'')} data-testid="resume-drop-target" onDragOver={overCanvas} onDrop={dropOnCanvas} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOverPage(false)}}>
          {drag?.kind==='project'&&<div className="rs-drop-cue" role="status"><Plus size={14}/> Drop onto your resume</div>}
          {showPdf&&result?.pdf?<iframe className="rs-pdf-preview" title="Compiled one-page resume PDF" src={'data:application/pdf;base64,'+result.pdf}/>:<ResumePaper profile={profile} layout={layout} analysis={analysis} onProjectDragStart={startProject} onProjectDragEnd={endDrag} onProjectDragOver={overProject} onProjectDrop={dropOnProject} onEditProjectBullet={editProjectBullet} onRemoveProject={(name:string)=>change({...layout,projectNames:layout.projectNames.filter(n=>n!==name)})} activeProject={drag?.kind==='project'?drag.name:null} dropBefore={overPage?dropBefore:undefined}/>}
        </div>
        <div className="rs-page-footer"><span>{result?.pages===1?'Verified one-page PDF':'Page preview'}</span><span>{connections.compiler?'LaTeX compiler connected':'LaTeX export available'}</span></div>
      </section>
    </div>
    {result?.checks&&<details className="cp-resume-checks"><summary>Resume checks · {result.pages===1?'1 page verified':"source saved"}{result.pdfChecks?.selectableText?' · selectable text':''}</summary><p>{result.checks.matched.length} of {result.checks.matched.length+result.checks.missing.length} recognized JD terms appear in the selected content. This is not a universal ATS score.</p>{result.checks.missing.length>0&&<p>Without evidence in this resume: {result.checks.missing.join(', ')}</p>}{result.checks.warnings.map((w:string)=><p key={w}>{w}</p>)}</details>}

    {panel==='layout'&&<Modal title="Page layout" onClose={()=>setPanel(null)}>
      <div className="modal-body rs-settings">
        <div className="form-grid"><Field label="Resume format"><select value={layout.template||'classic'} onChange={e=>change({...layout,template:e.target.value})}><option value="classic">Classic · serif</option><option value="modern">Modern · sans serif</option></select></Field><Field label="Bullets per entry"><select value={layout.bullets} onChange={e=>change({...layout,bullets:Number(e.target.value)})}>{[1,2,3].map(x=><option key={x} value={x}>{x}</option>)}</select></Field></div>
        <label className="checkbox-label"><input type="checkbox" checked={layout.includeSchool} onChange={e=>change({...layout,includeSchool:e.target.checked})}/> Include school qualifications</label>
        <h3>Sections</h3><p className="muted small-text">Drag to reorder, or use the arrows.</p>
        <div className="section-list">{layout.sections.map((s,i)=><div key={s} className="drag-row" draggable onDragStart={e=>{e.dataTransfer.setData('application/x-applyflow-section',s);setDrag({kind:'section',index:i})}} onDragEnd={endDrag} onDragOver={e=>{if(drag?.kind==='section')e.preventDefault()}} onDrop={e=>{e.preventDefault();if(drag?.kind==='section')moveSection(drag.index,i);endDrag()}}><GripVertical size={15}/><span>{labels[s]}</span><button aria-label={'Move '+labels[s]+' up'} disabled={i===0} onClick={()=>moveSection(i,i-1)}><ArrowUp size={13}/></button><button aria-label={'Move '+labels[s]+' down'} disabled={i===layout.sections.length-1} onClick={()=>moveSection(i,i+1)}><ArrowDown size={13}/></button><button aria-label={'Hide '+labels[s]} onClick={()=>change({...layout,sections:layout.sections.filter(x=>x!==s)})}><X size={13}/></button></div>)}</div>
        <div className="rs-hidden-sections">{allSections.filter(s=>!layout.sections.includes(s)).map(s=><button key={s} className="text-button" onClick={()=>change({...layout,sections:[...layout.sections,s]})}><Plus size={13}/> {labels[s]}</button>)}</div>
      </div><div className="modal-footer"><span className="muted small-text">Changes appear on the page.</span><button className="primary" onClick={()=>setPanel(null)}>Done</button></div>
    </Modal>}

    {panel==='tailor'&&<Modal title="Tailor to a job" onClose={()=>setPanel(null)}>
      <div className="modal-body">
        <Field label="Opportunity"><select value={jobId} onChange={e=>setJobId(e.target.value)}><option value="">Paste a job description</option>{jobs.map((j:Job)=><option value={j.id} key={j.id}>{j.title} · {j.company}</option>)}</select></Field>
        {!jobId&&<Field label="Job description"><textarea rows={7} placeholder="Paste the role’s requirements…" value={jd} onChange={e=>setJd(e.target.value)}/></Field>}
        <TailoringReview profile={profile} jobId={jobId} target={target} template={layout.template} onApply={(next:any)=>{change(next);setPanel(null);notify('Source-backed projects and role-specific bullets added.')}}/>
      </div>
    </Modal>}
  </div>;
}


function ProfileEditor({profile,catalog,busy,onSave}:any){
 const [p,setP]=useState<Profile>(profile);const [projectSearch,setProjectSearch]=useState('');const [tab,setTab]=useState('projects');const [importError,setImportError]=useState('');const set=(k:keyof Profile,v:any)=>setP({...p,[k]:v});
 function updateEntry(kind:'projects'|'experience',index:number,key:string,value:any){set(kind,p[kind].map((entry,i)=>i===index?{...entry,[key]:value}:entry))}
 const filtered=p.projects.map((entry,index)=>({entry,index})).filter(({entry})=>entry.name.toLowerCase().includes(projectSearch.toLowerCase()));const pending=catalog.filter((c:any)=>!p.projects.some(x=>x.id===c.id||x.name===c.name));
 return <><div className="page-heading"><div><h1>Profile</h1></div></div><div className="profile-banner profile-banner-compact"><strong>{p.name}</strong><span>{p.projects.length} projects · {p.experience.length} roles</span></div><div className="tabs">{['projects','personal','experience','skills'].map(t=><button className={tab===t?'active':''} key={t} onClick={()=>setTab(t)}>{t==='personal'?'Personal details':t==='skills'?'Skills & education':t==='experience'?'Experience':'Projects'}</button>)}</div>
 {tab==='projects'&&<><div className="panel-heading no-border"><div className="search"><Search size={16}/><input aria-label="Search your projects" placeholder="Search your projects…" value={projectSearch} onChange={e=>setProjectSearch(e.target.value)}/></div><button className="secondary small" onClick={()=>set('projects',[{id:uid(),name:'New project',period:'',url:'',bullets:['']},...p.projects])}><Plus size={15}/> Add project</button></div><div className="project-catalog">{filtered.map(({entry,index})=><details className="project-entry" key={entry.id||index}><summary><span className="project-number">{String(index+1).padStart(2,'0')}</span><div><h3>{entry.name.split(' — ')[0]}</h3><p>{entry.bullets[0]?.slice(0,155)}{entry.bullets[0]?.length>155?'…':''}</p></div><ChevronDown size={17}/></summary><div className="project-entry-body"><div className="form-grid"><Field label="Project title"><input value={entry.name} onChange={e=>updateEntry('projects',index,'name',e.target.value)}/></Field><Field label="Dates"><input value={entry.period} onChange={e=>updateEntry('projects',index,'period',e.target.value)}/></Field></div><Field label="Project / repository URL"><input type="url" value={entry.url||''} onChange={e=>updateEntry('projects',index,'url',e.target.value)}/></Field><Field label="Technologies — comma-separated"><input value={(entry.skills||[]).join(', ')} onChange={e=>updateEntry('projects',index,'skills',e.target.value.split(',').map(s=>s.trim()))}/></Field><Field label="Accomplishments — one bullet per line" hint="Keep claims and metrics you can explain and substantiate."><textarea rows={5} value={entry.bullets.join('\n')} onChange={e=>updateEntry('projects',index,'bullets',e.target.value.split('\n'))}/></Field>{catalog.find((c:any)=>c.id===entry.id)?.verificationNotes&&<p className="small-text muted">Source notes: {catalog.find((c:any)=>c.id===entry.id).verificationNotes}</p>}<button className="text-button danger" onClick={()=>set('projects',p.projects.filter((_,i)=>i!==index))}><Trash2 size={14}/> Remove from profile</button></div></details>)}</div>{pending.length>0&&<section className="panel pending-projects"><div className="panel-heading"><h2>Catalogue entries to complete</h2><Tag>{pending.length}</Tag></div><p className="muted">Add your contribution and verified results before using these entries in a resume.</p>{pending.map((c:any)=><div key={c.id} className="pending-project"><div><strong>{c.name}</strong><p>{c.summary}</p><small>{c.verificationNotes}</small></div><button className="secondary small" onClick={()=>set('projects',[...p.projects,{id:c.id,name:c.name,period:'',url:c.url,skills:c.stack,bullets:[c.summary]}])}>Add & edit <Plus size={14}/></button></div>)}</section>}</>}
 {tab==='personal'&&<section className="panel form-panel"><div className="form-grid">{[['name','Full name'],['email','Application email'],['phone','Phone'],['location','Location'],['headline','Professional headline'],['website','Portfolio URL'],['github','GitHub URL'],['linkedin','LinkedIn URL']].map(([k,label])=><Field key={k} label={label}><input value={String(p[k as keyof Profile]||'')} onChange={e=>set(k as keyof Profile,e.target.value)} type={k==='email'?'email':k.endsWith('site')||['github','linkedin'].includes(k)?'url':'text'}/></Field>)}</div><Field label="Professional summary"><textarea rows={4} value={p.summary} onChange={e=>set('summary',e.target.value)}/></Field><Field label="Source / provenance"><input value={p.source} onChange={e=>set('source',e.target.value)}/></Field><div className="inline wrap"><button className="secondary small" onClick={()=>file('Applyflow-profile.json',JSON.stringify(p,null,2),'application/json')}><Download size={14}/> Export profile</button><Field label="Import a profile JSON"><input type="file" accept=".json" onChange={async e=>{try{const f=e.target.files?.[0];if(!f)return;if(f.size>1000000)throw new Error('Choose a file smaller than 1 MB.');const value=JSON.parse(await f.text());if(!value.name||!Array.isArray(value.projects)||!Array.isArray(value.experience)||!Array.isArray(value.skills))throw new Error('Choose an Applyflow profile export.');setP({...blankProfile,...value});setImportError('')}catch(e){setImportError((e as Error).message)}}}/></Field></div>{importError&&<p className="danger">{importError}</p>}</section>}
 {tab==='experience'&&<section className="panel form-panel"><div className="inline spread"><h2>Experience</h2><button className="secondary small" onClick={()=>set('experience',[...p.experience,{name:'',period:'',bullets:['']}])}><Plus size={14}/> Add experience</button></div>{p.experience.map((entry,index)=><div className="experience-editor" key={index}><div className="form-grid"><Field label="Company & role"><input value={entry.name} onChange={e=>updateEntry('experience',index,'name',e.target.value)}/></Field><Field label="Dates"><input value={entry.period} onChange={e=>updateEntry('experience',index,'period',e.target.value)}/></Field></div><Field label="Accomplishments — one per line"><textarea rows={7} value={entry.bullets.join('\n')} onChange={e=>updateEntry('experience',index,'bullets',e.target.value.split('\n'))}/></Field><button className="text-button danger" onClick={()=>set('experience',p.experience.filter((_,i)=>i!==index))}><Trash2 size={14}/> Remove experience</button></div>)}</section>}
 {tab==='skills'&&<section className="panel form-panel"><Field label="Technical skills — comma-separated"><textarea rows={4} value={p.skills.join(', ')} onChange={e=>set('skills',e.target.value.split(',').map(s=>s.trim()))}/></Field><Field label="Education — one qualification per line"><textarea rows={4} value={p.education} onChange={e=>set('education',e.target.value)}/></Field><Field label="Achievements — one per line"><textarea rows={4} value={p.achievements.join('\n')} onChange={e=>set('achievements',e.target.value.split('\n'))}/></Field><Field label="Leadership — one per line"><textarea rows={5} value={p.leadership.join('\n')} onChange={e=>set('leadership',e.target.value.split('\n'))}/></Field></section>}
 <div className="profile-save"><button className="primary" disabled={!!busy} onClick={()=>onSave(p)}>Save <Check size={16}/></button></div></>
}

function Autofill({profile,jobs,savedAnswers,notify,busy,onSave,initialJob}:any){const [jobId,setJobId]=useState(initialJob||'');const [custom,setCustom]=useState<{label:string;value:string;context?:string}[]>(savedAnswers||[]);const job=jobs.find((j:Job)=>j.id===jobId);async function payload(){const hash=job?.artifact?.pdfHash||(job?.artifact?.pdf?[...new Uint8Array(await crypto.subtle.digest('SHA-256',Uint8Array.from(atob(job.artifact.pdf),c=>c.charCodeAt(0))))].map(x=>x.toString(16).padStart(2,'0')).join(''):undefined);return {version:job?.artifact?2:1,profile:{name:profile.name,email:profile.email,phone:profile.phone,location:profile.location,github:profile.github,linkedin:profile.linkedin,website:profile.website,headline:profile.headline,summary:profile.summary,education:profile.education},...(job?.artifact?.profileSnapshot?{profile:job.artifact.profileSnapshot}:{}),formProfile:job?.artifact?.formProfileSnapshot||{},application:job?{id:job.id,title:job.title,company:job.company,url:job.url,resume:job.artifact?.resume||'',coverLetter:job.artifact?.body||'',snapshotId:job.artifact?.snapshotId||job.artifact?.createdAt,resumeHash:hash}:null,resume:job?.artifact?.pdf?{name:'Resume.pdf',type:'application/pdf',data:job.artifact.pdf,sha256:hash}:null,answers:custom.filter(x=>x.label.trim()&&x.value.trim())}}
 return <><div className="page-heading"><div><h1>Form assistant</h1></div><a className="primary" href="/applyflow-extension.zip" download><Download size={16}/> Extension</a></div><FormHistory/><div className="bottom-grid"><section className="panel form-panel"><div className="inline spread"><h2>Reusable answers</h2><Field label="Application"><select value={jobId} onChange={e=>setJobId(e.target.value)}><option value="">Profile only</option>{jobs.map((j:Job)=><option value={j.id} key={j.id}>{j.title} · {j.company}</option>)}</select></Field></div>{custom.map((a,i)=><div className="answer-row" key={i}><Field label="Question"><input value={a.label} onChange={e=>setCustom(custom.map((x,k)=>k===i?{...x,label:e.target.value}:x))} placeholder="e.g. Notice period"/></Field><Field label="Context"><input value={a.context||''} onChange={e=>setCustom(custom.map((x,k)=>k===i?{...x,context:e.target.value}:x))} placeholder="Optional"/></Field><Field label="Answer"><input value={a.value} onChange={e=>setCustom(custom.map((x,k)=>k===i?{...x,value:e.target.value}:x))}/></Field><button className="icon-button" aria-label="Remove answer" onClick={()=>setCustom(custom.filter((_,k)=>k!==i))}><X size={15}/></button></div>)}<div className="inline wrap pack-actions"><button className="text-button" onClick={()=>setCustom([...custom,{label:'',value:''}])}><Plus size={14}/> Add answer</button><button className="secondary" disabled={!!busy} onClick={()=>onSave(custom.filter(a=>a.label.trim()&&a.value.trim()))}><Check size={15}/> Save</button><button className="primary" onClick={async()=>file('Applyflow-answer-pack.json',JSON.stringify(await payload(),null,2),'application/json')}><Download size={15}/> Export</button><button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(JSON.stringify(await payload(),null,2));notify('Answer pack copied.')}catch{notify('Clipboard unavailable. Export the pack instead.')}}}><Copy size={15}/> Copy</button></div></section><details className="panel form-panel install-steps"><summary>Extension setup <ChevronDown size={15}/></summary><ol><li>Install the downloaded extension in Chrome.</li><li>Create a pairing key under Connections and connect the extension.</li><li>Open a job form and choose Fill. Review unknown answers and submit on the employer site.</li><li>Teach unfamiliar question labels in the extension. If a control ignores normal filling, use the <a href="/applyflow-extension-devtools.zip" download>browser-input extension</a> and enable Browser input there.</li></ol><a className="text-button" href="/form-demo" target="_blank">Practice form <ArrowUpRight size={14}/></a></details></div></>
}
