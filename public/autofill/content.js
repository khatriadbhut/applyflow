(function(root){
 const adapters=new Map();
 root.ApplyflowRegisterAdapter=adapter=>{if(!adapter?.id||typeof adapter.matches!=='function'||typeof adapter.read!=='function'||typeof adapter.open!=='function')throw new Error('Adapters need id, matches, read and open.');adapters.set(adapter.id,adapter);};
 const reactControl=el=>el.closest('.react-select__control,.select__control,[class*="-control"]');
 root.ApplyflowRegisterAdapter({id:'react-select',matches:el=>!!reactControl(el)&&el.getAttribute('role')==='combobox',read:el=>reactControl(el)?.querySelector('.react-select__single-value,.select__single-value,[class*="-singleValue"]')?.textContent?.trim()||el.getAttribute('aria-valuetext')||'',open:reactControl,options:list=>[...list.querySelectorAll('[role="option"],.react-select__option,.select__option')]});
 const workdayContainer=el=>el.closest('[data-automation-id="multiSelectContainer"]');
 root.ApplyflowRegisterAdapter({id:'workday-search',matches:el=>el.matches('input[data-uxi-widget-type="selectinput"]'),read:el=>[...workdayContainer(el)?.querySelectorAll('[data-automation-id="selectedItemList"] [data-automation-id="promptOption"]')||[]].map(x=>x.textContent.trim()).join(', '),open:el=>el,search:el=>workdayContainer(el)?.querySelector('[data-automation-id="promptSearchButton"]'),lists:el=>[...el.ownerDocument.querySelectorAll('[data-automation-id="responsiveMonikerPrompt"]')],options:list=>[...list.querySelectorAll('[data-automation-id="promptOption"],[role="option"]')].filter(el=>!el.querySelector('[data-automation-id="promptOption"]'))});
 root.ApplyflowRegisterAdapter({id:'labelled-button-select',matches:el=>el.matches('button[aria-haspopup="listbox"]')&&!!el.labels?.length,read:el=>el.textContent.trim(),open:el=>el});
 const adapterFor=el=>[...adapters.values()].find(a=>a.matches(el));
 root.ApplyflowFill=async function(pack,mode='fill',manualResume=null){
  if(!['scan','fill','upload'].includes(mode))throw Error('Unknown form operation.');
  const startedAt=Date.now();
  if(!root.ApplyflowCore?.validPack(pack))throw new Error('Import a valid Applyflow answer pack.');
  const {normalize,answer,targetAllowed,equivalentOption}=root.ApplyflowCore;
  if(!targetAllowed(pack,location.href))throw new Error('This page differs from the selected application. Confirm the target site in the extension first.');
  const result={filled:0,matched:0,skipped:0,unanswered:[],fields:[],attachments:0,browserActions:0,manifest:[],diagnostics:[],snapshotId:pack.application?.snapshotId||null,stages:[],tokenUsage:null};
  const limits={optionMs:2500,settleMs:350,parseMs:8000,maxPasses:6,maxRunMs:45000};
  for(const key of Object.keys(limits)){const value=pack.fillPolicy?.limits?.[key];if(Number.isFinite(value)&&value>0)limits[key]=Math.min(limits[key],value);}
  // Upload/parse before mapping: parsing must not silently overwrite a completed form.
  if(mode==='fill'&&!pack.fillPolicy?.resumePrepared){
   const upload=await root.ApplyflowFill({...pack,fillPolicy:{...pack.fillPolicy,resumePrepared:true}},'upload',manualResume);
   result.attachments=upload.attachments;result.browserActions=upload.browserActions;
   result.fields.push(...upload.fields);result.diagnostics.push(...upload.diagnostics);
   result.stages.push(...upload.stages);result.filled=upload.filled;
  }
  const resume=pack.version===2?pack.resume:manualResume;
  const resumeTarget=el=>{
   if(!pack.resumeControl?.selector)return false;
   const matches=el.ownerDocument.querySelectorAll(pack.resumeControl.selector);
   return matches.length===1&&matches[0]===el;
  };
  const displayedResumeMatches=()=>{
   if(!resume||!pack.resumeControl?.displaySelector)return false;
   const matches=document.querySelectorAll(pack.resumeControl.displaySelector);
   return matches.length===1&&(matches[0].value||matches[0].textContent?.trim())===resume.name;
  };
  if(resume&&pack.version===2){
   const bytes=Uint8Array.from(atob(resume.data),c=>c.charCodeAt(0));const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
   if(!pack.application?.resumeHash||hash!==pack.application.resumeHash||hash!==resume.sha256)throw new Error('Resume attachment does not match this application snapshot. Reload the application pack.');
  }
  let verificationIds=[];
  if(mode==='fill'&&pack.verification){
   const secret=pack.verification,controls=secret.controlIds.map(id=>document.getElementById(id));
   if(controls.some(e=>!e||!e.getClientRects().length||e.disabled))throw Error('The verification fields changed; review the current form.');
   if(controls.length!==1&&controls.length!==secret.value.length)throw Error('Verification field count differs from the code length.');
   for(let i=0;i<controls.length;i++){const el=controls[i],value=controls.length===1?secret.value:secret.value[i];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}
   result.verificationFilled=controls.every((e,i)=>e.value===(controls.length===1?secret.value:secret.value[i]));verificationIds=secret.controlIds;
   if(result.verificationFilled){result.filled+=controls.length;result.fields.push({label:'One-time verification',source:'Verification reply',state:'verified'});}
  }
  const roots=[],blockedFrames=[];const seen=new Set();
  function visit(node){if(seen.has(node))return;seen.add(node);roots.push(node);for(const el of node.querySelectorAll('*')){if(el.shadowRoot)visit(el.shadowRoot);if(el.tagName==='IFRAME'){const box=el.getBoundingClientRect(),relevant=box.width>20&&box.height>20&&!/^(?:chrome|moz)-extension:/.test(el.src);try{if(el.contentDocument)visit(el.contentDocument);else if(relevant)blockedFrames.push(el.title||'Embedded form')}catch{if(relevant)blockedFrames.push(el.title||'Embedded form')}}}}
  visit(document);for(const label of blockedFrames)result.unanswered.push(label+' (open embedded form directly)');
  const entryGroups={education:[],employment:[]};
  function refreshHistoryGroups(){
   entryGroups.education=[];entryGroups.employment=[];
   for(const scope of roots){
    const semantic=[...scope.querySelectorAll('fieldset,[role=group],[data-automation-id],[class*=education],[class*=employment]')];
    const kindOf=group=>{const label=(group.querySelector('legend')?.textContent||group.getAttribute('aria-label')||group.getAttribute('data-automation-id')||group.className||'').toLowerCase();return /education|university|school/.test(label)?'education':/employment|work.?experience|employer/.test(label)?'employment':null;};
    const candidates=semantic.filter(g=>kindOf(g)&&g.querySelectorAll('input:not([type=hidden]),select,textarea').length>=2);
    for(const group of candidates){const kind=kindOf(group);if(candidates.some(child=>child!==group&&group.contains(child)&&kindOf(child)===kind))continue;if(!entryGroups[kind].some(p=>p.contains(group)))entryGroups[kind].push(group);}
   }
  }
  refreshHistoryGroups();
  const wait=async ms=>{if(root.chrome?.runtime?.id){try{const response=await chrome.runtime.sendMessage({type:'applyflow.wait',ms});if(response?.ok)return;}catch{}}await new Promise(resolve=>setTimeout(resolve,ms));};
  const text=el=>el?.textContent?.trim().replace(/\s+/g,' ')||'';
  function fieldInfo(el){const scope=el.getRootNode();const refs=node=>(node?.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>text(scope.getElementById?.(id))).filter(Boolean);const labelled=refs(el);const legend=text(el.closest('fieldset')?.querySelector('legend'));const group=el.closest('[role="group"],[role="radiogroup"]');const groupLabel=group?.getAttribute('aria-label')||refs(group).join(' ')||text(group?.querySelector('legend'));const siblingLabel=el.parentElement?.querySelector(':scope > label');const safeSibling=siblingLabel&&el.parentElement.querySelectorAll('input,select,textarea,[role=combobox]').length===1?siblingLabel:null;const labelTexts=[...(el.labels?.length?el.labels:el.closest('label')?[el.closest('label')]:safeSibling?[safeSibling]:[])].map(label=>{const copy=label.cloneNode(true);for(const control of copy.querySelectorAll('input,select,textarea,button,[role=combobox]'))control.remove();return text(copy)});const radio=el.type==='radio'||el.getAttribute('role')==='radio';const labels=(radio?[legend||groupLabel||el.getAttribute('aria-label')||labelled.join(' ')]:[...(el.type==='file'?[groupLabel]:[]),el.getAttribute('aria-label'),...labelled,...labelTexts,el.autocomplete,el.name,el.id,el.getAttribute('placeholder')]).filter(Boolean).map(v=>v.replace(/[\s*]+$/,''));return {controlId:el.id||el.name||'',labels,label:labels[0]||'(unlabelled field)',site:location.origin+location.pathname,required:el.required||el.getAttribute('aria-required')==='true'||!!el.closest('[aria-required="true"]')||labelTexts.some(t=>/\*\s*$/.test(t))||/\*\s*$/.test(legend),context:[legend,groupLabel,el.closest('section')?.querySelector('h2,h3')?.textContent].filter(Boolean).join(' '),labelTexts};}
  function record(info,source,state){result.fields.push({label:info.label,source,state,site:info.site,type:info.controlType,elapsedMs:info.startedAt===undefined?undefined:Date.now()-info.startedAt});}
  function liveControl(el){if(el.isConnected)return el;const scope=el.getRootNode();const byId=el.id&&(scope.getElementById?.(el.id)||el.ownerDocument.getElementById(el.id));if(byId&&byId.tagName===el.tagName&&byId.type===el.type)return byId;const candidates=el.name?[...el.ownerDocument.getElementsByName(el.name)].filter(e=>e.tagName===el.tagName&&e.type===el.type&&e.getClientRects().length&&!e.disabled):[];return candidates.length===1?candidates[0]:el;}
  const visible=el=>!!el?.isConnected&&!!el.getClientRects().length&&!el.closest('[hidden],[aria-hidden="true"]');
  const valid=el=>el?.isConnected&&el.validity?.valid!==false&&el.getAttribute('aria-invalid')!=='true';
  const identity=info=>[info.site,info.section,info.index,info.controlId||info.label,info.controlType].join('|');
  // A quiet interval is bounded; a spinner or continuous mutation is an explicit blocker.
  async function settle(minMs=limits.settleMs,maxMs=1800){
   const start=Date.now();let changed=start;const observers=roots.map(scope=>{const ob=new MutationObserver(()=>changed=Date.now());ob.observe(scope,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-busy','aria-invalid','disabled','hidden','value']});return ob;});
   try{while(Date.now()-start<maxMs){await wait(50);const busy=roots.some(s=>[...s.querySelectorAll('[aria-busy="true"]')].some(visible));if(!busy&&Date.now()-start>=minMs&&Date.now()-changed>=limits.settleMs)return true;}return false;}finally{observers.forEach(ob=>ob.disconnect());}
  }
  function setValue(el,value,blur=true){const view=el.ownerDocument.defaultView,proto=el.tagName==='SELECT'?view.HTMLSelectElement.prototype:el.tagName==='TEXTAREA'?view.HTMLTextAreaElement.prototype:view.HTMLInputElement.prototype;const setter=Object.getOwnPropertyDescriptor(proto,'value')?.set;setter?setter.call(el,value):el.value=value;el.dispatchEvent(new view.Event('input',{bubbles:true}));el.dispatchEvent(new view.Event('change',{bubbles:true}));if(blur)el.dispatchEvent(new view.Event('blur',{bubbles:true}));}
  function comboRead(el,adapter){return adapter?adapter.read(el):el.getAttribute('aria-valuetext')||(el.tagName==='INPUT'?el.value:text(el));}
  const committed=new Map(),optionCache=root.__applyflowOptionCache||(root.__applyflowOptionCache=new Map());
  function choiceValues(value,info){const values=[value];if(info.labels.some(l=>/month/.test(l.toLowerCase()))){const month=Number(value);if(month>=1&&month<=12){const date=new Date(2000,month-1,1);values.push(String(month),String(month).padStart(2,'0'),date.toLocaleString('en-US',{month:'long'}),date.toLocaleString('en-US',{month:'short'}));}}if(['btech','bacheloroftechnology'].includes(normalize(value)))values.push('B.Tech','Bachelor of Technology',"Bachelor's Degree");return values.map(normalize);}
  function mouse(el){const view=el.ownerDocument.defaultView,box=el.getBoundingClientRect(),props={bubbles:true,cancelable:true,button:0,buttons:1,clientX:box.x+box.width/2,clientY:box.y+box.height/2};for(const type of ['pointerdown','mousedown','pointerup','mouseup','click'])el.dispatchEvent(type.startsWith('pointer')&&view.PointerEvent?new view.PointerEvent(type,props):new view.MouseEvent(type,props));}
  async function trusted(el,action,value){if(!pack.browserInputEnabled||!root.chrome?.runtime?.id)return false;const marker='af-'+crypto.randomUUID();el.setAttribute('data-applyflow-target',marker);try{const r=await chrome.runtime.sendMessage({type:'applyflow.input',action,marker,value});if(r?.ok===true){result.browserActions++;return true;}result.diagnostics.push({control:el.id||el.getAttribute('role'),action,error:r?.error||'Browser input failed'});return false;}catch(e){result.diagnostics.push({control:el.id||el.getAttribute('role'),action,error:e.message});return false;}finally{el.removeAttribute('data-applyflow-target');}}
  async function combo(el,value,info,adapter){
   const initial=comboRead(el,adapter),wanted=choiceValues(value,info),key=identity(info);
   const exact=label=>wanted.includes(normalize(label))||equivalentOption(label,value,info,pack);
   const cached=optionCache.get(key+'|'+normalize(value));
   const deadline=Date.now()+Math.min(limits.optionMs*2+500,7000);
   const lists=()=>{
    el=liveControl(el);const scope=el.getRootNode(),ids=(el.getAttribute('aria-controls')||el.getAttribute('aria-owns')||'').split(/\s+/).filter(Boolean);
    if(adapter?.lists)return adapter.lists(el).filter(visible);
    const owned=ids.map(id=>scope.getElementById?.(id)||el.ownerDocument.getElementById(id)).filter(visible);
    if(owned.length)return owned;
    const open=roots.flatMap(s=>[...s.querySelectorAll('[role="listbox"],[role="grid"],[role="tree"],[role="menu"]')]).filter(x=>visible(x)&&x.getAttribute('data-automation-id')!=='selectedItemList');
    return open.length===1?open:[]; // Never click an unrelated menu.
   };
   const options=list=>(adapter?.options?adapter.options(list):[...list.querySelectorAll('[role="option"],[role="gridcell"],[role="treeitem"],[role="menuitem"]')]).filter(o=>visible(o)&&!o.disabled&&o.getAttribute('aria-disabled')!=='true');
   let lastOptions=[],reason='No unique supported option',attempts=0;
   for(const native of pack.browserInputEnabled?[false,true]:[false]){
    attempts++;el=liveControl(el);if(!visible(el)||Date.now()>deadline)break;
    if(native){if(!await trusted(el,'click'))break;}else mouse(adapter?.open(el)||el);
    const query=cached?.query||(/^(?:btech|bacheloroftechnology)$/.test(normalize(value))?'Bachelor':/^indianinstituteoftechnology./.test(normalize(value))?String(value).replace(/^Indian Institute of Technology,?\s*/i,''):String(value));
    if(el.tagName==='INPUT'&&!el.readOnly){if(native){if(!await trusted(el,'type',query))break;}else setValue(el,query,false);}
    if(adapter?.search){await wait(80);const search=adapter.search(liveControl(el));if(search)mouse(search);}
    const end=Math.min(deadline,Date.now()+limits.optionMs);let selected,previous='',unchanged=0;
    while(Date.now()<end){
     const menus=lists(),choices=menus.length===1?options(menus[0]):[];
     lastOptions=choices.slice(0,30).map(text);
     let matches=choices.filter(o=>normalize(text(o))===normalize(value));
     if(!matches.length)matches=choices.filter(o=>exact(text(o)));
     if(matches.length===1){selected=matches[0];break;}
     if(matches.length>1){reason='Ambiguous matching options';break;}
     // Traverse a virtualized menu only while its observed content changes.
     const signature=lastOptions.join('|');unchanged=signature===previous?unchanged+1:0;previous=signature;
     if(choices.length&&unchanged>=3&&menus.length===1){
      const scroller=[menus[0],...menus[0].querySelectorAll('*')].find(x=>x.clientHeight>0&&x.scrollHeight>x.clientHeight+2);
      if(scroller&&scroller.scrollTop+scroller.clientHeight<scroller.scrollHeight-2){scroller.scrollTop+=Math.max(100,scroller.clientHeight-20);scroller.dispatchEvent(new Event('scroll',{bubbles:true}));unchanged=0;}
     }
     await wait(60);
    }
    if(selected){
     const chosen=text(selected);if(native){if(!await trusted(selected,'click'))break;}else mouse(selected);
     const checkEnd=Math.min(deadline,Date.now()+700);let saved=false;
     do{await wait(50);el=liveControl(el);const menuClosed=el.getAttribute('aria-expanded')==='false'||lists().length===0;
      // Search input alone is NOT proof. Require an actual selection and closed popup
      // (or a widget's independent selected-value display).
      saved=valid(el)&&exact(comboRead(el,adapter))&&(menuClosed||!!adapter?.read(el)||!!el.getAttribute('aria-valuetext'));
      if(saved)break;
     }while(Date.now()<checkEnd);
     if(saved){committed.set(key,chosen);optionCache.set(key+'|'+normalize(value),{label:chosen,query});if(optionCache.size>300)optionCache.delete(optionCache.keys().next().value);return true;}
     reason='Option click did not produce a committed selection';
    }
    // A complete, populated menu without a match is not fixed by repeating input.
    if(!selected&&lastOptions.length&&el.getAttribute('aria-busy')!=='true')break;
   }
   if(el.tagName==='INPUT'&&!el.readOnly)setValue(el,initial);
   el.dispatchEvent(new el.ownerDocument.defaultView.KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}));
   result.diagnostics.push({label:info.label,reason,attempts,options:lastOptions});return false;
  }
  const ambiguousGroups=new Set();for(const kind of ['education','employment'])for(const group of entryGroups[kind]){const labels=new Set();for(const el of group.querySelectorAll('input,select,textarea')){if(['hidden','radio','checkbox'].includes(el.type))continue;const key=normalize(fieldInfo(el).labels[0]);if(key&&labels.has(key))ambiguousGroups.add(group);labels.add(key);}}
  const handled=new WeakSet();const checks=[];const attempts=new Map();const operationStarted=Date.now();
  const priority=el=>{const label=fieldInfo(el).label;return /country/i.test(label)?0:/state|province|region/i.test(label)?1:/postal|postcode|zip|city/i.test(label)?2:3;};
  for(let pass=0;pass<(mode==='fill'?limits.maxPasses:1);pass++){let discovered=0;
  if(Date.now()-startedAt>limits.maxRunMs){result.unanswered.push('Form processing time budget reached');result.diagnostics.push({reason:'Run budget reached'});break;}
  // Re-discover roots when conditional UI introduces new shadow roots or frames.
  seen.clear();roots.length=0;visit(document);
  refreshHistoryGroups();
  if(pass>0&&['education','employment'].some(kind=>entryGroups[kind].length>(pack.formProfile?.[kind]?.length||0)&&entryGroups[kind].length>1))throw Error('The form history entries changed during filling. Review the current form before continuing.');
  for(const scope of roots){const radios=new Set();for(const el of [...scope.querySelectorAll('input,textarea,select,[role="combobox"],[role="textbox"],[role="checkbox"],[role="radio"],button[aria-haspopup="listbox"],[contenteditable="true"]')].sort((a,b)=>priority(a)-priority(b))){
   if(Date.now()-startedAt>limits.maxRunMs){result.diagnostics.push({reason:'Run budget reached'});break;}
   if(handled.has(el)||verificationIds.includes(el.id))continue;
   const doc=el.ownerDocument,view=doc.defaultView,type=el.type?.toLowerCase()||'',role=adapterFor(el)?'combobox':el.getAttribute('role');
   const visibleUpload=type==='file'&&(resumeTarget(el)||el.closest('[role="group"],fieldset,.file-upload,.file-field')?.getClientRects().length);
   if(mode==='upload'&&type!=='file')continue;
   if(el.disabled||el.getAttribute('aria-disabled')==='true'||(['hidden','submit','reset','password','color','range'].includes(type)||type==='button'&&!['combobox','checkbox','radio'].includes(role))||!visibleUpload&&(!el.getClientRects().length||el.closest('[hidden],[aria-hidden="true"]')))continue;
   handled.add(el);discovered++;
   const info=fieldInfo(el),{labels,label}=info;info.controlIds=[el.id,el.name].filter(Boolean);info.startedAt=Date.now();info.controlType=role||type||el.tagName.toLowerCase();
   for(const kind of ['education','employment']){const index=entryGroups[kind].findIndex(group=>group.contains(el));if(index>=0){info.section=kind;info.index=index;info.ambiguous=ambiguousGroups.has(entryGroups[kind][index]);}}
   const planned=answer(info,pack);
   result.manifest.push({answer:planned?.value??null,answerSource:planned?.source??null,controlId:info.controlId,label:info.label,context:info.context,site:info.site,section:info.section,index:info.index,type:role||type||el.tagName.toLowerCase(),required:info.required,options:el.tagName==='SELECT'?[...el.options].map(o=>o.text):[]});
   const fieldKey=identity(info);
   if((attempts.get(fieldKey)||0)>=2){result.unanswered.push(label+' (retry limit)');record(info,'Retry limit','rejected');continue;}
   attempts.set(fieldKey,(attempts.get(fieldKey)||0)+1);
   if(info.ambiguous){result.unanswered.push(label+' (ambiguous repeated history block)');record(info,'Ambiguous history','rejected');continue;}
   if(type==='file'){
    // Portals often clear/replace their native file input after upload. The
    // configured, application-bound selected filename prevents duplicate uploads.
    if(resumeTarget(el)&&displayedResumeMatches()){result.skipped++;result.resumeVerified=true;record(info,'Site confirms selected application resume','preserved');continue;}
    const group=el.closest('[role="group"],fieldset,.file-upload,.file-field'),manual=group?[...group.querySelectorAll('button')].filter(b=>normalize(text(b))==='entermanually'):[],textAnswer=answer(info,pack);
    if(textAnswer&&manual.length===1){result.matched++;record(info,textAnswer.source,mode==='fill'?'text-mode':'matched');if(mode!=='scan')manual[0].click();continue;}
    if(!resume||!resumeTarget(el)&&!labels.some(l=>/^(?:upload|attach|your)?(?:resume|cv|resumecv|curriculumvitae)(?:file|upload|attachment)?$/.test(normalize(l)))){result.unanswered.push(label+' (upload manually)');continue;}
    const accepts=(el.accept||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);if(accepts.length&&!accepts.some(x=>x==='*/*'||x===resume.type||x.endsWith('/*')&&resume.type.startsWith(x.slice(0,-1))||x.startsWith('.')&&resume.name.toLowerCase().endsWith(x))){result.unanswered.push(label+' (this form requires another file format)');continue;}
    if(el.files?.length){result.skipped++;let same=true;if(pack.version===2){const existingHash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await el.files[0].arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');same=existingHash===pack.application.resumeHash;result.resumeVerified=same;if(!same)result.unanswered.push(label+' (existing attachment differs from the selected application resume)');}record(info,same?'Existing attachment preserved':'Existing attachment differs — review manually',same?'preserved':'rejected');continue}
    result.matched++;if(mode!=='scan'){const bytes=Uint8Array.from(atob(resume.data),c=>c.charCodeAt(0)),f=new view.File([bytes],resume.name,{type:resume.type}),dt=new view.DataTransfer();dt.items.add(f);el.files=dt.files;el.dispatchEvent(new view.Event('change',{bubbles:true}));await wait(50);
     const attached=el.files?.[0];if(attached&&attached.name===resume.name&&attached.size===bytes.length){result.attachments++;result.filled++;if(pack.version===2)result.resumeVerified=true;record(info,pack.version===2?'Application snapshot · verified PDF hash':'Selected resume file','verified')}else{result.unanswered.push(label+' (site rejected upload)');record(info,'Attachment rejected','rejected')}
    }else record(info,'Application resume attachment','matched');continue;
   }
   if(type==='checkbox'||role==='checkbox'){const checked=type==='checkbox'?el.checked:el.getAttribute('aria-checked')==='true';const match=answer(info,pack);if(checked){result.skipped++;const conflict=match?.custom&&/^(false|no)$/i.test(String(match.value));if(conflict)result.unanswered.push(label+' (existing checkbox conflicts with saved answer)');record(info,conflict?'Existing checkbox conflicts with saved answer':'Existing selection preserved',conflict?'rejected':'preserved');continue;}if(!match?.custom||!/^(true|false|yes|no)$/i.test(String(match.value))){result.unanswered.push(label+' (review checkbox)');record(info,'Explicit answer required','unanswered');continue;}const wanted=/^(true|yes)$/i.test(String(match.value));result.matched++;if(mode==='fill'){if(wanted!==checked)el.click();await wait(0);if((type==='checkbox'?el.checked:el.getAttribute('aria-checked')==='true')===wanted){result.filled++;record(info,match.source,'verified');checks.push({el,info,same:c=>(c.type==='checkbox'?c.checked:c.getAttribute('aria-checked')==='true')===wanted,index:result.fields.length-1,counted:true});}else{result.unanswered.push(label+' (site rejected checkbox)');record(info,match.source,'rejected');}}else record(info,match.source,'matched');continue;}
   if(type==='radio'||role==='radio'){
    const key=[...doc.forms].indexOf(el.form)+'|'+(el.name||label);if(radios.has(key))continue;radios.add(key);const radioRoot=el.closest('[role=radiogroup],fieldset')||scope;const group=[...radioRoot.querySelectorAll('input[type="radio"],[role=radio]')].filter(x=>el.name?x.name===el.name&&x.form===el.form:fieldInfo(x).label===label);const isChecked=x=>x.checked===true||x.getAttribute('aria-checked')==='true';
    const match=answer(info,pack);const chosen=group.find(isChecked);
    if(chosen){result.skipped++;const conflict=match?.custom&&![chosen.value,text(chosen),...fieldInfo(chosen).labelTexts,chosen.getAttribute('aria-label')].map(normalize).includes(normalize(match.value));if(conflict)result.unanswered.push(label+' (existing radio conflicts with saved answer)');record(info,conflict?'Existing radio conflicts with saved answer':'Existing selection preserved',conflict?'rejected':'preserved');continue;}
if(!match?.custom){result.unanswered.push(label);record(info,'No saved answer','unanswered');continue;}
    const option=group.find(x=>[x.value,text(x),x.getAttribute('aria-label'),...fieldInfo(x).labelTexts].map(normalize).includes(normalize(match.value)));if(!option){result.unanswered.push(label+' (no exact option)');record(info,match.source,'rejected');continue;}
    result.matched++;if(mode==='fill'){mouse(option);await wait(80);if(!isChecked(option)&&await trusted(option,'click'))await wait(80);if(isChecked(option)){result.filled++;record(info,match.source,'verified');checks.push({el:option,info,same:isChecked,index:result.fields.length-1,counted:true});}else{result.unanswered.push(label+' (site rejected selection)');record(info,match.source,'rejected')}}else record(info,match.source,'matched');continue;
   }
   const isSelect=el.tagName==='SELECT',editable=el.isContentEditable,adapter=role==='combobox'?adapterFor(el):null;
   const read=(control=liveControl(el))=>adapter?adapter.read(control):role==='combobox'&&control.tagName!=='INPUT'?control.getAttribute('aria-valuetext')||control.textContent:editable?control.textContent:control.value??control.getAttribute('aria-valuetext')??'';
   const current=String(read()).trim();
   if(el.readOnly&&role!=='combobox'){const known=answer(info,pack);if(!current&&!known&&!el.required){result.skipped++;continue;}const correct=current&&(!known||!root.ApplyflowCore.existingConflict(current,known.value,info,pack));result.skipped++;record(info,correct?'Locked value retained':'Locked field needs review',correct?'preserved':'rejected');if(!correct)result.unanswered.push(label+' (locked)');continue;}
   const placeholder=/^(select|choose|please select|please choose|--)/i.test(isSelect?text(el.selectedOptions?.[0]):current);
   if(current&&!placeholder&&!(isSelect&&el.multiple)&&(role!=='combobox'||el.getAttribute('aria-expanded')!=='true'&&(!!adapter?.read(el)||!!el.getAttribute('aria-valuetext')||el.tagName!=='INPUT'||el.getAttribute('aria-autocomplete')!=='list'))){const known=answer(info,pack);result.skipped++;if(known&&root.ApplyflowCore.existingConflict(current,known.value,info,pack)){result.unanswered.push(label+' (existing value conflicts with the selected application)');record(info,'Existing value conflicts with '+known.source,'rejected');}else{record(info,'Existing value preserved','preserved');if(known)checks.push({el,info,same:control=>!root.ApplyflowCore.existingConflict(String(read(control)),known.value,info,pack),index:result.fields.length-1,counted:false,repair:role==='combobox'?()=>combo(liveControl(el),String(known.value),info,adapter):isSelect||editable?null:()=>setValue(liveControl(el),String(known.value))});}continue;}
   const match=answer(info,pack);if(!match){result.unanswered.push(label);record(info,'No saved answer','unanswered');continue;}
   let value=String(match.value);
   if(isSelect&&el.multiple){let values;try{values=JSON.parse(value);}catch{}if(!Array.isArray(values)||!values.every(v=>typeof v==='string')){result.unanswered.push(label+' (explicit array of options required)');record(info,'Multi-select needs exact choices','rejected');continue;}const targets=values.map(v=>[...el.options].filter(o=>!o.disabled&&[o.value,o.textContent].map(normalize).includes(normalize(v))));if(targets.some(a=>a.length!==1)){result.unanswered.push(label+' (missing or ambiguous multi-select choice)');record(info,'No unique exact options','rejected');continue;}result.matched++;if(mode==='fill'){const selected=new Set(targets.flat());if([...el.options].every(o=>o.selected===selected.has(o))){result.skipped++;record(info,'Existing selections verified','preserved');continue;}for(const option of el.options)option.selected=selected.has(option);el.dispatchEvent(new view.Event('input',{bubbles:true}));el.dispatchEvent(new view.Event('change',{bubbles:true}));const same=()=>[...el.options].every(o=>o.selected===selected.has(o));result.filled++;record(info,match.source,'verified');checks.push({el,info,same,index:result.fields.length-1,counted:true});}else record(info,match.source,'matched');continue;}
   if(isSelect){const wanted=choiceValues(value,info),options=[...el.options].filter(o=>!o.disabled&&[o.value,o.textContent].map(normalize).some(x=>wanted.includes(x)));if(options.length!==1){result.unanswered.push(label+' (no unique exact option)');record(info,match.source,'rejected');continue;}value=options[0].value;}
   result.matched++;if(mode==='scan'){record(info,match.source,'matched');continue;}
   if(role==='combobox'){
    if(!await combo(el,value,info,adapter)){result.unanswered.push(label+' (no verified custom selection; teach a mapping or enable browser input)');record(info,match.source,'rejected');continue;}
   }else if(editable){el.textContent=value;el.dispatchEvent(new view.InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));}
   else setValue(el,value);
   const actual=String(read()).trim();
   const same=(control=liveControl(el))=>role==='combobox'?choiceValues(value,info).includes(normalize(String(read(control))))||equivalentOption(read(control),value,info,pack):String(read(control)).normalize('NFKC').replace(/\s+/g,' ').trim()===value.normalize('NFKC').replace(/\s+/g,' ').trim();
   const retained=liveControl(el);if(retained.isConnected&&retained.validity?.valid!==false&&retained.getAttribute('aria-invalid')!=='true'&&same(retained)){result.filled++;record(info,match.source,'verified');checks.push({el:retained,info,same,index:result.fields.length-1,counted:true,repair:role==='combobox'?()=>combo(liveControl(el),value,info,adapter):()=>{const current=liveControl(el);if(editable){current.textContent=value;current.dispatchEvent(new view.InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));}else setValue(current,value);}});retained.style.outline='2px solid #a3b977';retained.style.outlineOffset='2px';}else{result.unanswered.push(label+' (site did not retain the value)');record(info,match.source,'rejected');}
  }}
  if(!discovered)break;if(mode==='fill')await settle();
  }
  if(mode==='upload'){
   if(result.attachments){
    const deadline=Date.now()+limits.parseMs;let settled=await settle(1000,limits.parseMs);
    if(pack.resumeControl?.displaySelector){
     const matches=()=>{const nodes=document.querySelectorAll(pack.resumeControl.displaySelector);return nodes.length===1&&(nodes[0].value||text(nodes[0]))===resume.name;};
     while(!matches()&&Date.now()<deadline)await wait(80);
     settled=settled&&matches();
    }
    if(!settled)result.diagnostics.push({reason:'Resume parsing did not settle before timeout'});
   }
   result.stages.push({stage:'upload-and-parse',elapsedMs:Date.now()-startedAt});return result;
  }
  result.stages.push({stage:'map-and-fill',elapsedMs:Date.now()-operationStarted});
  const validationStarted=Date.now();
  // One repair sweep, only for values that were accepted and later reset.
  let repairs=0;
  if(mode==='fill')for(const check of checks){const current=liveControl(check.el);if((!valid(current)||!check.same(current))&&current.isConnected&&!current.disabled&&!current.readOnly&&check.repair&&Date.now()-startedAt<limits.maxRunMs){await check.repair();repairs++;check.info.repaired=true;}}
  if(repairs)await settle();
  for(const check of checks){const current=liveControl(check.el);if(!valid(current)||!check.same(current)){if(check.counted)result.filled--;result.fields[check.index].state='rejected';result.unanswered.push(check.info.label+' (value changed after filling)');}else if(check.info.repaired)result.fields[check.index].repaired=true;}
  result.repairs=repairs;
  const missing=result.manifest.filter(m=>m.required&&result.fields.some(f=>f.label===m.label&&f.state==='unanswered')).map(m=>m.label);
  for(const scope of roots)for(const el of scope.querySelectorAll('input,textarea,select,[role="combobox"],button[aria-haspopup="listbox"],[contenteditable="true"],[role="group"][aria-required="true"]')){
   if(!el.getClientRects().length||el.closest('[hidden],[aria-hidden="true"]')||el.disabled||!el.required&&el.getAttribute('aria-required')!=='true')continue;
   if(el.type==='hidden'||el.getAttribute('aria-hidden')==='true')continue;
   const info=fieldInfo(el);if(info.label==='(unlabelled field)')continue;
   if(el.matches('.file-upload')){const name=text(el.querySelector('.file-upload__filename p'));if(!name&&!el.querySelector('input[type="file"]')?.files?.length)missing.push(info.label);continue;}
   if(el.type==='checkbox'||el.type==='radio'){const group=el.name?[...scope.querySelectorAll('input')].filter(e=>e.name===el.name&&e.type===el.type):[el];if(!group.some(e=>e.checked))missing.push(info.context||info.label);continue;}
   if(el.type==='file'){if(!el.files?.length&&!el.closest('.file-upload')?.querySelector('.file-upload__filename')&&!(resumeTarget(el)&&displayedResumeMatches()))missing.push(info.label);continue;}
   const adapter=adapterFor(el);
   const value=String(adapter?adapter.read(el):el.value??el.textContent??'').trim();if(!value||/^(select|choose|please select|please choose|--)/i.test(value)||el.getAttribute('aria-invalid')==='true'||el.validity?.valid===false)missing.push(info.label);
  }
  if(resume&&pack.version===2){
   const groups=roots.flatMap(s=>[...s.querySelectorAll('[role=group],.file-upload')]).filter(g=>fieldInfo(g).labels.some(l=>/^(?:upload|attach|your)?(?:resume|cv|resumecv|curriculumvitae)(?:file|upload|attachment)?$/.test(normalize(l))));
   const unique=groups.filter(g=>!groups.some(other=>other!==g&&other.contains(g)));
   let verified=false;
   for(const group of unique){
    const shown=text(group.querySelector('.file-upload__filename p,.file-upload__filename,[data-file-name]'));
    const input=group.querySelector('input[type=file]'),file=input?.files?.[0];
    if(shown&&shown!==resume.name){missing.push('Resume/CV (displayed attachment differs from selected resume)');continue;}
    if(file){const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');if(hash===pack.application.resumeHash)verified=true;else missing.push('Resume/CV (attachment hash differs from selected resume)');}
    else if(shown===resume.name&&result.attachments>0)verified=true;
   }
   result.resumeVerified=unique.length?verified:(result.resumeVerified??null);
   if(unique.length&&!verified&&!displayedResumeMatches())missing.push('Resume/CV (selected application attachment not verified)');
   if(pack.resumeControl?.displaySelector){
    const shown=document.querySelectorAll(pack.resumeControl.displaySelector);
    const matches=shown.length===1&&visible(shown[0])&&(shown[0].value||text(shown[0]))===resume.name;
    result.resumeVerified=matches;if(!matches)missing.push('Resume/CV (uploaded filename has not been confirmed by the site)');
   }
  }
  result.requiredMissing=[...new Set(missing)];result.knownMissing=result.fields.filter(f=>f.state==='rejected').map(f=>f.label);result.ready=result.requiredMissing.length===0&&result.knownMissing.length===0&&blockedFrames.length===0&&!result.diagnostics.some(d=>/budget|parsing did not settle/.test(d.reason||''));result.hardFields=result.fields.filter(f=>f.state==='rejected'||f.elapsedMs>=750).map(({label,type,state,elapsedMs})=>({label,type,state,elapsedMs}));
  result.unanswered=[...new Set(result.unanswered)];result.exceptions=[...new Set([...result.requiredMissing,...result.knownMissing,...result.unanswered])];result.capabilities={adapters:[...adapters.keys()],dynamicPasses:limits.maxPasses,browserInput:pack.browserInputEnabled===true&&!!root.chrome?.runtime?.id};result.stages.push({stage:'validate-and-repair',elapsedMs:Date.now()-validationStarted});result.elapsedMs=Date.now()-startedAt;return result;
 };
})(globalThis);
