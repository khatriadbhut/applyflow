import {authorize,failure,readBody} from '../../../lib/server';
import {answerQuestion,pendingQuestions} from '../../../lib/form-question-server';
import {z} from 'zod';
export async function GET(){try{const user=await authorize();return Response.json({questions:await pendingQuestions(user.userId)},{headers:{'Cache-Control':'no-store'}});}catch(e){return failure(e);}}
export async function POST(request:Request){try{const user=await authorize(request);const input=z.object({id:z.string().min(1).max(200),answer:z.string().min(1).max(10000)}).parse(await readBody(request));return Response.json(await answerQuestion(user.userId,input.id,input.answer));}catch(e){return failure(e);}}
