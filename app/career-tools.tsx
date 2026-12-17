'use client';
import {useState} from 'react';
import {defaultLayout} from '../lib/resume.mjs';
import {stages} from '../lib/domain.mjs';
async function career(action:string,data:any){const r=await fetch('/api/career',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})});const value:any=await r.json();if(!r.ok)throw new Error([value.error,...(value.details||[])].join(' '));return value;}
export function TailoringReview({profile,jobId,target,template,onApply}:any){
 const [proposal,setProposal]=useState<any>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[useAI,setUseAI]=useState(false),[reviewed,setReviewed]=useState(false);
 const projects=useAI?proposal?.ai?.projects:proposal?.projects;
 async function match(){setBusy(true);setError('');try{setProposal(await career('tailor',jobId?{id:jobId}:{job:{title:target.title||'',description:target.description||''}}));setUseAI(false);setReviewed(false)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 function apply(){const sourceIds=[...new Set(projects.flatMap((p:any)=>p.sourceIds||p.citations?.map((c:any)=>c.id)||[]))];onApply({...defaultLayout(profile,target),template,projectNames:projects.map((p:any)=>p.name),projectBullets:Object.fromEntries(projects.map((p:any)=>[p.name,p.bullets])),sourceIds,reviewed:true});}
 return <div className="cp-tailoring">
 <p className="muted small-text">Rank your projects using the JD and verified evidence. Missing skills remain visible; they are never added as experience.</p>
 <button className="secondary" disabled={busy||!target.description?.trim()} onClick={match}>{busy?'Matching evidence…':proposal?'Refresh match':'Match projects'}</button>
 {error&&<p role="alert" className="danger">{error}</p>}
 {proposal&&<><p>{proposal.focus} focus · {proposal.coverage.matched.length} matched keywords · {proposal.coverage.missing.length} without evidence</p>
 {proposal.coverage.missing.length>0&&<p className="muted small-text">Missing: {proposal.coverage.missing.join(', ')}</p>}
 {proposal.ai?.error&&<p className="muted small-text">{proposal.ai.error}</p>}
 {proposal.ai?.validation?.ok&&<label className="cp-check"><input type="checkbox" checked={useAI} onChange={e=>{setUseAI(e.target.checked);setReviewed(false)}}/> Preview local-model rewrites</label>}
 {proposal.ai?.validation&&!proposal.ai.validation.ok&&<p className="danger small-text">Model draft blocked: {proposal.ai.validation.errors.join(' ')}</p>}
 {projects.map((p:any)=><section className="cp-proposal" key={p.name}><strong>{p.name}</strong><ul>{p.bullets.map((b:string,i:number)=><li key={i}>{b}</li>)}</ul><details><summary>Why this project & source evidence</summary><p>{p.reason||'Local model proposal; confirm that every claim follows from the sources.'}</p>{(p.citations||proposal.retrieved.filter((f:any)=>p.sourceIds?.includes(f.id))).map((c:any)=><blockquote key={c.id}><p>{c.text}</p><small>{c.source||'Verified profile'} · {c.id}</small></blockquote>)}</details></section>)}
 {useAI&&<label className="cp-check"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I reviewed these rewrites against the sources and confirm they describe my work accurately.</label>}
 <p className="small-text muted">Keyword coverage is a check of the supplied JD, not a universal ATS score or hiring prediction.</p>
 <button className="primary" disabled={!projects.length||useAI&&!reviewed} onClick={apply}>Use these projects & bullets</button></>}
 </div>;
}
export function ApplicationTools({job,busy,onAction}:any){
 const [status,setStatus]=useState(job.status),[note,setNote]=useState(''),[followUp,setFollowUp]=useState(job.followUp||'');
 return <details className="cp-application-tools"><summary>Record a stage or interview round</summary><div className="form-grid"><label className="cp-field"><span>Stage / round</span><input list="application-stages" value={status} onChange={e=>setStatus(e.target.value)} placeholder="e.g. Technical interview 2"/><datalist id="application-stages">{stages.map(s=><option key={s}>{s}</option>)}</datalist></label><label className="cp-field"><span>Next follow-up</span><input type="date" value={followUp} onChange={e=>setFollowUp(e.target.value)}/></label></div><label className="cp-field"><span>What happened?</span><textarea rows={2} value={note} onChange={e=>setNote(e.target.value)} placeholder="Recruiter confirmed the technical round for Friday…"/></label><button className="secondary small" disabled={!!busy||!status.trim()||!note.trim()} onClick={()=>onAction('Recording progress',async()=>{await career('recordProgress',{id:job.id,status,note,followUp});setNote('')})}>Save stage & timeline update</button></details>;
}
