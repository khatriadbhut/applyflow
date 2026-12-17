import {stripHTML} from './leads.mjs';
import {analyze} from './domain.mjs';
export const emptyProfile={name:'',email:'',phone:'',headline:'',summary:'',location:'',github:'',linkedin:'',website:'',education:'',skills:[],experience:[],projects:[],achievements:[],leadership:[],source:''};
export function hasJobDescription(value){
 const text=String(value||'').trim();
 return !!text&&!/(?:no full job description was supplied|full description not supplied|no full job description was supplied|no (?:full )?job description (?:was )?(?:provided|supplied))/i.test(text);
}
export function publicURL(input){
 let u;try{u=new URL(input)}catch{throw new Error('Paste a full https:// application or portfolio link.');}
 const host=u.hostname.toLowerCase().replace(/\.$/,'');
 if(u.protocol!=='https:'||u.username||u.password||u.port&&u.port!=='443'||!host.includes('.')||/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)||host.includes(':')||/(^|\.)(localhost|local|internal|test|invalid|example|onion)$/.test(host)||/\.(?:localhost|local|internal)$/.test(host))throw new Error('Use a public HTTPS link. Local and private addresses cannot be imported.');
 u.hostname=host;u.hash='';return u;
}
export function publicAddress(address){
 const s=String(address).toLowerCase();
 if(s.includes(':'))return /^[23][0-9a-f]{3}:/.test(s)&&!s.startsWith('2001:db8:');
 const p=s.split('.').map(Number);if(p.length!==4||p.some(n=>!Number.isInteger(n)||n<0||n>255))return false;
 const [a,b]=p;return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===2)||a===198&&(b===18||b===19||b===51)||a===203&&b===0||a===100&&b>=64&&b<=127);
}
function allObjects(value){if(Array.isArray(value))return value.flatMap(allObjects);if(value&&typeof value==='object')return [value,...Object.values(value).filter(v=>v&&typeof v==='object').flatMap(allObjects)];return [];}
export function jobFromHTML(html,url){
 const objects=[];for(const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{objects.push(...allObjects(JSON.parse(match[1])))}catch{}}
 const posting=objects.find(o=>[o['@type']].flat().includes('JobPosting'));
 if(posting){const location=posting.jobLocation;return {title:stripHTML(posting.title||''),company:stripHTML(posting.hiringOrganization?.name||''),description:stripHTML(posting.description||''),url,location:[...Array.isArray(location)?location:[location]].filter(Boolean).map(l=>typeof l==='string'?l:[l.address?.addressLocality,l.address?.addressRegion,typeof l.address?.addressCountry==='string'?l.address.addressCountry:l.address?.addressCountry?.name].filter(Boolean).join(', ')).join(' / ')||(posting.jobLocationType==='TELECOMMUTE'?'Remote':''),source:'Company website',contactEmail:'',extraction:'Structured job posting'};}
 const h1=stripHTML(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||'');
 const title=stripHTML(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'');
 const body=stripHTML(html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1]||'').slice(0,50000);
 const inferred=title.match(/^(.{3,150}?)\s+(?:at|@)\s+(.{2,100}?)(?:\s*[|–—]\s*.*)?$/i);
 return {title:h1||inferred?.[1]||'',company:inferred?.[2]||'',description:/responsibilit|qualifications|requirements|about (?:the|this) (?:role|job)|what you.ll do/i.test(body)?body:'',url,location:'',source:'Company website',contactEmail:'',extraction:'Page text — review the imported details'};
}
const headingNames={education:'education',qualifications:'education',experience:'experience','work experience':'experience','professional experience':'experience',employment:'experience',projects:'projects','selected projects':'projects','technical projects':'projects','personal projects':'projects',skills:'skills','technical skills':'skills',technologies:'skills',achievements:'achievements',awards:'achievements','honors and awards':'achievements',leadership:'leadership','positions of responsibility':'leadership',summary:'summary','professional summary':'summary',publications:'extra',research:'extra',volunteering:'extra',certifications:'extra'};
function sectioned(text){const blocks={intro:[]};let active='intro';for(const raw of String(text).split('\n')){const key=raw.trim().toLowerCase().replace(/[:\s]+$/,'');if(headingNames[key]){active=headingNames[key];blocks[active]||=[];}else{blocks[active]||=[];blocks[active].push(raw);}}return blocks;}
function entries(lines=[]){const out=[];let current=null;for(const raw of lines){const line=raw.trim();if(!line)continue;const url=line.match(/^https?:\/\/\S+$/)?.[0];if(url&&current){current.url=url;continue}if(/^[•●▪*\-–]\s+/.test(line)){if(current)current.bullets.push(line.replace(/^[•●▪*\-–]\s+/,''));continue}const dates=raw.match(/^\s*(.+?)\s{2,}((?:[A-Z][a-z]{2}[^a-z]|20\d\d).+)$/);const isHeading=!!dates||!current||line.length<115&&current.bullets.length>0&&!/[.!?]$/.test(line)&&!/^https?:/.test(line);if(isHeading){current={id:crypto.randomUUID(),name:dates?.[1]?.trim()||line,period:dates?.[2]?.trim()||'',bullets:[],url:''};out.push(current)}else if(current){if(current.bullets.length)current.bullets[current.bullets.length-1]+=' '+line;else current.bullets.push(line)}}return out.filter(e=>e.name&&e.bullets.length).slice(0,30);}
export function profileFromText(text,source='Imported resume'){
 const blocks=sectioned(text);const lines=blocks.intro.map(l=>l.trim()).filter(Boolean);const name=lines.find(l=>l.length<80&&!/@|https?:|\d{5}|resume|curriculum vitae/i.test(l))||'';
 const links=[...text.matchAll(/https?:\/\/[^\s<>|]+/g)].map(m=>m[0].replace(/[),.;]+$/,''));
 const candidate={...emptyProfile,name,email:text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]||'',phone:text.match(/(?:\+\d{1,3}[\s-]?)?(?:\(?\d{3,5}\)?[\s-])?\d{5}[\s-]?\d{5}(?!\d)/)?.[0]||'',github:links.find(u=>/github\.com\//i.test(u))||'',linkedin:links.find(u=>/linkedin\.com\/in\//i.test(u))||'',website:links.find(u=>!/(?:github\.com|linkedin\.com)/i.test(u))||'',education:(blocks.education||[]).join('\n').trim(),summary:(blocks.summary||[]).join('\n').trim(),experience:entries(blocks.experience),projects:entries(blocks.projects),skills:analyze({skills:[],projects:[],experience:[]},{description:(blocks.skills||[]).join(' ')}).wanted,achievements:(blocks.achievements||[]).map(l=>l.trim().replace(/^[•*\-]\s*/, '')).filter(Boolean),leadership:(blocks.leadership||[]).map(l=>l.trim().replace(/^[•*\-]\s*/, '')).filter(Boolean),source};
 return {candidate,warnings:['Check contact details, dates and your contribution to each project. The original text will be kept in your evidence library.',...(blocks.extra?.length?['Additional sections are retained in the original source; review them in your evidence library.']:[])]};
}
export function mergeBackground(previous,candidate){
 const merged={...emptyProfile,...previous};for(const [key,value] of Object.entries(candidate))if(typeof value==='string'&&value.trim()&&!String(merged[key]||'').trim())merged[key]=value;
 for(const key of ['skills','achievements','leadership'])merged[key]=[...new Set([...(previous[key]||[]),...(candidate[key]||[])])];
 for(const key of ['projects','experience']){const values=new Map((previous[key]||[]).map(v=>[(v.url||v.name).toLowerCase(),v]));for(const value of candidate[key]||[]){const identity=(value.url||value.name).toLowerCase();if(!values.has(identity))values.set(identity,value);}merged[key]=[...values.values()];}
 return merged;
}
