import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('http://127.0.0.1:5178/#leads');await page.getByRole('heading',{name:'Leads',exact:true}).waitFor({timeout:30000});
 await page.getByRole('button',{name:'Import posts',exact:true}).click();await page.getByRole('dialog',{name:'Import job posts'}).waitFor();await page.getByRole('button',{name:'Close panel'}).click();
 await page.getByRole('button',{name:'Search preferences',exact:true}).click();await page.getByLabel('Preferred locations — comma-separated').waitFor();await page.keyboard.press('Escape');
 await page.screenshot({path:'tmp/qa/career-leads.png',fullPage:true});
 await page.getByRole('button',{name:'Tracker',exact:true}).click();await page.getByRole('heading',{name:'Replies & next steps',exact:true}).waitFor();
 await page.getByLabel('Workspace options').click();await page.getByRole('button',{name:'Resume studio',exact:true}).click();await page.getByRole('button',{name:'Tailor to JD',exact:true}).click();await page.getByLabel('Job description',{exact:true}).fill('Kubernetes Go Docker infrastructure operator Linux reliability');await page.getByRole('button',{name:'Match projects',exact:true}).click();await page.getByRole('button',{name:'Use these projects & bullets',exact:true}).waitFor();assert((await page.locator('.cp-proposal').count())>0);await page.getByRole('button',{name:'Use these projects & bullets',exact:true}).click();
 await page.screenshot({path:'tmp/qa/career-resume.png',fullPage:true});
 await page.getByLabel('Workspace options').click();await page.getByRole('button',{name:'Connections',exact:true}).click();await page.getByRole('heading',{name:'Connections',exact:true}).waitFor();await page.screenshot({path:'tmp/qa/career-connections.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'tmp/qa/career-mobile.png',fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);console.log(JSON.stringify({ok:true,checks:['lead dialogs','native modal escape','source-backed tailoring','reply review UI','connections','mobile width'],errors}));
}finally{await browser.close()}
