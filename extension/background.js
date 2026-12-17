/* Tab-bound jobs survive the popup closing. Browser input is only available in the advanced build. */
importScripts('core.js','targets.js');
const runs=new Map();
const popup=sender=>sender.id===chrome.runtime.id&&sender.url===chrome.runtime.getURL('popup.html');
async function request(pair,action,rest={}){
 const url=new URL(pair.origin);if(!['localhost','127.0.0.1'].includes(url.hostname)||!['http:','https:'].includes(url.protocol))throw Error('Reconnect your local workspace.');
 const r=await fetch(url.origin+'/api/assistant',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+pair.token},body:JSON.stringify({action,...rest}),signal:AbortSignal.timeout(20000)});if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Applyflow is not responding at this address. Start your workspace and reconnect it.');const data=await r.json();if(!r.ok)throw Error(data.error||'Workspace request failed');return data;
}
async function browserInput(message,sender){
 const run=runs.get(sender.tab?.id);
 if(!run||sender.frameId!==0||sender.documentId!==run.documentId||!ApplyflowCore.targetAllowed(run.pack,sender.url))throw Error('No matching application is being filled in this document.');
 if(!run.browserInput||!['click','type'].includes(message.action)||!/^af-[a-f0-9-]{36}$/.test(message.marker))throw Error('Browser input is not enabled for this run.');
 const target={tabId:sender.tab.id};
 if(!run.attached){await chrome.debugger.attach(target,'1.3');run.attached=true;}
 const send=(method,params={})=>chrome.debugger.sendCommand(target,method,params);
 // DOM.getDocument can fail when password managers add a cross-extension iframe.
 // Resolve only our marked control in the already-authorized isolated document.
 const [resolved]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id,documentIds:[run.documentId]},func:marker=>{
  const el=document.querySelector('[data-applyflow-target="'+marker+'"]');if(!el)throw Error('The form control changed.');
  const role=el.getAttribute('role');
  if(!['INPUT','TEXTAREA','SELECT'].includes(el.tagName)&&!['combobox','option','textbox','gridcell','treeitem','menuitem','checkbox','radio'].includes(role)&&!el.matches('button[aria-haspopup="listbox"],[data-automation-id="promptOption"]'))throw Error('Unsupported browser-input control.');
  if(['submit','reset','password','hidden','file'].includes(el.type))throw Error('This field needs another input method.');
  if(el.disabled||el.getAttribute('aria-disabled')==='true')throw Error('The control is disabled.');
  el.scrollIntoView({block:'center',inline:'nearest'});el.focus();const box=el.getBoundingClientRect();
  if(!box.width||!box.height)throw Error('The control is not visible.');
  return {x:box.x+box.width/2,y:box.y+box.height/2};
 },args:[message.marker]});
 if(!resolved?.result)throw Error('The target could not be resolved.');
 if(message.action==='click'){
  const {x,y}=resolved.result;
  await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
 }else{
  if(typeof message.value!=='string'||message.value.length>10000)throw Error('Invalid input text.');
  const os=await chrome.runtime.getPlatformInfo(),modifiers=os.os==='mac'?4:2;
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers,commands:['selectAll']});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers});if(message.value)await send('Input.insertText',{text:message.value});else{await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});}
 }
 return {ok:true};
}
async function runJob(message){
 if(!Number.isInteger(message.tabId)||!['scan','fill','upload'].includes(message.mode))throw Error('Choose a tab and fill mode.');
 if(runs.size)throw Error('A page is already being processed. Wait for its result.');
 const saved=await chrome.storage.local.get(['pack','resume','pair','fieldMappings','browserInputEnabled']);const pack=saved.pack;
 if(!ApplyflowCore.validPack(pack))throw Error('Load an application first.');
 const tab=await ApplyflowTargets.target(message.tabId,pack);if(!ApplyflowCore.targetAllowed(pack,tab.url))throw Error('Confirm this page for the selected application first.');
 pack.fieldMappings=saved.fieldMappings||[];
 const job={pack,browserInput:saved.browserInputEnabled===true&&chrome.runtime.getManifest().permissions.includes('debugger'),attached:false};runs.set(tab.id,job);
 pack.browserInputEnabled=job.browserInput;
 const state={applicationId:pack.application?.id,snapshotId:pack.application?.snapshotId,tabId:tab.id,url:tab.url,mode:message.mode,startedAt:new Date().toISOString()};
 try{
  await chrome.storage.local.set({lastRun:{...state,status:'running'}});
  // Filling must not steal focus from the user's personal window.
  if(saved.pair&&pack.version===2&&!pack.offline){const latest=await request(saved.pair,'pack',{id:pack.application.id,includeVerification:true});if(latest.pack.application.snapshotId!==pack.application.snapshotId)throw Error('The resume changed. Load the application and resume again.');Object.assign(pack,latest.pack);}
  if(message.resumePrepared===true)pack.fillPolicy={...pack.fillPolicy,resumePrepared:true};
  const injected=await chrome.scripting.executeScript({target:{tabId:tab.id},files:['core.js','content.js']});job.documentId=injected[0].documentId;
  const [value]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:async(p,m,f)=>{try{return {result:await globalThis.ApplyflowFill(p,m,f)}}catch(e){return {error:e.message||'The form could not be processed.'}}},args:[pack,message.mode,saved.resume||null]});
  if(value.result?.error)throw Error(value.result.error);const result=value.result?.result;if(!result||!Array.isArray(result.fields))throw Error('The form did not return a fill report.');
  const finishedAt=new Date().toISOString();result.elapsedMs=Date.parse(finishedAt)-Date.parse(state.startedAt);
  const previous=await chrome.storage.local.get('fillHistory');const history=Array.isArray(previous.fillHistory)?previous.fillHistory:[];
  const timing={...state,company:pack.application?.company,title:pack.application?.title,finishedAt,elapsedMs:result.elapsedMs,filled:result.filled,ready:result.ready,hardFields:result.hardFields,stages:result.stages,repairs:result.repairs,tokenUsage:null};
  await chrome.storage.local.set({lastRun:{...state,status:'complete',finishedAt,result},fillHistory:[...history,timing].slice(-200)});
  if(message.mode==='fill'&&saved.pair&&pack.version===2&&!pack.offline&&result.filled>0){try{await request(saved.pair,'report',{id:pack.application.id,snapshotId:pack.application.snapshotId,report:result,url:tab.url});}catch(e){result.reportWarning=e.message;await chrome.storage.local.set({lastRun:{...state,status:'complete',result}});}}
  return {ok:true,result};
 }catch(e){await chrome.storage.local.set({lastRun:{...state,status:'error',error:e.message}});throw e;}
 finally{if(job.attached)await chrome.debugger.detach({tabId:tab.id}).catch(()=>{});runs.delete(tab.id);}
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
 if(message?.type==='applyflow.wait'&&sender.id===chrome.runtime.id&&sender.tab){const run=runs.get(sender.tab.id);if(!run||sender.frameId!==0||sender.documentId!==run.documentId){respond({ok:false});return;}setTimeout(()=>respond({ok:true}),Math.max(16,Math.min(250,Number(message.ms)||80)));return true;}
 if(message?.type==='applyflow.run'&&popup(sender)){runJob(message).then(respond,e=>respond({ok:false,error:e.message}));return true;}
 if(message?.type==='applyflow.input'&&sender.id===chrome.runtime.id&&sender.tab){browserInput(message,sender).then(respond,e=>respond({ok:false,error:e.message}));return true;}
});

