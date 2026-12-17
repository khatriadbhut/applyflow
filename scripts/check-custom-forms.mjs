import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const temporary=await mkdtemp(join(tmpdir(),'applyflow-custom-forms-'));
let context,resumePack=null,resumePending=false,resumeAcknowledged=false;const server=createServer(async(request,response)=>{if(request.url==='/api/assistant'){let body='';for await(const part of request)body+=part;const input=JSON.parse(body);response.setHeader('Content-Type','application/json');if(request.headers.authorization!=='Bearer '+('q'.repeat(72))){response.writeHead(401);response.end('{}');return;}if(input.action==='resumeJobs')response.end(JSON.stringify({questions:resumePending?[{id:'fixture-question',applicationId:'private-fixture',snapshotId:'custom-fixture',url:resumePack.application.url}]:[]}));else if(input.action==='pack')response.end(JSON.stringify({pack:resumePack}));else if(input.action==='resumeAcknowledged'){resumeAcknowledged=true;resumePending=false;response.end('{"ok":true}');}else response.end('{"ok":true}');return;}response.setHeader('Content-Type','text/html');response.end('<!doctype html><title>Private form fixture</title><form id="form"><label>Full name<input id="name"></label><label>Academic aggregate<input id="aggregate"></label><label>Existing answer<input id="existing" value="Keep my answer"></label><label>Email address<input id="late-reset"></label><label id="country-label">Country</label><div class="select__control"><input id="country" role="combobox" aria-labelledby="country-label" aria-controls="countries" aria-expanded="false"><span class="select__single-value"></span></div><div id="countries" role="listbox" hidden></div><div role="group" aria-labelledby="upload-label" class="file-upload"><span id="upload-label">Resume/CV*</span><button type="button">Attach</button><input id="resume" type="file" style="display:none" accept=".pdf"></div><label>Unrecognized question<input id="unknown"></label></form>');});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
try{
 const extension=join(temporary,'extension');execFileSync('python3',['-c','import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',resolve('public/applyflow-extension-devtools.zip'),extension]);
 const manifestPath=join(extension,'manifest.json');const manifest=JSON.parse(await readFile(manifestPath,'utf8'));manifest.host_permissions=['http://127.0.0.1/*'];await writeFile(manifestPath,JSON.stringify(manifest));
 context=await chromium.launchPersistentContext(join(temporary,'profile'),{executablePath:process.env.CHROMIUM_TEST_EXECUTABLE||chromium.executablePath(),headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension]});
 let worker=context.serviceWorkers()[0];if(!worker)worker=await context.waitForEvent('serviceworker');const id=new URL(worker.url()).host;
 const page=await context.newPage(),popup=await context.newPage();await popup.goto(`chrome-extension://${id}/popup.html`);
 const errors=[];popup.on('pageerror',e=>errors.push(e.message));
 const bytes=Buffer.from('%PDF-1.4\n% local fixture, never an external application\n');const hash=createHash('sha256').update(bytes).digest('hex');
 const pack={version:2,profile:{name:'Example Candidate',email:'example@example.test',location:'Kanpur, India',education:'B.Tech | CGPA: 8.10/10'},answers:[{label:'Country',value:'India'}],application:{id:'private-fixture',company:'Example',title:'Engineer',url:base+'/custom',snapshotId:'custom-fixture',resumeHash:hash},resume:{name:'Example-Engineer.pdf',type:'application/pdf',data:bytes.toString('base64'),sha256:hash}};
 async function fixture(trustedOnly){await page.goto(base+'/custom');await page.evaluate(trustedOnly=>{
  const input=document.querySelector('#country'),control=input.closest('.select__control'),list=document.querySelector('#countries');
  control.addEventListener('mousedown',e=>{if(trustedOnly&&!e.isTrusted)return;input.setAttribute('aria-expanded','true');setTimeout(()=>{list.hidden=false;list.innerHTML='<button type="button" role="option">India</button><button type="button" role="option">United States</button>';for(const option of list.children)option.onclick=e=>{if(trustedOnly&&!e.isTrusted)return;document.querySelector('.select__single-value').textContent=option.textContent;input.value='';input.setAttribute('aria-expanded','false');list.hidden=true;if(!document.querySelector('#city'))document.querySelector('#form').insertAdjacentHTML('beforeend','<label>Current city<input id="city"></label>');};},350);});
  document.querySelector('#late-reset').addEventListener('input',e=>setTimeout(()=>e.target.value='',250));
 },trustedOnly);}
 await popup.evaluate(({pack,site})=>chrome.storage.local.set({pack,fieldMappings:[{site,label:'Academic aggregate',source:'cgpa'}],browserInputEnabled:false}),{pack,site:base+'/custom'});
 await fixture(false);
 const tabId=await popup.evaluate(async url=>(await chrome.tabs.query({url}))[0].id,page.url());
 const scan=await popup.evaluate(({tabId})=>chrome.runtime.sendMessage({type:'applyflow.run',tabId,mode:'scan'}),{tabId});assert(scan.ok,scan.error);assert.equal(await page.locator('#name').inputValue(),'');assert.equal(await page.locator('#resume').evaluate(e=>e.files.length),0);
 const normal=await popup.evaluate(({tabId})=>chrome.runtime.sendMessage({type:'applyflow.run',tabId,mode:'fill'}),{tabId});assert(normal.ok,normal.error);assert.equal(await page.locator('.select__single-value').textContent(),'India');assert.equal(await page.locator('#aggregate').inputValue(),'8.10');assert.equal(await page.locator('#city').inputValue(),'Kanpur');assert.equal(await page.locator('#existing').inputValue(),'Keep my answer');assert.equal(await page.locator('#unknown').inputValue(),'');assert.equal(await page.locator('#resume').evaluate(e=>e.files[0].name),pack.resume.name);assert.equal(normal.result.attachments,1);assert.equal(normal.result.browserActions,0);assert(normal.result.fields.some(f=>f.label==='Email address'&&f.state==='rejected'),'Delayed reset must not be counted as verified');
 // A site's displayed attachment can differ even while the original File remains.
 await page.evaluate(()=>document.querySelector('.file-upload').insertAdjacentHTML('beforeend','<div class="file-upload__filename"><p>Other-Company.pdf</p></div>'));
 const mismatch=await popup.evaluate(({tabId})=>chrome.runtime.sendMessage({type:'applyflow.run',tabId,mode:'scan'}),{tabId});
 assert(mismatch.ok,mismatch.error);assert.equal(mismatch.result.ready,false);assert.equal(mismatch.result.resumeVerified,false);assert(mismatch.result.requiredMissing.some(x=>x.includes('displayed attachment differs')));
 // Account/profile steps with no resume upload do not demand an attachment.
 await page.locator('.file-upload').evaluate(e=>e.remove());
 const accountStep=await popup.evaluate(({tabId})=>chrome.runtime.sendMessage({type:'applyflow.run',tabId,mode:'scan'}),{tabId});
 assert(accountStep.ok,accountStep.error);assert.equal(accountStep.result.resumeVerified,null);assert(!accountStep.result.requiredMissing.some(x=>x.includes('Resume/CV')));
 // Unplanned education added while another control fills must stop the run.
 await fixture(false);
 const historyPack={...pack,formProfile:{education:[{institution:'College A',degree:'B.Tech'}]}};
 await popup.evaluate(pack=>chrome.storage.local.set({pack}),historyPack);
 await page.evaluate(()=>{
  document.querySelector('#form').insertAdjacentHTML('beforeend','<div class="education--form"><label>School name<input id="school-a"></label><label>Degree<input id="degree-a"></label></div>');
  document.querySelector('#school-a').addEventListener('input',()=>{setTimeout(()=>document.querySelector('#form').insertAdjacentHTML('beforeend','<div class="education--form"><label>School name<input id="school-b"></label><label>Degree<input id="degree-b"></label></div>'),50);},{once:true});
 });
 const changedHistory=await popup.evaluate(({tabId})=>chrome.runtime.sendMessage({type:'applyflow.run',tabId,mode:'fill'}),{tabId});
 assert.equal(changedHistory.ok,false);assert.match(changedHistory.error,/history entries changed/);assert.equal(await page.locator('#school-b').inputValue(),'');
 await popup.evaluate(pack=>chrome.storage.local.set({pack}),pack);
 await fixture(true);await popup.evaluate(()=>chrome.storage.local.set({browserInputEnabled:true}));
 await popup.evaluate(({tabId})=>{chrome.runtime.sendMessage({type:'applyflow.run',tabId,mode:'fill'}).catch(()=>{});},{tabId});
 await page.waitForTimeout(100);await popup.close();
 let last;const deadline=Date.now()+25000;while(Date.now()<deadline){last=await worker.evaluate(async()=> (await chrome.storage.local.get('lastRun')).lastRun);if(last?.status!=='running')break;await page.waitForTimeout(100);}
 assert.equal(last?.status,'complete',JSON.stringify(last));assert.equal(await page.locator('.select__single-value').textContent(),'India');assert(last.result.browserActions>=3,JSON.stringify(last.result));assert.equal(await page.locator('#city').inputValue(),'Kanpur');
 const reopened=await context.newPage();await reopened.goto(`chrome-extension://${id}/popup.html`);await reopened.getByRole('status').filter({hasText:'verified fills'}).waitFor();assert.equal(await reopened.locator('#browserInput').textContent(),'Disable browser input');assert.equal(await reopened.locator('#mappingSource option[value=cgpa]').count(),1);
 const unbound=await page.evaluate(()=>new Promise(resolve=>{const script=document.createElement('script');script.textContent='';resolve(typeof chrome.runtime?.sendMessage==='undefined');}));assert(unbound);
 const wrong=await reopened.evaluate(({tabId})=>chrome.runtime.sendMessage({type:'applyflow.input',action:'click',marker:'af-00000000-0000-0000-0000-000000000000'}),{tabId}).catch(()=>null);assert(!wrong?.ok,'Popup cannot request native input outside a running form');
 const wrongTab=await context.newPage();await wrongTab.goto(base+'/another-job');const wrongId=await reopened.evaluate(async url=>(await chrome.tabs.query({url}))[0].id,wrongTab.url());const wrongRun=await reopened.evaluate(tabId=>chrome.runtime.sendMessage({type:'applyflow.run',tabId,mode:'fill'}),wrongId);assert.equal(wrongRun.ok,false);assert.match(wrongRun.error,/Confirm this page|no longer available/);
 await page.locator('#unknown').evaluate(e=>{e.required=true;e.value='';});
 resumePack={...pack,formAnswers:[{questionId:'fixture-question',site:base+'/custom',controlId:'unknown',label:'Unrecognized question',value:'Answer supplied remotely'}]};resumePending=true;
 await reopened.evaluate(({base,pack})=>chrome.storage.local.set({pair:{origin:base,token:'q'.repeat(72)},pack}),{base,pack});
 await worker.evaluate(()=>resumeAnsweredQuestions());
 assert.equal(await page.locator('#unknown').inputValue(),'Answer supplied remotely');assert(resumeAcknowledged,'Answered question must be acknowledged only after the matching form is resumed');
 assert.deepEqual(errors,[]);await mkdir('output/qa',{recursive:true});await reopened.screenshot({path:'output/qa/extension-custom-forms.png',fullPage:true});
 console.log(JSON.stringify({ok:true,checks:['real advanced ZIP loads','scan does not mutate','delayed portal dropdown','selected label readback when search clears','hidden resume attachment','displayed wrong attachment blocks readiness','login steps do not demand resume uploads','unexpected repeated education stops fill','new conditional fields','late-reset rejected','existing answers kept','unknown answer abstains','site mapping uses current CGPA','real CDP input handles trusted-only control','fill survives closing popup','report restored on reopen','native input restricted to running tab and document','wrong application blocked','remote answer automatically resumes matching form','resume acknowledgment after fill'],browserActions:last.result.browserActions}));
}finally{await context?.close();await new Promise(resolve=>server.close(resolve));await rm(temporary,{recursive:true,force:true});}
