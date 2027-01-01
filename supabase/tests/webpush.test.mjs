// Plays the browser's part: opens the encrypted alert with the device's own key and checks our signature.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import crypto from 'node:crypto';
import { authorization, b64, encrypt, makeKeys, send, unb64 } from '../functions/push-dispatch/webpush.mjs';

const device = crypto.createECDH('prime256v1'); device.generateKeys();
const auth = crypto.randomBytes(16), p256dh = b64(device.getPublicKey());
const hkdf = (ikm, salt, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, n));
function open(box) {
  const buf = Buffer.from(box), salt = buf.subarray(0, 16), len = buf[20], pub = buf.subarray(21, 21 + len), body = buf.subarray(21 + len);
  const ikm = hkdf(device.computeSecret(pub), auth, Buffer.concat([Buffer.from('WebPush: info\0'), device.getPublicKey(), pub]), 32);
  const d = crypto.createDecipheriv('aes-128-gcm', hkdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), hkdf(ikm, salt, 'Content-Encoding: nonce\0', 12));
  d.setAuthTag(body.subarray(-16));
  const text = Buffer.concat([d.update(body.subarray(0, -16)), d.final()]);
  assert.equal(text.at(-1), 2);
  return text.subarray(0, -1).toString();
}

test('the device can read the alert', async () => {
  const text = '⚠ Allergy note. Table 4: 2 new dishes';
  assert.equal(open(await encrypt(text, p256dh, b64(auth))), text);
  assert.ok((await encrypt('x'.repeat(400), p256dh, b64(auth))).length < 4096);
});

test('the signature is valid for that push service only', async () => {
  const keys = await makeKeys(), value = await authorization('https://web.push.apple.com/abc', keys, 'https://restobar.iziker.com');
  const [, jwt, k] = value.match(/^vapid t=(.+), k=(.+)$/), [h, p, s] = jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(unb64(p))).aud, 'https://web.push.apple.com');
  const raw = unb64(k), key = await globalThis.crypto.subtle.importKey('raw', raw, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await globalThis.crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64(s), Buffer.from(h + '.' + p)));
});

test('answers of the push service', async () => {
  const keys = await makeKeys(), d = { token: 'https://fcm.googleapis.com/x', p256dh, auth: b64(auth) };
  const reply = (status) => send(d, { body: 'x' }, keys, 'https://restobar.iziker.com', async () => new Response('', { status }));
  assert.deepEqual(await reply(201), { ok: true });
  assert.deepEqual(await reply(410), { gone: true });
  assert.ok((await reply(503)).error.startsWith('503'));
  assert.ok((await send(d, {}, keys, 'https://restobar.iziker.com', async () => { throw new Error('offline'); })).error);
});
