import { requireChatGPTUser } from '../chatgpt-auth';
import FormDemo from './practice';
export const dynamic='force-dynamic';
export default async function Page(){await requireChatGPTUser('/form-demo');return <FormDemo/>}
