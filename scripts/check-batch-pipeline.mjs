import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm,mkdir,stat} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {runFormStep} from '../lib/form-step-runner.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const temporary=await mkdtemp(join(tmpdir(),'applyflow-batch-'));
let context;
const html=`<!doctype html><title>Complex application fixture</title><style>label{display:block;margin:4px} [hidden]{display:none!important} [role=gridcell],[role=option]{padding:4px;cursor:pointer}</style>
<form id=form>
<label>Email address<input id=email type=email required></label>
<label>Full name<input id=name required></label>
<label>Region<select id=region disabled required><option value="">Select region</option></select></label>
<label id=countryLabel>Country</label><input id=country aria-labelledby=countryLabel role=combobox aria-autocomplete=list aria-controls=countries aria-expanded=false required><div id=countries role=grid hidden></div>
<label id=postLabel>Postal code</label><input id=postal aria-labelledby=postLabel role=combobox aria-autocomplete=list aria-controls=postcodes aria-expanded=false required><div id=postcodes role=grid hidden></div>
<label id=toolsLabel>Editor</label><div class=select__control><input id=editor role=combobox aria-labelledby=toolsLabel aria-controls=editors aria-expanded=false><span class=select__single-value></span></div><div id=editors role=listbox hidden></div>
<label for="wd-source">Referral source<input id="wd-source" data-uxi-widget-type="selectinput" aria-required="true"></label>
<div id="wd-wrap" data-automation-id="multiSelectContainer"><span data-automation-id="promptSearchButton">Search choices</span><ul data-automation-id="selectedItemList"></ul></div><div data-automation-id="responsiveMonikerPrompt" hidden></div>
<label for="wd-button">Device type</label><button type="button" id="wd-button" aria-haspopup="listbox">Select device</button><div id="devices" role="listbox" hidden></div>
<label>Tools<select id=tools multiple><option>Python</option><option>C++</option><option>Rust</option></select></label>
<div role=radiogroup aria-label="Available now?"><button type=button role=radio aria-checked=false>Yes</button><button type=button role=radio aria-checked=false>No</button></div>
<label><input id=consent type=checkbox>Recruitment notice</label>
<label>Locked email<input id=locked readonly value="candidate@example.test"></label>
<div role="group" aria-label="Phone"><label>Phone Extension<input id="phone-extension"></label></div><label>Manual note<input id=manual value="Keep this"></label>
<label>Unknown optional question<input id=unknown></label>
<div role=group aria-label="Resume/CV" class=file-upload><input id=resume type=file accept=.pdf></div>
<label>Attached resume<input id="resume-display" readonly></label><button id=submit type=submit>Submit application</button>
</form>`;
const server=createServer((req,res)=>{res.setHeader('content-type','text/html');res.end(html);});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
async function configure(page){
 await page.goto(base+'/complex');
 await page.evaluate(()=>{
  window.submitted=0;window.mutations=0;document.querySelector('form').onsubmit=e=>{e.preventDefault();window.submitted++;};
  document.addEventListener('input',()=>window.mutations++);
  for(let i=0;i<40;i++)document.querySelector('form').insertAdjacentHTML('beforeend',`<label>Evidence ${i}<input id="e${i}"></label>`);
  const wd=document.getElementById('wd-source'),wrap=document.getElementById('wd-wrap'),prompt=document.querySelector('[data-automation-id=responsiveMonikerPrompt]');wrap.prepend(wd);
  wrap.querySelector('span').onclick=()=>{prompt.hidden=false;prompt.innerHTML='<div role=option><p data-automation-id=promptOption>Other</p></div>';prompt.firstChild.onclick=()=>{wrap.querySelector('ul').innerHTML='<li><p data-automation-id=promptOption>Other</p></li>';wd.value='';prompt.hidden=true;};};
  const device=document.getElementById('wd-button'),devices=document.getElementById('devices');device.onclick=()=>{devices.hidden=false;devices.innerHTML='<div role=option>Mobile</div>';devices.firstChild.onclick=()=>{device.textContent='Mobile';devices.hidden=true;};};
  const grid=(id,listId,choices,after)=>{
   const el=document.getElementById(id),list=document.getElementById(listId);
   el.addEventListener('mousedown',()=>{el.setAttribute('aria-expanded','true');setTimeout(()=>{list.hidden=false;list.innerHTML=choices.map(x=>`<div role=gridcell>${x}</div>`).join('');for(const item of list.children)item.onclick=()=>{el.value=item.textContent;el.setAttribute('aria-valuetext',item.textContent);el.setAttribute('aria-expanded','false');list.hidden=true;after?.();};},90);});
  };
  grid('country','countries',['India','United States'],()=>setTimeout(()=>{
   const region=document.getElementById('region');region.disabled=false;region.innerHTML='<option value="">Select region</option><option value=RJ>RJ</option><option value=UK>UK</option>';
   if(!document.getElementById('city'))document.querySelector('form').insertAdjacentHTML('beforeend','<label>Current city<input id=city required></label>');
  },100));
  grid('postal','postcodes',['324008, RJ','302001, RJ']);
  const editor=document.getElementById('editor'),list=document.getElementById('editors');
  editor.closest('.select__control').onmousedown=()=>{editor.setAttribute('aria-expanded','true');setTimeout(()=>{list.hidden=false;list.innerHTML='<div role=option>VS Code</div><div role=option>Vim</div>';for(const option of list.children)option.onclick=()=>{document.querySelector('.select__single-value').textContent=option.textContent;editor.value='';editor.setAttribute('aria-expanded','false');list.hidden=true;};},100);};
  for(const radio of document.querySelectorAll('[role=radio]'))radio.onclick=()=>{for(const other of radio.parentElement.children)other.setAttribute('aria-checked',String(other===radio));};
  document.getElementById('email').addEventListener('input',e=>setTimeout(()=>{e.target.value='';},200),{once:true});
  document.getElementById('resume').onchange=()=>{
   document.querySelector('form').setAttribute('aria-busy','true');
   setTimeout(()=>{document.getElementById('name').value='';document.getElementById('resume-display').value=document.getElementById('resume').files[0].name;document.querySelector('form').removeAttribute('aria-busy');const input=document.getElementById('resume');input.replaceWith(input.cloneNode());},450);
  };
 });
}
try{
 const extension=join(temporary,'extension');execFileSync('python3',['-c','import zipfile,sys;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',resolve('public/applyflow-extension-devtools.zip'),extension]);
 const manifestPath=join(extension,'manifest.json'),manifest=JSON.parse(await readFile(manifestPath,'utf8'));manifest.host_permissions=['http://127.0.0.1/*'];await writeFile(manifestPath,JSON.stringify(manifest));
 context=await chromium.launchPersistentContext(join(temporary,'profile'),{executablePath:process.env.CHROMIUM_TEST_EXECUTABLE||chromium.executablePath(),headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension]});
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),page=await context.newPage();
 const bytes=Buffer.from('%PDF-1.4\n% synthetic resume\n'),sha256=createHash('sha256').update(bytes).digest('hex');
 const pack={version:2,offline:true,resumeControl:{selector:'#resume',displaySelector:'#resume-display'},profile:{name:'Example Candidate',email:'candidate@example.test',phone:'+919876501234',location:'Kanpur, India'},answers:[{label:'Referral source',value:'Other'},{label:'Device type',value:'Mobile'},{label:'Country',value:'India'},{label:'Region',value:'RJ'},{label:'Postal code',value:'324008, RJ'},{label:'Editor',value:'VS Code'},{label:'Tools',value:'["Python","C++"]'},{label:'Available now?',value:'Yes'},{label:'Recruitment notice',value:'Yes'},...Array.from({length:40},(_,i)=>({label:`Evidence ${i}`,value:`Evidence answer ${i}`}))],application:{id:'fixture',company:'Fixture',title:'Engineer',url:base+'/complex',snapshotId:'fixture-v1',resumeHash:sha256},resume:{name:'Fixture-Resume.pdf',type:'application/pdf',data:bytes.toString('base64'),sha256}};
 await configure(page);
 // Baseline is the exact pre-change engine, when its local backup is available.
 let baseline=null;
 try{
  const beforeCore=await readFile('/private/tmp/applyflow-core-before-20261113.js','utf8'),beforeContent=await readFile('/private/tmp/applyflow-content-before-20261113.js','utf8');
  await page.addScriptTag({content:beforeCore});await page.addScriptTag({content:beforeContent});
  const start=Date.now(),r=await page.evaluate(p=>ApplyflowFill(p),pack);
  baseline={elapsedMs:Date.now()-start,filled:r.filled,ready:r.ready,exceptions:r.unanswered.length};
 }catch(e){if(e.code!=='ENOENT')throw e;}
 await configure(page);
 const {id:tabId,windowId}=await worker.evaluate(async url=>(await chrome.tabs.query({url}))[0],page.url());
 const outputDir=join(temporary,'reports');
 const first=await runFormStep({page,worker,tabId,windowId,pack,outputDir});
 assert(first.ready,JSON.stringify(first));assert.equal(first.attachments,1,'A file input replaced after parsing must not cause another upload');
 assert.equal(await page.locator('#name').inputValue(),pack.profile.name);
 assert.equal(await page.locator('#email').inputValue(),pack.profile.email);
 assert.equal(await page.locator('#region').inputValue(),'RJ');
 assert.equal(await page.locator('#city').inputValue(),'Kanpur');
 assert.equal(await page.locator('#postal').inputValue(),'324008, RJ');assert.equal(await page.locator('#wd-wrap [data-automation-id=promptOption]').textContent(),'Other');assert.equal(await page.locator('#wd-button').textContent(),'Mobile');
 assert.deepEqual(await page.locator('#tools').evaluate(el=>[...el.selectedOptions].map(o=>o.value)),['Python','C++']);
 assert.equal(await page.locator('[role=radio][aria-checked=true]').textContent(),'Yes');
 assert.equal(await page.locator('#phone-extension').inputValue(),'','A Phone group label must not fill a phone extension');assert.equal(await page.locator('#unknown').inputValue(),'');assert.equal(await page.locator('#manual').inputValue(),'Keep this');
 assert.equal(await page.evaluate(()=>window.submitted),0);
 assert.equal((await readFile(first.pdf)).subarray(0,5).toString(),'%PDF-');
 const modification=(await stat(first.pdf)).mtimeMs,events=await page.evaluate(()=>window.mutations);
 const second=await runFormStep({page,worker,tabId,windowId,pack,outputDir});
 assert(second.ready,JSON.stringify(second));assert.equal(await page.evaluate(()=>window.mutations),events,'Repeat should not retype correct values');
 assert.equal((await stat(first.pdf)).mtimeMs,modification,'Unchanged step reuses the PDF');
 // A populated, unavailable postcode must fail once, never pass on typed query text.
 await configure(page);await page.evaluate(()=>{document.getElementById('postal').setAttribute('aria-invalid','true');});
 const missingPack={...pack,answers:pack.answers.map(a=>a.label==='Postal code'?{...a,value:'999999'}:a)};
 const failure=await runFormStep({page,worker,tabId,windowId,pack:missingPack,outputDir});
 assert.equal(failure.ready,false);assert(failure.exceptions.some(x=>/Postal code/.test(x)));
 assert.equal(failure.diagnostics.find(x=>x.label==='Postal code')?.attempts,1);
 // Optional known selection failures and prefilled legal conflicts block readiness.
 await configure(page);await page.evaluate(()=>{document.getElementById('consent').checked=true;});
 const bad={...pack,answers:pack.answers.map(a=>a.label==='Recruitment notice'?{...a,value:'No'}:a)};
 const conflict=await runFormStep({page,worker,tabId,windowId,pack:bad,outputDir});assert.equal(conflict.ready,false);assert(conflict.exceptions.some(x=>/Recruitment notice/.test(x)));
 assert.equal(await page.evaluate(()=>window.submitted),0);
 await mkdir('output/qa',{recursive:true});const benchmark={baseline,after:{elapsedMs:first.elapsedMs,filled:first.filled,ready:first.ready,repairs:first.repairs,stages:first.stages},repeat:{elapsedMs:second.elapsedMs,ready:second.ready},checks:['one invocation','PDF saved and reused','upload before parser reset','40 optional fields filled','grid dropdown','Workday search and committed pill','labelled popup button','dependent region and conditional city','React selection independent of query','native multi-select','custom radio','locked field','unknown preserved','one-time reset repaired','idempotent rerun','unavailable postcode bounded','explicit conflict blocks readiness','no submission']};
 await writeFile('output/qa/batch-pipeline-benchmark.json',JSON.stringify(benchmark,null,2));console.log(JSON.stringify({ok:true,...benchmark}));
}finally{await context?.close();await new Promise(resolve=>server.close(resolve));await rm(temporary,{recursive:true,force:true});}
