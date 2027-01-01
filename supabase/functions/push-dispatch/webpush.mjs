// Web push, as the browsers define it: encrypted for one device (RFC 8291) and signed by us (RFC 8292).
const enc = new TextEncoder();
export const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const EC = { name: 'ECDH', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', namedCurve: 'P-256' };

export async function makeKeys() {
  const k = await crypto.subtle.generateKey(SIGN, true, ['sign', 'verify']);
  return { publicKey: b64(await crypto.subtle.exportKey('raw', k.publicKey)), privateKey: await crypto.subtle.exportKey('jwk', k.privateKey) };
}

async function derive(secret, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

export async function encrypt(text, p256dh, auth) {
  const device = unb64(p256dh), salt = crypto.getRandomValues(new Uint8Array(16));
  const mine = await crypto.subtle.generateKey(EC, true, ['deriveBits']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', device, EC, false, []) }, mine.privateKey, 256));
  const ikm = await derive(shared, unb64(auth), join(enc.encode('WebPush: info\0'), device, pub), 32);
  const key = await crypto.subtle.importKey('raw', await derive(ikm, salt, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await derive(ikm, salt, enc.encode('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([pub.length]), pub, body);
}

// One signature per push service, reused for an hour.
const signed = new Map();
export async function authorization(endpoint, keys, subject, now = Date.now()) {
  const aud = new URL(endpoint).origin, old = signed.get(aud + keys.publicKey);
  if (old && old.until > now) return old.value;
  const head = b64(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))) + '.' + b64(enc.encode(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', keys.privateKey, SIGN, false, ['sign']);
  const value = `vapid t=${head}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head)))}, k=${keys.publicKey}`;
  signed.set(aud + keys.publicKey, { value, until: now + 3600e3 });
  return value;
}

// Answers { ok } when the service took it, { gone } when the device no longer exists, { error } when it is worth another try.
export async function send(device, message, keys, subject, post = fetch) {
  try {
    const r = await post(device.token, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000), body: await encrypt(JSON.stringify(message), device.p256dh, device.auth),
      headers: { Authorization: await authorization(device.token, keys, subject), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '600', Urgency: 'high' },
    });
    if (r.ok) return { ok: true };
    if (r.status === 404 || r.status === 410) return { gone: true };
    return { error: `${r.status} ${(await r.text()).slice(0, 200)}` };
  } catch (e) { return { error: String((e && e.message) || e).slice(0, 200) }; }
}
