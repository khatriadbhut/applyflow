/** One caller invocation, one visible step. Never navigates or submits. */
import {mkdir,readFile,writeFile,appendFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import '../extension/core.js';
const active=new WeakSet();
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

export async function runFormStep({page,worker,tabId,windowId,pack,outputDir}){
 if(active.has(worker))throw Error('A form step is already running.');
 if(!Number.isInteger(tabId)||!Number.isInteger(windowId))throw Error('An explicit work tab and window are required.');
 if(!globalThis.ApplyflowCore.validPack(pack)||pack.version!==2||!pack.application?.snapshotId)throw Error('A bound version-2 application pack is required.');
 if(!globalThis.ApplyflowCore.targetAllowed(pack,page.url()))throw Error('The tab is not the approved application.');
 const originalUrl=page.url(),startedAt=new Date().toISOString(),stages=[];
 const identity={applicationId:pack.application.id,snapshotId:pack.application.snapshotId,tabId,windowId,url:originalUrl};
 const dir=join(outputDir,hash(identity).slice(0,20));
 await mkdir(dir,{recursive:true,mode:0o700});
 active.add(worker);
 const stage=async(name,fn)=>{const start=Date.now();try{const value=await fn();stages.push({stage:name,elapsedMs:Date.now()-start,status:'complete'});return value;}catch(error){stages.push({stage:name,elapsedMs:Date.now()-start,status:'failed'});throw error;}};
 const assertTarget=async()=>{
  if(page.url()!==originalUrl)throw Error('The form navigated. Continue from its new step explicitly.');
  const tab=await worker.evaluate(id=>chrome.tabs.get(id),tabId);
  if(tab.windowId!==windowId||tab.url!==originalUrl)throw Error('The target tab/window changed.');
 };
 const checkpoint=async state=>writeFile(join(dir,'checkpoint.json'),JSON.stringify({...identity,startedAt,updatedAt:new Date().toISOString(),...state},null,2),{mode:0o600});
 const invoke=async mode=>{
  await assertTarget();
  const response=await worker.evaluate(async({tabId,mode})=>runJob({tabId,mode,resumePrepared:mode==='fill'}),{tabId,mode});
  if(!response?.ok)throw Error(response?.error||'Extension did not return a report.');
  return response.result;
 };
 try{
  await stage('bind',async()=>{
   await assertTarget();
   await worker.evaluate(async pack=>{
    const manifest=chrome.runtime.getManifest();
    if(Number(manifest.version.split('.')[1])<4)throw Error('Reload the rebuilt Applyflow 0.4 extension before running the batch pipeline.');
    if(typeof runJob!=='function')throw Error('Applyflow worker is unavailable.');
    if(runs.size)throw Error('An extension operation is already running.');
    await chrome.storage.local.set({pack});
   },pack);
  });
  const upload=await stage('upload-and-parse',()=>invoke('upload'));
  await checkpoint({phase:'uploaded',upload});
  const scan=await stage('map',()=>invoke('scan'));
  // Changing answers or controls invalidates a previous capture. Values entered by
  // this runner do not, so resuming the identical step reuses its saved PDF.
  const fingerprint=hash({url:originalUrl,snapshot:pack.application.snapshotId,manifest:scan.manifest});
  const pdf=join(dir,`step-${fingerprint.slice(0,16)}.pdf`),map=join(dir,'field-map.json');
  await writeFile(map,JSON.stringify({fingerprint,manifest:scan.manifest,fields:scan.fields},null,2),{mode:0o600});
  await stage('capture-pdf',async()=>{
   try{const existing=await readFile(pdf);if(existing.subarray(0,5).toString()==='%PDF-')return;}catch{}
   await assertTarget();await page.pdf({path:pdf,printBackground:true,preferCSSPageSize:true});
  });
  await checkpoint({phase:'mapped',fingerprint,pdf,map});
  // No filling beyond a failed parser; keep the capture for focused recovery.
  const parseBlocked=upload.diagnostics?.some(d=>/parsing did not settle/.test(d.reason||''));
  const report=parseBlocked?{...upload,ready:false,exceptions:['Resume parsing did not settle']} : await stage('batch-fill-and-verify',()=>invoke('fill'));
  const result={...identity,phase:report.ready?'ready-for-user':'needs-attention',startedAt,finishedAt:new Date().toISOString(),elapsedMs:Date.now()-Date.parse(startedAt),stages,engineStages:report.stages,tokenUsage:null,pdf,map,filled:report.filled,attachments:upload.attachments+(report.attachments||0),repairs:report.repairs||0,ready:report.ready===true,exceptions:report.exceptions||report.unanswered||[],requiredMissing:report.requiredMissing||[],hardFields:report.hardFields||[],diagnostics:report.diagnostics||[],submitted:false};
  await writeFile(join(dir,'report.json'),JSON.stringify({...result,fields:report.fields},null,2),{mode:0o600});
  await checkpoint(result);
  await appendFile(join(outputDir,'timings.jsonl'),JSON.stringify(result)+'\n',{mode:0o600});
  return result; // Exceptions + measurements, not repeated full-page output.
 }catch(error){
  const result={...identity,phase:'interrupted',startedAt,finishedAt:new Date().toISOString(),elapsedMs:Date.now()-Date.parse(startedAt),stages,tokenUsage:null,error:error.message,submitted:false};
  await checkpoint(result);await appendFile(join(outputDir,'timings.jsonl'),JSON.stringify(result)+'\n',{mode:0o600});throw error;
 }finally{active.delete(worker);}
}
