import {getDb} from '../../../../../db';
import {records} from '../../../../../db/schema';
import {and,eq} from 'drizzle-orm';
import {config,write,failure} from '../../../../../lib/server';
import {getIntegration,saveIntegration} from '../../../../../lib/integration-vault';

function back(request:Request,key:string,value:string,origin?:string){const url=new URL('/?preview=desk#apply',origin||request.url);url.searchParams.set(key,value);return Response.redirect(url.href,303)}
export async function GET(request:Request){try{
 const u=new URL(request.url),state=u.searchParams.get('state')||'',code=u.searchParams.get('code');
 if(!/^[a-f0-9]{64}$/.test(state))return back(request,'connect_error','invalid_state');
 const db=getDb(),row=await db.select().from(records).where(and(eq(records.kind,'oauth_state'),eq(records.id,state))).get();
 if(!row)return back(request,'connect_error','expired_state');
 await db.delete(records).where(and(eq(records.owner,row.owner),eq(records.kind,'oauth_state'),eq(records.id,state)));
 const session=JSON.parse(row.data),origin=session.callback?new URL(session.callback).origin:undefined;if(session.provider!=='gmail'||Date.now()-session.createdAt>10*60*1000)return back(request,'connect_error','expired_state',origin);
 if(u.searchParams.get('error'))return back(request,'connect_error','access_denied',origin);
 if(!code)return back(request,'connect_error','missing_code',origin);
 const saved=await getIntegration(row.owner,'gmail'),c=config(),clientId=saved.clientId||c.GOOGLE_OAUTH_CLIENT_ID||c.GMAIL_CLIENT_ID,clientSecret=saved.clientSecret||c.GOOGLE_OAUTH_CLIENT_SECRET||c.GMAIL_CLIENT_SECRET;
 if(!clientId||!clientSecret)return back(request,'connect_error','missing_client',origin);
 const redirectUri=session.callback||new URL('/api/integrations/google/callback',request.url).href;
 const tokenResponse=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:clientId,client_secret:clientSecret,redirect_uri:redirectUri,grant_type:'authorization_code'}),signal:AbortSignal.timeout(15000)});
 const token:any=await tokenResponse.json();if(!tokenResponse.ok||!token.access_token)return back(request,'connect_error','token_exchange',origin);
 const scopes=String(token.scope||'').split(' ');if(!scopes.includes('https://www.googleapis.com/auth/gmail.readonly')||!scopes.includes('https://www.googleapis.com/auth/gmail.send'))return back(request,'connect_error','missing_scope',origin);
 const profileResponse=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile',{headers:{Authorization:`Bearer ${token.access_token}`},signal:AbortSignal.timeout(12000)});
 const profile:any=await profileResponse.json();if(!profileResponse.ok||!profile.emailAddress)return back(request,'connect_error','gmail_check',origin);
 if(session.expectedEmail&&String(profile.emailAddress).toLowerCase()!==session.expectedEmail){
  // Revoke only this newly issued token; never persist a different account.
  await fetch('https://oauth2.googleapis.com/revoke',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token:token.refresh_token||token.access_token}),signal:AbortSignal.timeout(10000)}).catch(()=>{});
  return back(request,'connect_error','wrong_account',origin);
 }
 if(!token.refresh_token&&saved.googleEmail&&saved.googleEmail.toLowerCase()!==String(profile.emailAddress).toLowerCase())return back(request,'connect_error','missing_refresh',origin);
 if(token.refresh_token)await saveIntegration(row.owner,'gmail',{refreshToken:token.refresh_token,googleEmail:profile.emailAddress,connectedAt:new Date().toISOString()});
 else if(!saved.refreshToken)return back(request,'connect_error','missing_refresh',origin);
 else await saveIntegration(row.owner,'gmail',{googleEmail:profile.emailAddress,connectedAt:new Date().toISOString()});
 return back(request,'connected','gmail',origin);
}catch(e){return failure(e)}}
