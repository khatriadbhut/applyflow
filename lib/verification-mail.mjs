// Only a reviewed issuer tied to the current authentication destination can
// supply a code. New issuers need explicit review, not a website instruction.
export function verificationIssuer(site){
 try{const u=new URL(site);if(u.protocol==='https:'&&(u.hostname==='passport.amazon.jobs'&&u.pathname.startsWith('/idprism/')||u.hostname==='atozpublic.idprism-auth.amazon.com'&&u.pathname==='/'))return {sender:'noreply@amazon.jobs',senderDomains:['amazon.jobs','mail.amazon.jobs','portal-na.idprism-auth.amazon.dev','idprism-auth.amazon.dev'],company:'Amazon'};}catch{}
 return null;
}
/** @param {any} message @param {{sender:string,senderDomains?:string[],email:string,since:number,length:number}} policy */
export function extractVerificationCode({from,to,body,receivedAt}, {sender,senderDomains=[],email,since,length}){
 const addresses=s=>[...String(s||'').matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map(x=>x[0].toLowerCase());
 const bracket=String(from||'').match(/<([^<>]+)>\s*$/);const fromAddresses=bracket?addresses(bracket[1]):addresses(from);
 const senderMatches=fromAddresses.length===1&&fromAddresses.some(a=>a===sender.toLowerCase()||senderDomains.includes(a.split('@')[1]));
if(!senderMatches||!addresses(to).includes(email.toLowerCase())||receivedAt<since-60000||receivedAt>Date.now()+60000)return null;
 if(!/verif|one.?time|security|sign.?in|log.?in/i.test(body))return null;
 const candidates=[...new Set([...String(body).matchAll(/\b[0-9]{4,8}\b/g)].map(m=>m[0]).filter(s=>s.length===length))];
 return candidates.length===1?candidates[0]:null;
}
