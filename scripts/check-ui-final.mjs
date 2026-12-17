import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');const base='http://127.0.0.1:5178';const browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}});
try{
 await page.goto(base+'/#applications');await page.getByRole('heading',{name:'Applications',exact:true}).waitFor({timeout:30000});
 await page.getByRole('button',{name:'Add opportunity',exact:true}).click();await page.getByLabel('Role / job title',{exact:true}).fill('Unsaved accessibility check');await page.getByLabel('Job description',{exact:true}).fill('React PostgreSQL');await page.getByRole('button',{name:'Close dialog'}).click();
 await page.getByRole('button',{name:'Resume studio',exact:true}).click();await page.getByRole('button',{name:'Layout',exact:true}).click();await page.getByLabel('Resume format',{exact:true}).selectOption('modern');assert((await page.locator('.resume-paper').getAttribute('class')).includes('modern'));
 await page.getByRole('button',{name:'Done',exact:true}).click();
 await page.screenshot({path:'tmp/qa/final-studio.png',fullPage:true});
 await page.goto(base+'/form-demo');await page.getByRole('button',{name:'Fill using my profile'}).click();await page.getByRole('status').filter({hasText:'fields filled'}).waitFor();assert((await page.getByRole('status').textContent()).includes('1 existing values kept'));assert.equal(await page.getByLabel('Why this company?').inputValue(),'');
 await page.screenshot({path:'tmp/qa/final-autofill.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.goto(base+'/#applications');await page.getByRole('button',{name:'Connections',exact:true}).click();await page.getByRole('heading',{name:'Connections'}).waitFor();await page.screenshot({path:'tmp/qa/mobile-sources.png',fullPage:true});
 console.log(JSON.stringify({ok:true,checks:['accessible form labels','modern resume preview','existing-value reporting','unknown questions blank','mobile navigation']}));
}finally{await browser.close()}
