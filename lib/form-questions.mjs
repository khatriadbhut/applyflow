import '../extension/core.js';
const core=globalThis.ApplyflowCore;
export function questionDecision(field,pack,review){
 if(!field?.required)return {kind:'skip',reason:'Optional fields do not interrupt an application'};
 if(['password','file'].includes(field.type))return {kind:'execution',reason:'Credentials and upload controls require their own workflow'};
 const known=core.answer({...field,labels:field.labels||[field.label]},pack);
 if(known)return {kind:'execution',reason:'The answer already exists; resolve the control or plan',source:known.source};
 if(review?.classification!=='missing_fact'||review?.evidenceReviewed!==true||typeof review.reason!=='string'||review.reason.trim().length<12)return {kind:'reasoning',reason:'Review the complete candidate context before asking the user'};
 const bank=core.candidateFacts(pack),checked=new Set(review.checkedSourceIds||[]);
 if(Object.keys(bank).some(id=>!checked.has(id)))return {kind:'reasoning',reason:'The candidate fact bank has not been fully checked'};
 return {kind:'ask',reason:review.reason.trim()};
}
export function formAnswerMatch(field,answers=[]){
 const matches=answers.filter(a=>a.site===field.site&&(a.controlId?a.controlId===field.controlId:core.normalize(a.label)===core.normalize(field.label)));
 return matches.length&&new Set(matches.map(a=>a.value)).size===1?matches[0]:null;
}
