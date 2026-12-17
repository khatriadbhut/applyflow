/** Existing work Chrome only. Uses the existing bridge; never launches Chrome. */
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const args=process.argv.slice(2),value=flag=>args[args.indexOf(flag)+1];
if(!['--tab','--window','--pack','--output'].every(flag=>args.includes(flag)))throw Error('Usage: node scripts/fill-application-step.mjs --tab ID --window ID --pack pack.json --output directory');
const tabId=Number(value('--tab')),windowId=Number(value('--window'));
if(!Number.isInteger(tabId)||!Number.isInteger(windowId))throw Error('Tab and window must be integers.');
const packPath=resolve(value('--pack')),outputDir=resolve(value('--output'));
JSON.parse(await readFile(packPath,'utf8')); // Fail before starting a browser operation.
const endpoint='http://127.0.0.1:4327/';
const health=await fetch(endpoint,{signal:AbortSignal.timeout(5000)}).then(r=>r.json());
if(!health.connected||health.busy)throw Error('work Chrome is disconnected or busy. No operation started.');
const moduleUrl=pathToFileURL(resolve('lib/form-step-runner.mjs')).href;
const code=`
 const args=${JSON.stringify({tabId,windowId,packPath,outputDir,moduleUrl})};
 const contexts=b.contexts().filter(c=>c.serviceWorkers().some(s=>s.url().includes('fblepkkknkajpgpbokjcclhfpndodlgm')));
 if(contexts.length!==1)throw Error('The authorized work Chrome context is missing or ambiguous');
 const context=contexts[0],worker=context.serviceWorkers().find(s=>s.url().includes('fblepkkknkajpgpbokjcclhfpndodlgm'));
 const tab=await worker.evaluate(id=>chrome.tabs.get(id),args.tabId);
 if(tab.windowId!==args.windowId)throw Error('Tab is outside the specified work window');
 const pages=context.pages().filter(p=>p.url()===tab.url);
 if(pages.length!==1)throw Error('The exact tab URL is ambiguous; no form filled');
 const {runFormStep}=await import(args.moduleUrl);
 return await runFormStep({page:pages[0],worker,tabId:args.tabId,windowId:args.windowId,pack:JSON.parse(fs.readFileSync(args.packPath,'utf8')),outputDir:args.outputDir});
`;
// An observation timeout must not cause an automatic repeat of a still-running job.
try{
 const response=await fetch(endpoint,{method:'POST',headers:{'X-ApplyFlow-Company':'batch-runner','X-ApplyFlow-Stage':'whole-form-step'},body:code,signal:AbortSignal.timeout(180000)});
 if(!response.ok)throw Error('Bridge refused the operation: '+response.status);
 const result=await response.json();if(!result.ok)throw Error(result.error);
 console.log(JSON.stringify(result.result));
}catch(error){if(error.name==='TimeoutError')console.error('Observation timed out. Check bridge health and the checkpoint; do not repeat a running job.');throw error;}
