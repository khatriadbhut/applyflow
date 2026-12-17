'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, LoaderCircle, RefreshCw, Unplug } from 'lucide-react';

type Source = { id: string; name: string; kind: 'group' | 'channel' };
type DiscoveryStatus = { state: string; count: number; error?: string };
type ChannelListing = { complete: boolean; available: number; addedByLink: number; method: string; accountCount?: number | null };
type Connection = { state: string; qr?: string; error?: string; chats: Source[]; selected: string[]; lastSync?: string; sourceErrors?: { id: string; name: string; error: string }[]; imported?: number; syncing?: boolean; discovering?: boolean; discovery?: { groups: DiscoveryStatus; channels: DiscoveryStatus; startedAt?: string; completedAt?: string }; activity?: { label: string; at: string; percent?: number | null }; deviceSync?: { percent: number | null; at: string | null }; syncProgress?: { total: number; completed: number; checked: number; current: string; startedAt?: string } };
type FullConnection = Connection & { channelListing?: ChannelListing; channelLookup?: { state: string; stage: string; label: string; startedAt: string | null; completedAt: string | null } };
async function connection(action: string, ids?: string[], url?: string): Promise<FullConnection> {
  const response = await fetch('/api/integrations/whatsapp/personal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...(ids ? { ids } : {}), ...(url ? { url } : {}) }) });
  const result = await response.json() as FullConnection;
  if (!response.ok) throw new Error(result.error || 'Could not connect WhatsApp.');
  return result;
}

export default function WhatsAppPersonal({ onRefresh }: { onRefresh?: () => Promise<unknown> }) {
  const [data, setData] = useState<FullConnection | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState('');
  const [selected, setSelected] = useState<string[]>([]), [query, setQuery] = useState(''), [dirty, setDirty] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const [channelURL, setChannelURL] = useState('');
  const [leadSummary, setLeadSummary] = useState<{ total: number; selected: number } | null>(null);
  const dirtyRef = useRef(false), mounted = useRef(true), observedSync = useRef<string | undefined>(undefined);
  const apply = (value: FullConnection) => { if (!mounted.current) return; setData(value); if (!dirtyRef.current) setSelected(value.selected); };
  async function loadLeadSummary(ids: string[]) {
    try {
      const response = await fetch('/api/career');
      if (!response.ok) return;
      const result = await response.json() as { leads?: { source?: string; sources?: { name?: string; chatId?: string }[] }[] };
      const leads = (result.leads || []).filter(lead => lead.source === 'WhatsApp' || lead.sources?.some(source => source.name?.startsWith('WhatsApp')));
      if (mounted.current) setLeadSummary({ total: leads.length, selected: leads.filter(lead => lead.sources?.some(source => ids.includes(source.chatId || ''))).length });
    } catch { /* The inbox link remains available if its count cannot load. */ }
  }
  useEffect(() => {
    mounted.current = true; let timer: ReturnType<typeof setTimeout>;
    const clockTimer = setInterval(() => setClock(Date.now()), 1000);
    const poll = async () => {
      try {
        const value = await connection('status'); apply(value);
        if (value.lastSync && value.lastSync !== observedSync.current) { observedSync.current = value.lastSync; await Promise.all([loadLeadSummary(value.selected), onRefresh?.()]); }
        else if (!observedSync.current) { observedSync.current = 'initial'; await loadLeadSummary(value.selected); }
      } catch (e) { if (mounted.current) setError((e as Error).message); }
      if (mounted.current) timer = setTimeout(poll, 2000);
    };
    void poll();
    return () => { mounted.current = false; clearTimeout(timer); clearInterval(clockTimer); };
  }, []);
  async function run(action: string, label: string) {
    setBusy(label); setError('');
    try {
      const value = await connection(action, action === 'select' ? selected : undefined, action === 'addChannel' ? channelURL.trim() : undefined);
      if (action === 'addChannel') setChannelURL('');
      if (action === 'select' || action === 'disconnect') { dirtyRef.current = false; setDirty(false); }
      apply(value);
      if (action === 'sync' || action === 'select') await Promise.all([loadLeadSummary(value.selected), onRefresh?.()]);
    } catch (e) { setError((e as Error).message); }
    finally { if (mounted.current) setBusy(''); }
  }
  const ready = data?.state === 'ready', pairing = ['starting', 'qr', 'authenticating'].includes(data?.state || '');
  const age = data?.activity?.at ? Math.max(0, Math.floor((clock - Date.parse(data.activity.at)) / 1000)) : 0;
  const loading = data?.discovering || ['starting', 'authenticating'].includes(data?.state || '');
  const stalled = loading && age >= 45;
  const lookupActive = data?.channelLookup?.state === 'loading';
  const statusLabel = lookupActive ? data.channelLookup!.label : data?.syncing ? data.activity?.label : data?.discovering ? 'Refreshing available sources…' : ready ? 'WhatsApp linked · source refresh idle' : data?.activity?.label;
  const sources = (data?.chats || []).filter(c => c.name.toLowerCase().includes(query.toLowerCase()));
  const savedCount = data?.selected.length || 0;
  const importLabel = busy || (dirty ? selected.length ? `Save & import from ${selected.length} sources` : 'Pause all imports' : data?.syncing ? 'Importing posts…' : savedCount ? 'Sync now' : 'Select sources above');
  return <section className="dk-account-form dk-whatsapp-personal" aria-label="Personal WhatsApp connection">
    <p className="dk-fine">Bring job posts from the groups and channels you follow into your lead inbox.</p>
    <p role="status" className="dk-wa-status">{ready ? 'WhatsApp linked' : data?.state === 'qr' ? 'Scan to link WhatsApp' : data?.state === 'authenticating' ? 'Loading your groups and channels…' : data?.state === 'starting' ? 'Opening WhatsApp…' : 'Link your WhatsApp'}</p>
    {data?.activity && <div className="dk-wa-progress" role="status" aria-live="polite">
      <strong>{(loading || data.syncing || lookupActive) && <LoaderCircle size={14} className="dk-spin"/>}{statusLabel}</strong>
      <small>Last activity {age < 2 ? 'just now' : `${age}s ago`}</small>
      {typeof data.deviceSync?.percent === 'number' && <><progress max={100} value={data.deviceSync.percent} aria-label="WhatsApp device sync"/><small>WhatsApp device sync: {data.deviceSync.percent}% last reported{data.deviceSync.at ? ` at ${new Date(data.deviceSync.at).toLocaleTimeString()}` : ''}</small></>}
      {ready && data.discovery && <div className="dk-wa-discovery"><span>Groups: {data.discovery.groups.state === 'loading' ? 'loading…' : data.discovery.groups.state === 'error' ? 'refresh failed' : `${data.discovery.groups.count} available`}</span><span>{data.channelListing?.complete ? `Followed channels: ${data.channelListing.accountCount} retrieved` : `Channels available in Applyflow: ${data.discovery.channels.count}`}{data.discovery.channels.state === 'loading' ? ' · refreshing…' : data.discovery.channels.state === 'error' ? ' · refresh failed; retrying' : ''}</span>{!data.channelListing?.complete && <span>The full followed-channel list is not confirmed by the latest refresh. Device sync at 100% does not mean all channels are loaded.{data.channelListing?.addedByLink ? ` ${data.channelListing.addedByLink} added by link.` : ''}</span>}</div>}
      {data.channelLookup?.state === 'error' && <p className="dk-error">{data.channelLookup.label}</p>}
      {data.syncing && data.syncProgress && <><progress max={Math.max(1, data.syncProgress.total)} value={data.syncProgress.completed} aria-label="Selected sources checked"/><small>{data.syncProgress.completed} of {data.syncProgress.total} sources checked · {data.syncProgress.checked} messages checked{data.syncProgress.current ? ` · ${data.syncProgress.current}` : ''}</small></>}
      {stalled && <p className="dk-error">No progress for {age}s. Loading may be stalled; try Refresh sources. Your device is still paired.</p>}
    </div>}
    {!ready && <>
      {data?.qr && <><img className="dk-wa-qr" src={data.qr} width={280} height={280} alt="Scan this QR code with WhatsApp to link Applyflow"/><p className="dk-fine">On your phone: WhatsApp → Settings or ⋮ → Linked devices → Link a device.</p></>}
      {!pairing && <button className="dk-action" disabled={!!busy} onClick={() => void run('start', 'Connecting…')}>{busy ? <LoaderCircle size={16} className="dk-spin"/> : <ArrowRight size={16}/>} {busy || 'Connect personal WhatsApp'}</button>}
      <small className="dk-fine">Uses an unofficial WhatsApp Web connection. It can require re-pairing, and WhatsApp may restrict accounts using unofficial clients.</small>
    </>}
    {ready && <>
      <p className="dk-fine">Choose up to 30 sources. Imports check the latest 100 messages from the last 7 days every minute while the local bridge runs.</p>
      <label className="dk-label">Find groups and channels<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search your sources"/></label>
      <div className="dk-wa-sources">{sources.map(source => <label className="dk-wa-source" key={source.id}><input type="checkbox" checked={selected.includes(source.id)} disabled={!!busy} onChange={e => { const next = e.target.checked ? [...selected, source.id] : selected.filter(id => id !== source.id); if (next.length > 30) { setError('Choose up to 30 sources.'); return; } dirtyRef.current = true; setDirty(true); setSelected(next); }}/><span><strong>{source.name}</strong><small>{source.kind === 'channel' ? 'Channel' : 'Group'}</small></span></label>)}{!sources.length && <p className="dk-fine">{query ? 'No matching sources.' : data.discovering ? 'Loading your source list. Groups and channels appear as they become available.' : 'No sources available yet. Discovery retries automatically; you can also refresh below.'}</p>}</div>
      <button className="dk-subtle" disabled={!!busy || !!data.discovering} onClick={() => void run('chats', 'Refreshing…')}><RefreshCw size={14}/> {data.discovering ? 'Loading sources…' : 'Refresh sources'}</button>
      <details className="dk-google-steps" open={data.discovery?.channels.state === 'empty' ? true : undefined}><summary>Missing a channel? Add its link</summary><p className="dk-fine">WhatsApp may not include followed channels in this linked device’s source list. Paste the channel’s share link to look it up, then select it above. This does not follow the channel or send a message.</p><label className="dk-label">Channel share link<input type="url" value={channelURL} onChange={e => setChannelURL(e.target.value)} placeholder="https://whatsapp.com/channel/…"/></label><button className="dk-subtle" disabled={!!busy || !channelURL.trim()} onClick={() => void run('addChannel', 'Looking up channel…')}>{busy === 'Looking up channel…' ? <LoaderCircle size={14} className="dk-spin"/> : <ArrowRight size={14}/>} Add channel by link</button></details>
      <button className="dk-action" disabled={!!busy || !dirty && (!!data.syncing || !savedCount)} onClick={() => void run(dirty ? 'select' : 'sync', dirty ? 'Saving sources…' : 'Starting sync…')}>{data.syncing && !dirty ? <LoaderCircle size={15} className="dk-spin"/> : <ArrowRight size={15}/>} {importLabel}</button>
      {savedCount ? <p className="dk-wa-connected"><Check size={14}/> {savedCount} sources connected · checked automatically every minute</p> : <p className="dk-fine">Select and save your sources to start importing.</p>}
      {dirty && <small className="dk-fine">Your source selection has unsaved changes.</small>}
      <div className="dk-wa-inbox">{leadSummary && <><strong>{leadSummary.total} WhatsApp leads in your inbox</strong>{savedCount > 0 && <small>{leadSummary.selected} from your connected sources. Repeated job links are merged.</small>}</>}<a href="/#leads">Open lead inbox <ArrowRight size={14}/></a></div>
      {data?.lastSync && <small className="dk-fine">Last checked {new Date(data.lastSync).toLocaleTimeString()}{data.syncProgress ? ` · ${data.syncProgress.checked} messages checked` : ''}</small>}
      {data?.sourceErrors?.map(e => <p role="alert" className="dk-error" key={e.id}>{e.name}: {e.error}</p>)}
    </>}
    {(ready || pairing) && <button className="dk-subtle" disabled={!!busy} onClick={() => void run('disconnect', 'Disconnecting…')}><Unplug size={14}/> {pairing ? 'Cancel pairing' : 'Disconnect WhatsApp'}</button>}
    {(error || data?.error) && <p role="alert" className="dk-error">{error || data?.error}</p>}
    {error && <details className="dk-google-steps"><summary>Local connection setup</summary><p className="dk-fine">In your Applyflow folder, run:</p><pre>npm run setup:local{'\n'}npm run whatsapp</pre><p className="dk-fine">Restart Applyflow after setup. Keep the bridge running for imports. Your linked session stays on this computer.</p></details>}
  </section>;
}
