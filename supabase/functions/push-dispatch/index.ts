// Delivers waiting alerts to phones and browsers that are closed. The database calls it right after an alert is written,
// and once a minute for anything that did not go through. Older apps may still call it after saving; that does no harm.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { makeKeys, send } from './webpush.mjs';

const SITE = 'https://restobar.iziker.com';
const cors = { 'Access-Control-Allow-Origin': SITE, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Content-Type': 'application/json' };
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });

type Alert = { id: number; token: string; p256dh: string | null; auth: string | null; note: string; msg: string };
type Result = { id: number; ok?: boolean; gone?: boolean; error?: string };

// deno-lint-ignore no-explicit-any
let config: any = null;
async function setup() {
  if (config) return config;
  const ask = async (args: Record<string, unknown>) => { const { data, error } = await admin.rpc('push_setup', args); if (error) throw error; return data; };
  config = await ask({ p_public: null, p_private: null, p_url: null, p_anon: null });
  if (!config) {
    const k = await makeKeys();
    config = await ask({ p_public: k.publicKey, p_private: k.privateKey, p_url: Deno.env.get('SUPABASE_URL'), p_anon: Deno.env.get('SUPABASE_ANON_KEY') });
  }
  return config;
}

async function allowed(req: Request, secret: string) {
  if (req.headers.get('x-push-secret') === secret) return true;
  const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  if (!jwt) return false;
  if (jwt === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) return true;
  const { data } = await admin.auth.getUser(jwt);
  return ['admin', 'server', 'kitchen', 'bar'].includes(data?.user?.app_metadata?.role ?? '');
}

// Phones with the App Store version go through Expo, 100 at a time.
async function expo(list: Alert[]): Promise<Result[]> {
  if (!list.length) return [];
  try {
    const r = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify(list.map((a) => ({ to: a.token, title: 'Restobar', body: a.msg, sound: 'default', priority: 'high', channelId: 'orders', ttl: 600 }))),
    });
    const tickets = (await r.json()).data ?? [];
    return list.map((a, i) => {
      const t = tickets[i];
      return t?.status === 'ok' ? { id: a.id, ok: true } : t?.details?.error === 'DeviceNotRegistered' ? { id: a.id, gone: true } : { id: a.id, error: t?.message ?? `Expo ${r.status}` };
    });
  } catch (e) { return list.map((a) => ({ id: a.id, error: String(e) })); }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const c = await setup();
    if (!await allowed(req, c.secret)) return answer({ error: 'Staff only' }, 403);
    const body = await req.json().catch(() => ({}));
    if (body?.action === 'key') return answer({ ok: true, key: c.vapid_public });

    const keys = { publicKey: c.vapid_public, privateKey: c.vapid_private };
    let sent = 0, failed = 0;
    for (const until = Date.now() + 20000; Date.now() < until;) {
      const { data, error } = await admin.rpc('push_take', { p_limit: 100 });
      if (error) throw error;
      const list = (data ?? []) as Alert[];
      if (!list.length) break;
      const web = list.filter((a) => a.p256dh), results: Result[] = [];
      const worker = async () => {
        for (let a = web.pop(); a; a = web.pop()) results.push({ id: a.id, ...await send(a, { id: a.note, title: 'Restobar', body: a.msg }, keys, SITE) });
      };
      const [viaExpo] = await Promise.all([expo(list.filter((a) => !a.p256dh)), ...Array.from({ length: 20 }, worker)]);
      results.push(...viaExpo);
      const done = await admin.rpc('push_done', { results });
      if (done.error) throw done.error;
      sent += results.filter((r) => r.ok).length; failed += results.filter((r) => r.error).length;
    }
    return answer({ ok: true, sent, failed });
  } catch (e) {
    console.error(e);
    return answer({ error: 'Alerts could not be sent' }, 500);
  }
});
