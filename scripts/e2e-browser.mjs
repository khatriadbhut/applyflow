import { mkdir,writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.APPLYFLOW_TEST_URL||'http://127.0.0.1:5178';
await mkdir('tmp/qa',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});const page=await context.newPage();const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(base+'/#applications');await page.getByRole('heading',{name:'Applications',exact:true}).waitFor({timeout:60000});
 await page.getByText('Opening your workspace…').waitFor({state:'hidden',timeout:30000});
 await page.screenshot({path:'tmp/qa/dashboard.png',fullPage:true});
 await page.getByRole('button',{name:'Add opportunity',exact:true}).click();
 await page.getByLabel('Role / job title').fill('Full Stack Engineer — QA');await page.getByLabel('Company',{exact:true}).fill('Applyflow Test Company');
 await page.getByLabel('Application URL').fill('https://example.com/jobs/applyflow-qa');await page.getByLabel('Job description').fill('Build accessible React applications with Node.js, PostgreSQL, REST APIs, OAuth, Docker and AWS. Collaborate with product design. Kubernetes is a bonus.');
 await page.getByRole('button',{name:'Prepare application',exact:true}).click();
 await page.getByText('Tailored resume and email draft are ready.').waitFor({timeout:30000});
 await page.getByRole('button',{name:'Email & resume',exact:true}).click();await page.getByRole('button',{name:'Open studio',exact:true}).click();
 await page.getByRole('heading',{name:'Resume studio',exact:true}).waitFor();
 await page.locator('.resume-paper').waitFor();
 await page.getByRole('button',{name:'Layout',exact:true}).click();
 const initial=await page.locator('.resume-paper section h3').allTextContents();
 await page.locator('.drag-row').nth(2).dragTo(page.locator('.drag-row').nth(0));
 const changed=await page.locator('.resume-paper section h3').allTextContents();assert.notDeepEqual(changed,initial,'Dragging sections should change the resume order');
 await page.getByRole('button',{name:'Done',exact:true}).click();
 await page.screenshot({path:'tmp/qa/resume-studio.png',fullPage:true});
 await page.locator('.rs-export summary').click();const downloadPromise=page.waitForEvent('download',{timeout:90000});await page.getByRole('button',{name:'Compile one-page PDF',exact:true}).click();const download=await downloadPromise;await download.saveAs('tmp/qa/application-resume.pdf');
 await page.getByText(/One-page PDF verified at/).waitFor({timeout:30000});
 await page.getByRole('button',{name:/Profile & projects/}).click();await page.getByRole('heading',{name:'Your story, all here.'}).waitFor();assert.equal(await page.locator('.project-entry').count(),20);
 await page.screenshot({path:'tmp/qa/projects.png',fullPage:false});
 await page.getByRole('button',{name:'Application autofill',exact:true}).click();await page.getByRole('heading',{name:'Meet your form assistant.'}).waitFor();
 await page.goto(base+'/form-demo');await page.getByRole('button',{name:'Fill using my profile'}).click();await page.getByRole('status').filter({hasText:'fields filled'}).waitFor();
 assert.equal(await page.getByLabel('First name',{exact:true}).inputValue(),'Example');assert.equal(await page.getByLabel('Last name',{exact:true}).inputValue(),'Candidate');assert.equal(await page.getByLabel('Existing answer — keep this').inputValue(),'My own answer');assert.equal(await page.getByLabel('Why this company?').inputValue(),'');assert.equal(await page.getByRole('checkbox').isChecked(),false);
 await page.screenshot({path:'tmp/qa/autofill-practice.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.goto(base+'/#applications');await page.getByRole('heading',{name:'Applications',exact:true}).waitFor();await page.screenshot({path:'tmp/qa/mobile.png',fullPage:true});
 assert.equal(errors.length,0,'No browser runtime errors: '+errors.join('; '));
 console.log(JSON.stringify({ok:true,checks:['profile bootstrap','job creation','JD tailoring','section drag and drop','verified one-page PDF','project catalogue','form autofill','preserved existing values','unknown questions left blank','mobile layout'],screenshots:'tmp/qa',pdf:'tmp/qa/application-resume.pdf'}));
}catch(e){await page.screenshot({path:'tmp/qa/failure.png',fullPage:true}).catch(()=>{});console.error('Current page:',page.url());console.error((await page.locator('body').innerText()).slice(-5000));throw e}
finally{await browser.close()}
