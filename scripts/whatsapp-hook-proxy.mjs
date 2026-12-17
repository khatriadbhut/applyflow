import http from 'node:http';

const hookId=process.env.WHATSAPP_HOOK_ID||'';
if(!/^[a-f0-9]{32}$/i.test(hookId))throw new Error('Set WHATSAPP_HOOK_ID to the Applyflow callback id.');
const path=`/api/integrations/whatsapp/${hookId}`;
http.createServer((req,res)=>{
 const url=new URL(req.url||'/', 'http://localhost');
 if(!['GET','POST'].includes(req.method||'')||url.pathname!==path){res.writeHead(404,{'content-type':'text/plain'});res.end('Not found');return;}
 let bytes=0;req.on('data',chunk=>{bytes+=chunk.length;if(bytes>1_100_000){res.writeHead(413);res.end();req.destroy();}});
 const headers={};for(const name of ['content-type','content-length','x-hub-signature-256','user-agent'])if(req.headers[name])headers[name]=req.headers[name];
 const upstream=http.request({hostname:'127.0.0.1',port:5173,path:req.url,method:req.method,headers},response=>{res.writeHead(response.statusCode||502,response.headers);response.pipe(res)});
 upstream.on('error',()=>{if(!res.headersSent){res.writeHead(502);res.end('Webhook service unavailable');}});req.pipe(upstream);
}).listen(4318,'127.0.0.1',()=>console.log(`WhatsApp-only proxy active on 127.0.0.1:4318 for ${path}`));
