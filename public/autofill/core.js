/* Shared by the extension and the local practice page. */
(function(root){
 const normalize=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^a-z0-9]/g,'');
 function equivalentOption(option,value,field={},pack={}){
  const label=String(option||'').trim(),wanted=normalize(value);if(normalize(label)===wanted)return true;
  if(label==='+91'&&wanted==='india'&&/phone|dial|calling/i.test(field.context||'')&&String(pack.profile?.phone||'').replace(/\D/g,'').startsWith('91'))return true;
  if(normalize(label.replace(/\s*\([A-Z][A-Z0-9&.-]{1,9}\)\s*$/,''))===wanted)return true;
  if(['yes','no'].includes(wanted)&&new RegExp('^'+wanted+'(?:\\s*[,.:;—–-]|\\s*$)','i').test(label))return true;
  const phone=label.match(/^(.*?)\s+\+(\d{1,4})$/);if(phone&&normalize(phone[1])===wanted&&String(pack.profile?.phone||'').replace(/\D/g,'').startsWith(phone[2]))return true;
  return false;
 }
 function existingConflict(current,expected,field={},pack={}){const phone=String(pack.profile?.phone||'').replace(/\D/g,'');if(/^(phone|phonenumber|mobile|mobilenumber|telephone|tel)$/.test(normalize(field.label))&&/^91\d{10}$/.test(phone)){const variants=new Set([phone,phone.slice(2),'0'+phone.slice(2)]);if(variants.has(String(current).replace(/\D/g,''))&&variants.has(String(expected).replace(/\D/g,'')))return false;}return normalize(current)!==normalize(expected)&&!equivalentOption(current,expected,field,pack);}
 function facts(pack){
  const p=pack.profile||{},education=pack.formProfile?.education||[],employment=pack.formProfile?.employment||[];
  const current=employment.filter(e=>e.current===true);
  const e=education.length===1?education[0]:{},job=current.length===1?current[0]:employment.length===1?employment[0]:{};
  const cgpa=String(p.education||'').match(/\bCGPA\s*:?\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/i);
  const values={name:p.name,firstName:p.name?.trim().split(/\s+/)[0],lastName:p.name?.trim().split(/\s+/).slice(1).join(' '),email:p.email,phone:p.phone,location:p.location,city:p.city||p.location?.split(',')[0]?.trim(),github:p.github,linkedin:p.linkedin,website:p.website,school:e.institution||p.school,degree:e.degree||p.degree,discipline:e.field,startYear:e.startMonth?.slice(0,4),endYear:e.endMonth?.slice(0,4),endMonth:e.endMonth?String(Number(e.endMonth.slice(5,7))):'',cgpa:p.cgpa||cgpa?.[1],gpaScale:p.gpaScale||cgpa?.[2],employer:job.company,jobTitle:job.title,coverLetter:pack.application?.coverLetter};
  return Object.fromEntries(Object.entries(values).filter(([,v])=>typeof v==='string'&&v.trim()));
 }
 function candidateFacts(pack){
  const values={};function visit(value,path,source){if(typeof value==='string'&&value.trim())values[path]={id:path,value,source};else if(value&&typeof value==='object')for(const [key,item]of Object.entries(value))visit(item,path+'.'+key,source);}
  visit(pack.profile||{},'profile','Saved profile snapshot');visit(pack.formProfile||{},'history','Confirmed structured history');
  for(const [key,value]of Object.entries(facts(pack)))values['fact.'+key]={id:'fact.'+key,value,source:'Confirmed profile fact'};
  (pack.answers||[]).forEach((a,i)=>{values['answer.'+i]={id:'answer.'+i,value:a.value,source:a.label,context:a.context||''};});return values;
 }
 function communicationAnswer(field,policy){
  if(policy?.communications){
   const question=String(field.label||field.labels?.[0]||''),text=[question,field.context||''].join(' ').toLowerCase();
   if(/opt[ -]?in|receiv|subscribe|contact|send.*(?:message|update|email|sms)/i.test(question)&&!/\b(?:not|never|unsubscribe)\b|opt[ -]?out|don['’]t/i.test(question)){
    const kind=/promotional|marketing|newsletter|advertis|special offers|product (?:news|updates)|partner offers/i.test(text)?'marketing':/recruit|hiring|application|candidacy|interview|assessment/.test(text)&&/message|update|notification|contact|email|sms|whatsapp|communication/.test(text)?'recruiting':null;
    const enabled=kind&&policy.communications[kind];if(typeof enabled==='boolean')return {value:enabled?'Yes':'No',source:'Your communication preference · '+kind,custom:true};
   }
  }
  return null;
 }
 function answer(field,pack){
  const p=pack.profile||{},labels=(field.labels||[]).map(normalize).filter(Boolean),context=normalize([field.context,pack.application?.company,pack.application?.title].join(' '));
  const controlIds=field.controlIds||[field.controlId];
  const replies=(pack.formAnswers||[]).filter(a=>a.site===field.site&&(a.controlId?controlIds.includes(a.controlId):labels.includes(normalize(a.label))));
  if(replies.length){if(new Set(replies.map(a=>a.value)).size!==1)return null;return {value:replies[0].value,source:'Your reply · '+replies[0].questionId,custom:true};}
  const matches=(pack.answers||[]).filter(a=>labels.includes(normalize(a.label))&&(!a.context||context.includes(normalize(a.context))));
  // Conflicting answers abstain. More specific, explicitly scoped answers take priority.
  const scoped=matches.filter(a=>a.context);const choices=scoped.length?scoped:matches;
  if(new Set(choices.map(a=>String(a.value))).size>1)return null;
  const custom=choices[0];if(custom&&String(custom.value).trim())return {value:String(custom.value),source:'Your saved answer'+(custom.context?' · '+custom.context:''),custom:true};
  const bindings=(pack.fieldBindings||[]).filter(b=>b.site===field.site&&(b.controlId?b.controlId===field.controlId:labels.includes(normalize(b.label))));
  if(bindings.length){const bank=candidateFacts(pack),resolved=bindings.map(b=>{const fact=bank[b.sourceId];if(!fact||fact.context&&!context.includes(normalize(fact.context)))return null;const value=b.option||fact.value;const category=b.relation==='category'&&b.reviewed===true&&typeof b.reason==='string'&&b.reason.length>=12&&/^history\.education\.\d+\.field$/.test(b.sourceId)&&String(fact.value).toLowerCase().endsWith(' '+String(b.option).toLowerCase());if(b.option&&!category&&!equivalentOption(b.option,fact.value,field,pack))return null;return {value,source:'Answer plan · '+fact.id,custom:true};});if(resolved.some(v=>!v)||new Set(resolved.map(v=>v.value)).size!==1)return null;return resolved[0];}
  const notification=communicationAnswer(field,pack.applicationPolicy);if(notification)return notification;
  const learned=(pack.fieldMappings||[]).filter(m=>labels.includes(normalize(m.label))&&m.site===field.site&&typeof m.source==='string');
  if(learned.length){const data=facts(pack),values=learned.map(m=>data[m.source]).filter(Boolean);if(values.length!==learned.length||new Set(values).size!==1)return null;return {value:values[0],source:'Your site mapping · '+learned[0].source,custom:true};}
  if(field.section){
   const entry=pack.formProfile?.[field.section]?.[field.index||0];if(!entry)return null;
   const values=field.section==='education'?{school:entry.institution,university:entry.institution,institution:entry.institution,schoolname:entry.institution,universityname:entry.institution,institutionname:entry.institution,degree:entry.degree,discipline:entry.field,fieldofstudy:entry.field,major:entry.field,startdate:entry.startMonth,startmonth:entry.startMonth,startyear:entry.startMonth?.slice(0,4),enddate:entry.endMonth,endmonth:entry.endMonth?.slice(5,7),endyear:entry.endMonth?.slice(0,4),graduationdate:entry.endMonth}:{company:entry.company,companyname:entry.company,employer:entry.company,employername:entry.company,jobtitle:entry.title,title:entry.title,position:entry.title,location:entry.city,city:entry.city,startdate:entry.startMonth,startmonth:entry.startMonth,enddate:entry.endMonth,endmonth:entry.endMonth,description:entry.description,responsibilities:entry.description};
   for(const label of labels)if(values[label]?.trim())return {value:values[label],source:'Structured '+field.section+' · entry '+((field.index||0)+1),custom:false};
   return null;
  }
  // Generic names in repeated employment/education blocks are ambiguous.
  const ambiguous=/company|employer|reference|supervisor|school|university|institution/i.test(field.context||'');
  if(ambiguous&&labels.some(l=>['city','location','currentcity','currentlocation','locationcity'].includes(l)))return null;
  const known=facts(pack),aliases={city:'city',currentcity:'city',locationcity:'city',school:'school',schoolname:'school',university:'school',universityname:'school',institution:'school',degree:'degree',discipline:'discipline',fieldofstudy:'discipline',major:'discipline',startyear:'startYear',startdateyear:'startYear',endyear:'endYear',enddateyear:'endYear',graduationyear:'endYear',endmonth:'endMonth',enddatemonth:'endMonth',cgpa:'cgpa',gpa:'cgpa',cumulativegpa:'cgpa',gpaoutof:'gpaScale',gpascale:'gpaScale'};
  for(const l of labels)if(aliases[l]&&known[aliases[l]])return {value:known[aliases[l]],source:'Your confirmed profile · '+aliases[l],custom:false};
  const direct={givenname:p.name?.trim().split(/\s+/)[0],firstname:p.name?.trim().split(/\s+/)[0],familyname:p.name?.trim().split(/\s+/).slice(1).join(' '),lastname:p.name?.trim().split(/\s+/).slice(1).join(' '),name:ambiguous?null:p.name,fullname:ambiguous?null:p.name,yourname:p.name,candidatename:p.name,applicantname:p.name,email:p.email,emailaddress:p.email,youremail:p.email,contactemail:p.email,tel:p.phone,phone:p.phone,phonenumber:p.phone,mobile:p.phone,mobilenumber:p.phone,telephone:p.phone,location:p.location,currentlocation:p.location,city:p.city,linkedin:p.linkedin,linkedinurl:p.linkedin,linkedinprofile:p.linkedin,linkedinprofileurl:p.linkedin,github:p.github,githuburl:p.github,githubprofile:p.github,githubprofileurl:p.github,website:p.website,websiteurl:p.website,portfolio:p.website,portfoliourl:p.website,personalwebsite:p.website,headline:p.headline,professionalsummary:p.summary,summary:p.summary,coverletter:pack.application?.coverLetter,resumetext:pack.application?.resume,school:p.school,university:p.school,degree:p.degree};
  for(const l of labels){if(typeof direct[l]==='string'&&direct[l].trim())return {value:direct[l],source:'Your profile',custom:false}}
  return null;
 }
 function validPack(pack){return pack&&[1,2].includes(pack.version)&&pack.profile&&typeof pack.profile.name==='string'&&typeof pack.profile.email==='string'&&(!pack.answers||(Array.isArray(pack.answers)&&pack.answers.length<=100&&pack.answers.every(a=>typeof a.label==='string'&&typeof a.value==='string'&&(!a.context||typeof a.context==='string'))))}
 function targetAllowed(pack,url){
  if(pack.version!==2||!pack.application?.url)return true;
  function matches(expected,actual){
   if(expected.host!==actual.host||expected.protocol!==actual.protocol)return false;
   const path=expected.pathname.replace(/\/$/,'')||'/';
   if(actual.pathname!==expected.pathname&&!(path!=='/'&&actual.pathname.startsWith(path+'/')))return false;
   for(const [key,value] of expected.searchParams)if(/^(id|pid|job_?id|gh_jid|requisition_?id|req_?id|jid|token|for)$/i.test(key)&&actual.searchParams.get(key)!==value)return false;
   return true;
  }
  try{const actual=new URL(url);return matches(new URL(pack.application.url),actual)||!!pack.approvedTarget&&matches(new URL(pack.approvedTarget),actual);}catch{return false}
 }

 root.ApplyflowCore={normalize,answer,validPack,targetAllowed,facts,communicationAnswer,equivalentOption,candidateFacts,existingConflict};
})(globalThis);
