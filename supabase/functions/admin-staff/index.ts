// Creates, updates, locks and deletes staff accounts. Admins only.
// PINs are Supabase Auth passwords ("iz-" + 4 to 6 digits), never stored in a table. Without a PIN in the request the
// server makes one and returns it once.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const SITE = 'https://restobar.iziker.com';
const ALLOW = new Set([SITE, 'http://localhost:8787', 'http://127.0.0.1:8787', 'http://localhost:8080']);
const DOM = 'staff.iziker.app';
const ROLES = ['server', 'kitchen', 'bar', 'admin'];
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

function cors(req: Request) {
  const origin = req.headers.get('Origin') || '';
  const allow = ALLOW.has(origin) ? origin : SITE;
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}
const j = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });
const pw = (pin: string) => {
  if (!/^\d{4,6}$/.test(pin || '')) throw new Error('PIN must be 4 to 6 digits');
  return 'iz-' + pin;
};
const newPin = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  const { data: u } = await admin.auth.getUser(jwt);
  if (u?.user?.app_metadata?.role !== 'admin') return j(req, { error: 'Admins only' }, 403);
  const me = u.user.app_metadata?.staff_id;
  try {
    const b = await req.json();
    const save = async (id: string, name: string, role: string, uid: string, locked = false, deleted = false) => {
      const { error } = await admin.from('staff_profiles').upsert({
        id, auth_user_id: uid, name, role, locked, deleted_at: deleted ? new Date().toISOString() : null,
      }, { onConflict: 'id' });
      if (error) throw error;
      // A locked or removed account gets no more alerts.
      if (locked || deleted) await admin.from('devices').delete().eq('staff_id', id);
    };
    if (b.action === 'create') {
      const name = String(b.name || '').trim();
      if (!name || name.length > 60 || !ROLES.includes(b.role)) throw new Error('Name and role required');
      const id = 'u' + crypto.randomUUID().slice(0, 8), pin = b.pin || newPin();
      const { data, error } = await admin.auth.admin.createUser({
        email: `${id}@${DOM}`, password: pw(pin), email_confirm: true,
        app_metadata: { role: b.role, staff_id: id }, user_metadata: { name },
      });
      if (error) throw error;
      // Without a profile nobody could see the account, so it is taken back.
      try { await save(id, name, b.role, data.user.id); } catch (e) { await admin.auth.admin.deleteUser(data.user.id); throw e; }
      return j(req, b.pin ? { id } : { id, pin });
    }
    const { data: row } = await admin.from('staff_profiles').select('id,name,role,auth_user_id,locked').eq('id', b.id).is('deleted_at', null).maybeSingle();
    if (!row) throw new Error('Unknown staff member');
    const uid = row.auth_user_id as string;
    if (b.action === 'setpin') {
      const pin = b.pin || newPin();
      const { error } = await admin.auth.admin.updateUserById(uid, { password: pw(pin) });
      if (error) throw error;
      if (!b.pin) return j(req, { ok: true, pin });
    } else if (b.action === 'lock') {
      const off = !!b.off;
      if (off && b.id === me) throw new Error('You cannot lock yourself');
      const { error } = await admin.auth.admin.updateUserById(uid, { ban_duration: off ? '876000h' : 'none' });
      if (error) throw error;
      await save(row.id, row.name, row.role, uid, off);
    } else if (b.action === 'role' || b.action === 'update') {
      const nextRole = b.role || row.role, name = String(b.name || row.name).trim();
      if (!ROLES.includes(nextRole)) throw new Error('Bad role');
      if (b.id === me && nextRole !== 'admin') throw new Error('You cannot remove your own admin role');
      const upd: Record<string, unknown> = { app_metadata: { role: nextRole, staff_id: b.id }, user_metadata: { name } };
      if (b.pin) upd.password = pw(b.pin);
      const { error } = await admin.auth.admin.updateUserById(uid, upd);
      if (error) throw error;
      await save(row.id, name, nextRole, uid, row.locked);
    } else if (b.action === 'delete') {
      if (b.id === me) throw new Error('You cannot delete yourself');
      const { error } = await admin.auth.admin.deleteUser(uid);
      if (error) throw error;
      await save(row.id, row.name, row.role, uid, true, true);
    } else throw new Error('Unknown action');
    return j(req, { ok: true });
  } catch (e) {
    return j(req, { error: (e as Error).message }, 400);
  }
});
