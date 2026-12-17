import {authorize,config,write,failure} from '../../../../../lib/server';
import {getIntegration} from '../../../../../lib/integration-vault';

export async function GET(request:Request){try{
 const user=await authorize();const c=config(),gmail=await getIntegration(user.userId,'gmail');
 const clientId=gmail.clientId||c.GOOGLE_OAUTH_CLIENT_ID||c.GMAIL_CLIENT_ID,clientSecret=gmail.clientSecret||c.GOOGLE_OAUTH_CLIENT_SECRET||c.GMAIL_CLIENT_SECRET;
 if(!clientId||!clientSecret)return Response.json({error:'Add your Google OAuth client ID and secret first.'},{status:400});
 const incoming=new URL(request.url),local=['localhost','127.0.0.1','[::1]'].includes(incoming.hostname),configured=c.APPLYFLOW_PUBLIC_URL;
 let origin='';
 if(local)origin=incoming.origin;
 else if(configured){
  const publicUrl=new URL(configured);
  const publicLocal=['localhost','127.0.0.1','[::1]'].includes(publicUrl.hostname);
  if(publicUrl.protocol!=='https:'&&!publicLocal)return Response.json({error:'APPLYFLOW_PUBLIC_URL must use HTTPS for Google OAuth.'},{status:503});
  origin=publicUrl.origin;
 }else origin=local?incoming.origin:'';
 if(!origin)return Response.json({error:'Set APPLYFLOW_PUBLIC_URL to this workspace URL before connecting Gmail.'},{status:503});
 const expectedEmail=incoming.searchParams.get('email')?.trim().toLowerCase()||'';
 if(expectedEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(expectedEmail))return Response.json({error:'Enter a valid Gmail address.'},{status:400});
 const state=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
 const callback=new URL('/api/integrations/google/callback',origin).href;
 await write(user.userId,'oauth_state',state,{provider:'gmail',createdAt:Date.now(),callback,expectedEmail});
 const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
 url.searchParams.set('client_id',clientId);url.searchParams.set('redirect_uri',callback);url.searchParams.set('response_type','code');
 url.searchParams.set('scope',['openid','email','https://www.googleapis.com/auth/gmail.readonly','https://www.googleapis.com/auth/gmail.send'].join(' '));
 if(expectedEmail)url.searchParams.set('login_hint',expectedEmail);
 url.searchParams.set('access_type','offline');url.searchParams.set('prompt','consent');url.searchParams.set('include_granted_scopes','true');url.searchParams.set('state',state);
 return Response.redirect(url.href,302);
}catch(e){return failure(e)}}
