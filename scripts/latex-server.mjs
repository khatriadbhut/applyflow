import { createServer } from 'node:http';
import { mkdtemp,writeFile,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { timingSafeEqual,createHash } from 'node:crypto';
import { resumeLatex } from '../lib/resume.mjs';
import {publicURL} from '../lib/intake.mjs';
import {resolve4,resolve6} from 'node:dns/promises';
const run=promisify(execFile);
const token=process.env.LATEX_COMPILER_TOKEN;
if(!token||token.length<24)throw new Error('Set LATEX_COMPILER_TOKEN to a random value of at least 24 characters.');
const host=process.env.COMPILER_HOST||'127.0.0.1';const port=Number(process.env.COMPILER_PORT||4317);let busy=false;
const server=createServer(async(req,res)=>{
 const respond=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
 if(req.method==='GET'&&req.url==='/health')return respond(200,{ok:true});
 const auth=Buffer.from(req.headers.authorization||'');const expected=Buffer.from('Bearer '+token);
 if(auth.length!==expected.length||!timingSafeEqual(auth,expected))return respond(401,{error:'Unauthorized'});
 if(req.method!=='POST'||!['/compile','/extract','/resolve'].includes(req.url))return respond(404,{error:'Not found'});
 if(busy)return respond(429,{error:'Compiler busy. Try again shortly.'});
 busy=true;let dir;
 try{
  let text='';for await(const chunk of req){text+=chunk;if(Buffer.byteLength(text)>1000000){respond(413,{error:'Request too large'});return}}
  const payload=JSON.parse(text);
  if(req.url==='/resolve'){
   const hostname=publicURL('https://'+String(payload.hostname||'')).hostname;
   const values=await Promise.all([resolve4,resolve6].map(async resolve=>{let timer;try{return await Promise.race([resolve(hostname),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('DNS timeout')),6000)})])}catch(error){if(['ENODATA','ENOTFOUND'].includes(error.code))return [];throw error}finally{clearTimeout(timer)}}));
   return respond(200,{addresses:values.flat()});
  }
  if(req.url==='/extract'){
   const bytes=Buffer.from(String(payload.data||''),'base64');if(bytes.length>650000)return respond(413,{error:'Choose a document smaller than 600 KB.'});
   const pdf=/\.pdf$/i.test(payload.name||''),docx=/\.docx$/i.test(payload.name||'');if(!pdf&&!docx)return respond(400,{error:'Choose PDF or DOCX, or paste your resume text.'});
   if(pdf&&!bytes.subarray(0,5).equals(Buffer.from('%PDF-'))||docx&&!bytes.subarray(0,2).equals(Buffer.from('PK')))return respond(400,{error:'The file does not match its document type.'});
   dir=await mkdtemp(join(tmpdir(),'applyflow-import-'));const path=join(dir,pdf?'resume.pdf':'resume.docx');await writeFile(path,bytes);
   const result=pdf?await run('pdftotext',['-layout',path,'-'],{timeout:12000,maxBuffer:2000000}):await run('python3',['-c',"import sys,zipfile,xml.etree.ElementTree as E\nwith zipfile.ZipFile(sys.argv[1]) as z:\n i=z.getinfo('word/document.xml')\n if i.file_size>5000000: raise ValueError('document too large')\n root=E.fromstring(z.read(i))\n print('\\n'.join(''.join(p.itertext()) for p in root.iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}p')))",path],{timeout:12000,maxBuffer:2000000});
   if(result.stdout.trim().length<20)return respond(422,{error:'No readable text was found. Use a text-based PDF, a DOCX, or paste your resume text.'});return respond(200,{text:result.stdout.slice(0,100000),name:payload.name});
  }
  const {profile,layout,job}=payload;
  if(!profile||!Array.isArray(layout?.sections)||!Array.isArray(layout?.projectNames)||!Number.isInteger(layout.bullets)||layout.bullets<1||layout.bullets>3)return respond(400,{error:'Invalid layout'});
  dir=await mkdtemp(join(tmpdir(),'applyflow-latex-'));
  for(const font of [10,9.5,9]){
   const latex=resumeLatex(profile,layout,job,font);await writeFile(join(dir,'resume.tex'),latex);
   await run('tectonic',['--untrusted','--keep-logs','--outdir',dir,join(dir,'resume.tex')],{timeout:40000,maxBuffer:300000,cwd:dir});
   const {stdout}=await run('pdfinfo',[join(dir,'resume.pdf')],{timeout:5000});const pages=Number(stdout.match(/Pages:\s+(\d+)/)?.[1]);
   if(pages===1){const bytes=await readFile(join(dir,'resume.pdf'));const {stdout:text}=await run('pdftotext',['-layout',join(dir,'resume.pdf'),'-'],{timeout:5000});const emailPresent=!profile.email||text.includes(profile.email);if(!emailPresent)return respond(422,{error:'The PDF did not preserve the application email as selectable text.'});return respond(200,{pages,font,pdf:bytes.toString('base64'),latex,sha256:createHash('sha256').update(bytes).digest('hex'),checks:{pages:1,selectableText:!!text.trim(),emailPresent,textCharacters:text.length}})}
  }
  respond(422,{error:'Resume exceeds one page at 9pt. Reduce content.'});
 }catch(error){console.error('Document service failed:',error.code||error.name);respond(req.url==='/resolve'?502:req.url==='/extract'?422:500,{error:req.url==='/resolve'?'This website’s address could not be resolved.':req.url==='/extract'?'This document could not be read. Try an unencrypted text-based PDF, DOCX, or paste the text.':'Compilation failed. Ensure Tectonic, Poppler, and TeX packages are available.'})}
 finally{busy=false;if(dir)await rm(dir,{recursive:true,force:true})}
});
server.listen(port,host,()=>console.log(`LaTeX compiler: http://${host}:${port}/compile`));