async function resumeAnsweredQuestions(){
 if(runs.size)return;const saved=await chrome.storage.local.get(['pair','pack']);if(!saved.pair||!saved.pack?.application)return;
 try{const result=await request(saved.pair,'resumeJobs');const pending=result.questions.find(q=>q.applicationId===saved.pack.application.id&&q.snapshotId===saved.pack.application.snapshotId);if(!pending)return;const targets=await ApplyflowTargets.candidates(saved.pack);const matching=targets.filter(t=>ApplyflowCore.targetAllowed(saved.pack,t.url));if(matching.length!==1){await chrome.storage.local.set({continuationStatus:{state:'needs-target',applicationId:pending.applicationId,message:'The matching application tab must be available.'}});return;}
 const resumed=await runJob({tabId:matching[0].id,mode:'fill'});if(resumed.ok&&(pending.kind!=='verification'||resumed.result.verificationFilled===true))await request(saved.pair,'resumeAcknowledged',{id:pending.applicationId,questionId:pending.id,snapshotId:pending.snapshotId});
 }catch(e){await chrome.storage.local.set({continuationStatus:{state:'error',message:e.message}});}
}
chrome.alarms.onAlarm.addListener(alarm=>{if(alarm.name==='applyflow.resume')void resumeAnsweredQuestions();});
chrome.runtime.onStartup.addListener(()=>chrome.alarms.create('applyflow.resume',{periodInMinutes:0.5}));
chrome.runtime.onInstalled.addListener(()=>chrome.alarms.create('applyflow.resume',{periodInMinutes:0.5}));
void chrome.alarms.create('applyflow.resume',{periodInMinutes:0.5});
