import { z } from 'zod';
const short = z.string().max(500);
const url = z.string().max(2000).refine(s => !s || /^https?:\/\//i.test(s), 'Use an http or https URL.');
const entry = z.object({name:short,period:short,url:url.optional(),id:short.optional(),skills:z.array(short).max(100).optional(),bullets:z.array(z.string().max(5000)).max(30)});
export const profileSchema = z.object({name:short,email:z.string().max(254).refine(s=>!s||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s),'Invalid email.'),phone:short,headline:short,summary:z.string().max(10000),location:short,github:url,linkedin:url,website:url,education:z.string().max(10000),skills:z.array(short).max(200),experience:z.array(entry).max(30),projects:z.array(entry).max(100),achievements:z.array(z.string().max(5000)).max(50),leadership:z.array(z.string().max(5000)).max(50),source:short});
export const jobSchema=z.object({id:short,title:short,company:short,description:z.string().max(60000),url,location:short,source:short,status:z.string().min(1).max(80),contactEmail:short.refine(s=>!s||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s),'Invalid recruiter email.'),contactName:short.optional(),notes:z.string().max(20000).optional(),deadline:short.optional(),followUp:z.string().max(10).regex(/^$|^\d{4}-\d{2}-\d{2}$/).optional(),createdAt:short,updatedAt:short,needsReview:z.boolean().optional()});
export const companySchema=z.object({id:short,name:short,website:url,sector:z.string().max(5000),stage:short,location:short,funding:short,careers:url,source:short});

export const answersSchema=z.array(z.object({label:z.string().min(1).max(500),value:z.string().min(1).max(10000),context:z.string().max(500).optional()})).max(500);
