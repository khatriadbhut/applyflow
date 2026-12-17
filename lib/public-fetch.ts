import {resolve4,resolve6} from 'node:dns/promises';
import {publicURL,publicAddress} from './intake.mjs';

export async function fetchPublicText(address:string,max=2_000_000){
 let url;try{url=publicURL(address)}catch(error){throw new Response(JSON.stringify({error:(error as Error).message}),{status:400,headers:{'Content-Type':'application/json'}})}
 const answers=(await Promise.all([resolve4,resolve6].map(async resolve=>{try{return await resolve(url.hostname)}catch(error){if(['ENODATA','ENOTFOUND'].includes((error as any).code))return [];throw error}}))).flat();
 if(!answers.length||answers.some(ip=>!publicAddress(ip)))throw new Response(JSON.stringify({error:'This link does not resolve to a public website.'}),{status:400,headers:{'Content-Type':'application/json'}});
 let response:Response;try{response=await fetch(url.href,{redirect:'error',headers:{Accept:'application/feed+json, application/json, application/rss+xml, application/atom+xml, application/xml, text/xml, */*','User-Agent':'Applyflow-Personal-Importer/1.0'},signal:AbortSignal.timeout(15000)})}catch{throw new Response(JSON.stringify({error:'This feed could not be reached. Check the URL and try again.'}),{status:422,headers:{'Content-Type':'application/json'}})}
 if(!response.ok)throw new Response(JSON.stringify({error:`The feed returned ${response.status}.`}),{status:502,headers:{'Content-Type':'application/json'}});
 const reader=response.body?.getReader();if(!reader)throw new Response(JSON.stringify({error:'The feed returned no readable content.'}),{status:502,headers:{'Content-Type':'application/json'}});
 let size=0,body='';const decoder=new TextDecoder();while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw new Response(JSON.stringify({error:'The feed is too large to import.'}),{status:413,headers:{'Content-Type':'application/json'}})}body+=decoder.decode(value,{stream:true})}return body+decoder.decode();
}
