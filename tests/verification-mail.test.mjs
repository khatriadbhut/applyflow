import test from 'node:test';
import assert from 'node:assert/strict';
import {verificationIssuer,extractVerificationCode} from '../lib/verification-mail.mjs';
const since=Date.now(),policy={sender:'noreply@amazon.jobs',email:'candidate@example.test',since,length:6};
const message={from:'Amazon <noreply@amazon.jobs>',to:'candidate@example.test',body:'Your verification code is 123456.',receivedAt:since};
test('verification issuers are tied to reviewed HTTPS authentication destinations',()=>{
 assert(verificationIssuer('https://passport.amazon.jobs/idprism/migrate'));
 for(const url of ['https://passport.amazon.jobs.evil.test/idprism/','http://passport.amazon.jobs/idprism/','https://bank.example.test/','https://passport.amazon.jobs/other'])assert.equal(verificationIssuer(url),null);
});
test('only unique current codes for the exact mailbox and issuer are accepted',()=>{
 assert.equal(extractVerificationCode(message,policy),'123456');
 for(const change of [{from:'Other <noreply@evil.test>'},{to:'other@example.test'},{receivedAt:since-120000},{body:'verification 123456 or 654321'},{body:'Order number 123456'},{body:'Verification code 1234'}])assert.equal(extractVerificationCode({...message,...change},policy),null);
 assert.equal(extractVerificationCode({...message,body:'Verification code 123456. Repeat: 123456.'},policy),'123456');
});

test('reviewed sender domains allow the advertised mail subdomain but reject suffix tricks',()=>{
 const domains={...policy,senderDomains:['amazon.jobs','mail.amazon.jobs']};
 assert.equal(extractVerificationCode({...message,from:'Amazon <verification@mail.amazon.jobs>'},domains),'123456');
 assert.equal(extractVerificationCode({...message,from:'noreply@amazon.jobs.evil.test'},domains),null);
});

test('reviewed Amazon migration sender is exact and tied to the Amazon issuer',()=>{
 const issuer=verificationIssuer('https://passport.amazon.jobs/idprism/migrate');
 assert.equal(extractVerificationCode({...message,from:'noreply@portal-na.idprism-auth.amazon.dev'},{...policy,senderDomains:issuer.senderDomains}),'123456');
 assert.equal(extractVerificationCode({...message,from:'noreply@portal-na.idprism-auth.amazon.dev.evil.test'},{...policy,senderDomains:issuer.senderDomains}),null);
});

test('observed second Amazon authentication destination uses the reviewed issuer only',()=>{
 assert(verificationIssuer('https://atozpublic.idprism-auth.amazon.com/'));
 assert.equal(verificationIssuer('https://atozpublic.idprism-auth.amazon.com.evil.test/'),null);
});

test('verification sender matching uses the actual mailbox, not an email in the display name',()=>{
 assert.equal(extractVerificationCode({...message,from:'"noreply@amazon.jobs" <attacker@evil.test>'},policy),null);
 assert.equal(extractVerificationCode({...message,from:'noreply@amazon.jobs, attacker@evil.test'},policy),null);
});
