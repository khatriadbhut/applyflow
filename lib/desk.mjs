import {parseCSV,safeUrl} from './domain.mjs';
export const connectors=[
 {id:'github',name:'GitHub',kind:'background',color:'#363b39',hint:'Public repos',terms:'portfolio projects code background'},
 {id:'whatsapp',name:'WhatsApp',kind:'posts',color:'#318454',hint:'Business webhook / import',terms:'channel group messages chat'},
 {id:'gmail',name:'Gmail',kind:'mail',color:'#bf573e',hint:'Replies & drafts',terms:'email contacts recipients send'},
 {id:'csv',name:'CSV',kind:'batch',color:'#a78031',hint:'Roles & contacts',terms:'spreadsheet excel mail batch list'},
 {id:'tracxn',name:'Tracxn',kind:'companies',color:'#71678f',hint:'Company exports',terms:'startup funding companies leads'},
 {id:'telegram',name:'Telegram',kind:'posts',color:'#397f9c',hint:'Posts & bot',terms:'messages channels chat'},
 {id:'greenhouse',name:'Greenhouse',kind:'board',color:'#4b7869',hint:'Company jobs',terms:'feed job board ats'},
 {id:'lever',name:'Lever',kind:'board',color:'#596976',hint:'Company jobs',terms:'feed job board ats'},
 {id:'ashby',name:'Ashby',kind:'board',color:'#8b725a',hint:'Company jobs',terms:'feed job board ats'},
 {id:'rss',name:'RSS / Atom',kind:'board',color:'#d67d36',hint:'Public job feeds',terms:'rss atom xml feed jobs boards'},
 {id:'jsonfeed',name:'JSON Feed',kind:'board',color:'#547d9a',hint:'Public JSON feeds',terms:'json feed api jobs board'},
 {id:'web',name:'Web page',kind:'link',color:'#697277',hint:'Application links',terms:'website link url custom'},
 {id:'webhook',name:'Webhook',kind:'relay',color:'#8b705f',hint:'Incoming posts',terms:'custom automation api relay'},
];
const key=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
const aliases={title:['role','title','jobtitle','position','jobrole','designation'],company:['company','companyname','organisation','organization','employer'],email:['email','emailaddress','recruiteremail','contactemail','recipient','to','mail'],url:['url','joburl','applicationurl','applicationlink','joblink','link','applyurl'],description:['jd','jobdescription','description','requirements','context'],location:['location','city','joblocation'],contactName:['contactname','recruitername','name','firstname']};
export function contactRows(text){
 const parsed=parseCSV(String(text).replace(/^\uFEFF/,''));
 if(!parsed.length)return [];
 const headers=Object.keys(parsed[0]),mapping=Object.fromEntries(Object.entries(aliases).map(([k,values])=>[k,headers.find(h=>values.includes(key(h)))]));
 if(!mapping.email&&!mapping.title&&!mapping.url)return [];
 return parsed.slice(0,100).map((r,index)=>({id:crypto.randomUUID(),line:index+2,title:String(r[mapping.title]||'').trim(),company:String(r[mapping.company]||'').trim(),contactEmail:String(r[mapping.email]||'').trim(),url:safeUrl(r[mapping.url]||''),description:String(r[mapping.description]||'').trim(),location:String(r[mapping.location]||'').trim(),contactName:String(r[mapping.contactName]||'').trim(),selected:true,state:'new'})).filter(r=>r.title||r.contactEmail||r.url);
}
export function rowIssues(row){return [!row.title?.trim()&&'Role missing',!row.company?.trim()&&'Company missing',row.contactEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.contactEmail)&&'Check email'].filter(Boolean);}
export function classifyInput(value,name=''){
 const text=String(value||'').trim();
 if(/\.(pdf|docx|md)$/i.test(name))return 'background';
 if(/\.eml$/i.test(name)||/^From: [^\n]+\n(?:[^\n]+\n)*?Subject:/i.test(text))return 'email';
 if(/\.csv$/i.test(name)||text.split('\n')[0]?.includes(',')&&contactRows(text).length)return 'batch';
 if(/^https?:\/\/\S+$/.test(text))return /^https?:\/\/(?:www\.)?(?:github\.com|[^/]*linkedin\.com)\//i.test(text)?'background-link':'job-link';
 if(/\.(json|jsonl)$/i.test(name)){try{const v=JSON.parse(text);if(v.profile||v.name&&Array.isArray(v.projects))return 'profile-json'}catch{}return 'posts'}
 if(/(?:^|\n)\s*(?:education|technical skills|work experience|professional experience)\s*\n/i.test(text)&&/\S+@\S+\.\S+/.test(text))return 'background';
 return 'job-text';
}
export function draftsCSV(rows){
 const fields=['company','role','to','subject','body','status'];
 const cell=value=>'"'+String(value??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';
 return [fields.map(cell).join(','),...rows.map(r=>[r.company,r.title,r.contactEmail,r.artifact?.subject,r.artifact?.body,r.state].map(cell).join(','))].join('\r\n');
}
