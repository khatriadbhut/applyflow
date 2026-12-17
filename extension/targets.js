/* Existing application tabs only; no new tabs or navigation. */
(function(root){
 root.ApplyflowTargets={
  async candidates(pack){
   if(!pack?.application)return [];
   const saved=await chrome.storage.local.get('lastRun');const run=saved.lastRun;const lastTab=run?.applicationId===pack.application.id&&run?.snapshotId===pack.application.snapshotId?run.tabId:null;
   if(chrome.runtime.getManifest().permissions.includes('debugger')){
    return (await chrome.debugger.getTargets()).filter(t=>{if(t.type!=='page'||!Number.isInteger(t.tabId)||!/^https?:\/\//.test(t.url||''))return false;const u=new URL(t.url);return t.tabId===pack.targetTabId||t.tabId===lastTab||ApplyflowCore.targetAllowed(pack,t.url)||/(?:^|\.)(?:greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|icims\.com|smartrecruiters\.com|workable\.com|jobs\.amazon|amazon\.jobs)$/.test(u.hostname)||/\b(?:careers?|job application|apply for|open roles)\b/i.test(t.title||'');}).map(t=>({id:t.tabId,url:t.url,title:t.title||t.url,approved:ApplyflowCore.targetAllowed(pack,t.url)}));
   }
   const tabs=await chrome.tabs.query({active:true,currentWindow:true});return tabs.filter(t=>t.id&&/^https?:\/\//.test(t.url||'')).map(t=>({id:t.id,url:t.url,title:t.title||t.url,approved:ApplyflowCore.targetAllowed(pack,t.url)}));
  },
  async target(tabId,pack){const found=(await this.candidates(pack)).find(t=>t.id===tabId);if(!found)throw Error('The selected application tab is no longer available. Refresh the list.');return found;},
 };
})(globalThis);
