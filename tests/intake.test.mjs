import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyProfile,hasJobDescription,publicURL,publicAddress,jobFromHTML,profileFromText,mergeBackground} from '../lib/intake.mjs';

test('intake accepts public HTTPS URLs and rejects private destinations and credentials',()=>{
 assert.equal(publicURL('https://github.com/example/work#readme').href,'https://github.com/example/work');
 for(const url of ['http://github.com/test','https://127.0.0.1/','https://2130706433/','https://[::1]/','https://local/','https://my.internal/','https://x.localhost/','https://user:secret@github.com/x','https://github.com:8443/x','file:///etc/passwd','javascript:alert(1)'])assert.throws(()=>publicURL(url),undefined,url);
});
test('DNS policy rejects loopback, private, link-local, mapped and reserved addresses',()=>{
 for(const ip of ['0.0.0.0','10.0.0.1','127.0.0.2','169.254.1.1','172.16.0.1','172.31.255.255','192.168.1.1','100.64.0.1','198.18.0.1','192.0.2.4','203.0.113.1','224.1.1.1','255.255.255.255','::1','::ffff:127.0.0.1','fc00::1','fe80::1','2001:db8::1','nonsense'])assert.equal(publicAddress(ip),false,ip);
 for(const ip of ['1.1.1.1','140.82.114.6','172.15.1.1','172.32.1.1','2606:4700:4700::1111'])assert.equal(publicAddress(ip),true,ip);
});
test('structured job import handles graph arrays, HTML and multiple locations without adding claims',()=>{
 const posting={'@context':'https://schema.org','@graph':[{'@type':'WebSite'}, {'@type':['Thing','JobPosting'],title:'Backend engineer',description:'<p>Build APIs.</p><ul><li>Python and Kubernetes</li></ul>',hiringOrganization:{name:'Research &amp; Tools'},jobLocation:[{address:{addressLocality:'Delhi',addressCountry:'IN'}},{address:{addressLocality:'Remote',addressCountry:{name:'India'}}}]}]};
 const job=jobFromHTML('<script type="application/ld+json">'+JSON.stringify(posting)+'</script>','https://company.com/jobs/123');
 assert.equal(job.title,'Backend engineer');assert.equal(job.company,'Research & Tools');assert.match(job.description,/Python and Kubernetes/);assert.equal(job.location,'Delhi, IN / Remote, India');assert.equal(job.contactEmail,'');assert.equal(job.url,'https://company.com/jobs/123');
 const unknown=jobFromHTML('<script type="application/ld+json">{"@type":"JobPosting","title":"Engineer","description":"Known source text","jobLocationType":"TELECOMMUTE"}</script>','https://company.com/job');assert.equal(unknown.company,'');assert.equal(unknown.location,'Remote');
});
test('page fallback asks for missing company and never treats an arbitrary web page as a JD',()=>{
 const noRole=jobFromHTML('<html><title>Home</title><body><main>Welcome to our site. Sign in to continue.</main></body></html>','https://company.com');assert.equal(noRole.description,'');assert.equal(noRole.company,'');
 const role=jobFromHTML('<title>Engineer at Example Tools | Careers</title><h1>Platform Engineer</h1><main>Responsibilities: build queues and maintain Python APIs.</main>','https://company.com/jobs/4');assert.equal(role.title,'Platform Engineer');assert.equal(role.company,'Example Tools');assert.match(role.description,/build queues/);
});
test('resume text import preserves stated contributions and leaves absent facts blank',()=>{
 const text='Jane Example\njane@example.com\nhttps://github.com/jane\nEducation\nB.Tech, Example Institute, 2025\nExperience\nResearch intern\n- Wrote integration checks for an internal API.\nProjects\nQueue lab\n- Implemented a bounded queue in C.\nhttps://github.com/jane/queue\nSkills\nPython, C, Kubernetes\nPublications\nA supplied publication title';
 const {candidate,warnings}=profileFromText(text,'resume.txt');assert.equal(candidate.name,'Jane Example');assert.equal(candidate.email,'jane@example.com');assert.equal(candidate.phone,'');assert.equal(candidate.location,'');assert.equal(candidate.projects[0].name,'Queue lab');assert.equal(candidate.projects[0].bullets[0],'Implemented a bounded queue in C.');assert.equal(candidate.projects[0].url,'https://github.com/jane/queue');assert.equal(candidate.experience[0].bullets[0],'Wrote integration checks for an internal API.');assert.match(candidate.education,/B.Tech/);assert(candidate.skills.includes('Kubernetes'));assert.equal(candidate.source,'resume.txt');assert(warnings.some(w=>w.includes('Additional sections')));assert(!JSON.stringify(candidate).includes('improved by'));
});
test('background merge retains saved facts when a GitHub import has no private details',()=>{
 const previous={...emptyProfile,name:'Saved Person',email:'saved@example.com',education:'Confirmed college',skills:['Python'],projects:[{name:'Existing project',url:'https://github.com/me/existing',bullets:['Original fact']}],experience:[{name:'Saved work',bullets:['Saved contribution']}]};
 const candidate={...emptyProfile,name:'Public name',skills:['Go'],projects:[{name:'New repo',url:'https://github.com/me/new',bullets:['Public description']}]};
 const merged=mergeBackground(previous,candidate);assert.equal(merged.name,'Saved Person');assert.equal(merged.email,'saved@example.com');assert.equal(merged.education,'Confirmed college');assert.equal(merged.projects.length,2);assert.deepEqual(merged.skills,['Python','Go']);assert.deepEqual(merged.experience,previous.experience);assert.equal(previous.name,'Saved Person');
});

 test('application preparation distinguishes missing-description placeholders from actual supplied JD text',()=>{
 for(const text of ['', '  ', 'Role supplied: Engineer. No full job description was supplied.', 'Role supplied: Engineer. Full description not supplied.'])assert.equal(hasJobDescription(text),false);
 assert.equal(hasJobDescription('Responsibilities: Build React applications and backend APIs. Qualifications: degree in a related field.'),true);
 });

test('older master-resume imports cannot overwrite newer saved education or project descriptions',()=>{
 const previous={...emptyProfile,name:'Confirmed Name',education:'B.Tech | CGPA: 8.10/10',projects:[{name:'Current project',url:'https://github.com/me/project',bullets:['Current supported work.']}]};
 const older={...emptyProfile,name:'Old Name',education:'B.Tech | CGPA: 7.12/10',projects:[{name:'Current project',url:'https://github.com/me/project',bullets:['Stale unsupported metric.']}]};
 const merged=mergeBackground(previous,older);assert.equal(merged.name,'Confirmed Name');assert.equal(merged.education,previous.education);assert.deepEqual(merged.projects,previous.projects);
 const first=mergeBackground(emptyProfile,previous);assert.equal(first.education,previous.education);
});
