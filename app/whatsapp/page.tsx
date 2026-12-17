import WhatsAppPersonal from '../whatsapp-personal';
import { requireChatGPTUser } from '../chatgpt-auth';
import '../desk.css';

export const dynamic = 'force-dynamic';
export default async function WhatsAppPage() {
  await requireChatGPTUser('/whatsapp');
  return <main className="dk-wa-page"><a href="/">← Back to Applyflow</a><article><h1>Connect WhatsApp</h1><WhatsAppPersonal/></article></main>;
}
