import {leadKey} from './leads.mjs';
import {isOpportunityUrl} from './domain.mjs';

export const applicationCategories={email:'Email',web_form:'Web forms',linkedin:'LinkedIn',unverified:'Unverified'};
export function applicationCategory(item){return applicationCategories[item.applicationRoute?.method]||'Unverified';}
/** @param {{jobs?: any[], leads?: any[], events?: any[], deliveries?: any[]}} data */
export function trackerRows({jobs=[],leads=[],events=[],deliveries=[]}){
 const tracked=new Set(jobs.map(leadKey));
 const rows=jobs.map(job=>row(job,leads.find(l=>l.id===job.originLeadId||l.applicationId===job.id),true));
 for(const lead of leads)if(!tracked.has(leadKey(lead)))rows.push(row(lead,lead,false));
 return rows.sort((a,b)=>Number(b.tracked)-Number(a.tracked)||a.category.localeCompare(b.category)||a.company.localeCompare(b.company));
 function row(item,lead,tracked){
  const history=events.filter(e=>e.jobId===item.id).sort((a,b)=>String(b.at||'').localeCompare(a.at||''));
  const delivery=deliveries.find(d=>d.jobId===item.id),receipt=history.find(e=>['submission','confirmation','email'].includes(e.type));
  const route=item.applicationRoute||lead?.applicationRoute;
  const valid=isOpportunityUrl(item.url);
  const status=tracked?item.status:!valid?'Source link only':item.availability==='closed'?'Closed':item.reviewState==='excluded'?'Not eligible':item.reviewState==='blocked'?'Blocked':item.reviewState==='ready'?'Ready for preparation':item.state==='dismissed'?'Dismissed':'Not reviewed';
  const note=history.find(e=>['status','note'].includes(e.type));
  return {id:item.id,tracked,category:valid?applicationCategory({applicationRoute:route}):'Not an application',company:item.company||'Company not verified',role:item.title||'Role not verified',location:item.location||'',status,deliveryStatus:delivery?.status||'',target:route?.target||'',source:item.source||lead?.source||'',sourceUrl:lead?.url||item.url||'',verifiedSource:route?.sourceUrl||lead?.verification?.sourceUrl||'',sourceChannels:[...new Set((lead?.sources||item.sources||[]).map(s=>s.name))].join('; '),verifiedAt:route?.verifiedAt||item.lastChecked||lead?.lastChecked||'',updatedAt:item.updatedAt||item.lastSeen||'',resumeSnapshot:item.artifact?.snapshotId||'',resumeHash:item.artifact?.pdfHash||'',internships:(item.artifact?.profileSnapshot?.experience||[]).map(e=>e.name).join('; '),blocker:route?.blocker||note?.text||'',evidence:receipt?.text||'',providerId:delivery?.providerId||receipt?.providerId||'',followUp:item.followUp||''};
 }
}
export const trackerColumns=[['id','Record ID'],['category','Category'],['company','Company'],['role','Role'],['location','Location'],['status','Status'],['deliveryStatus','Email delivery'],['target','Application destination'],['source','Source'],['sourceUrl','Source URL'],['verifiedSource','Verified hiring source'],['sourceChannels','Source channels'],['verifiedAt','Last verified (UTC)'],['updatedAt','Last updated (UTC)'],['resumeSnapshot','Resume snapshot'],['resumeHash','Resume SHA-256'],['internships','Internships included'],['blocker','Blocker / latest note'],['evidence','Submission evidence'],['providerId','Provider reference'],['followUp','Follow-up']];
export function trackerCSV(rows){
 const escape=value=>'"'+String(value??'').replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"';
 return '\uFEFF'+[trackerColumns.map(c=>c[1]),...rows.map(r=>trackerColumns.map(([key])=>r[key]))].map(r=>r.map(escape).join(',')).join('\r\n');
}
