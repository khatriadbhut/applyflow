// User-supplied preferences. These do not infer legal status or academic permission.
import '../extension/core.js';
export const communicationAnswer=globalThis.ApplyflowCore.communicationAnswer;
export function internshipPreference({months,startsImmediately,nextSummer},policy){
 if(!policy?.internships)return {decision:'unknown',reason:'No internship preference saved'};
 if(nextSummer&&policy.internships.avoidNextSummer)return {decision:'exclude',reason:'User wants employment, rather than an internship, next summer'};
 if(startsImmediately&&policy.internships.allowImmediateShorter)return {decision:'consider',reason:'Immediate-start internship exception; check actual requirements and availability'};
 if(Number.isFinite(months)&&months>=policy.internships.preferredMonths)return {decision:'prefer',reason:'Matches preferred internship duration; verify dates and eligibility'};
 return {decision:'review',reason:'Shorter internship without a confirmed immediate start'};
}
