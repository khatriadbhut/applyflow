'use client';
import {useState} from 'react';
import {GripVertical,Pencil,X} from 'lucide-react';
import {orderedBullets,safeUrl} from '../lib/domain.mjs';
import type {Entry} from '../lib/types';
const labels:Record<string,string>={education:'Education',experience:'Experience',projects:'Selected projects',skills:'Technical skills',achievements:'Achievements',leadership:'Leadership'};
function LiveBullet({text,onChange}:{text:string;onChange?:(value:string)=>void}){
 const [editing,setEditing]=useState(false);
 if(!onChange)return <li>{text}</li>;
 return <li className={editing?'paper-bullet-editing':''}>{editing?<textarea autoFocus aria-label="Edit resume bullet" rows={Math.max(2,Math.ceil(text.length/88))} value={text} onChange={e=>onChange(e.target.value)} onBlur={()=>setEditing(false)} onKeyDown={e=>{if(e.key==='Escape')setEditing(false)}}/>:<button type="button" className="paper-bullet-text" onClick={()=>setEditing(true)} title="Click to edit this bullet">{text}<Pencil size={11}/></button>}</li>;
}
export default function ResumePaper({profile,layout,analysis,onProjectDragStart,onProjectDragEnd,onProjectDragOver,onProjectDrop,onRemoveProject,onEditProjectBullet,activeProject,dropBefore,readOnly=false}:any) {
  function entries(values:Entry[],projects=false) {
    return (values||[]).map((entry:Entry)=><div key={entry.name} className={'paper-entry '+(projects?'rs-placed-project':'')+(projects&&dropBefore===entry.name?' rs-insert-before':'')+(projects&&activeProject===entry.name?' rs-moving':'')} data-resume-project={projects?entry.name:undefined} draggable={projects&&!readOnly} onDragStart={projects&&!readOnly?(event)=>onProjectDragStart?.(event,entry.name):undefined} onDragEnd={projects&&!readOnly?onProjectDragEnd:undefined} onDragOver={projects&&!readOnly?(event)=>onProjectDragOver?.(event,entry.name):undefined} onDrop={projects&&!readOnly?(event)=>onProjectDrop?.(event,entry.name):undefined}>
      {projects&&!readOnly&&<div className="rs-project-controls"><GripVertical size={13}/><button type="button" aria-label={'Remove '+entry.name+' from resume'} onClick={()=>onRemoveProject?.(entry.name)}><X size={14}/></button></div>}
      <div className="paper-entry-heading"><strong>{entry.name}</strong><span>{entry.period}</span></div>
      {entry.url&&<a href={safeUrl(entry.url)}>{entry.url.replace(/^https?:\/\//,'')}</a>}
      {!!entry.skills?.length&&<p className="paper-tech">{entry.skills.join(', ')}</p>}
      <ul>{(projects&&layout.projectBullets?.[entry.name]||orderedBullets(entry,analysis.wanted)).slice(0,layout.bullets).map((bullet:string,index:number)=><LiveBullet key={index} text={bullet} onChange={projects?value=>onEditProjectBullet?.(entry.name,index,value):undefined}/>)}</ul>
    </div>);
  }
  const projects=layout.projectNames.map((name:string)=>profile.projects.find((p:Entry)=>p.name===name)).filter(Boolean);
  const blocks:any={
    education:<p className="preserve">{layout.includeSchool?profile.education:profile.education.split('\n')[0]}</p>,
    experience:entries(profile.experience),
    projects:<>{entries(projects,true)}{!projects.length&&<div className="rs-empty-projects">Drop a project here</div>}{dropBefore===null&&activeProject&&<div className="rs-insert-end"/>}</>,
    skills:<p>{analysis.skills.slice(0,24).join(', ')}</p>,
    achievements:<ul>{profile.achievements.slice(0,2).map((x:string)=><li key={x}>{x}</li>)}</ul>,
    leadership:<ul>{profile.leadership.slice(0,1).map((x:string)=><li key={x}>{x}</li>)}</ul>,
  };
  return <article className={'resume-paper '+(layout.template==='modern'?'modern':'')} id={readOnly?'resume-preview-paper':'resume-paper'}>
    <header><h2>{profile.name}</h2><p>{profile.headline}</p><p>{[profile.email,profile.phone,profile.location].filter(Boolean).join(' | ')}</p><p className="paper-links">{[profile.github,profile.linkedin,profile.website].filter(Boolean).map((url:string)=><a key={url} href={safeUrl(url)}>{url.replace(/^https?:\/\//,'')}</a>)}</p></header>
    {layout.sections.map((section:string)=><section key={section}><h3>{labels[section]}</h3>{blocks[section]}</section>)}
  </article>;
}

