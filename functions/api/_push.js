// Web Push delivery for Cloudflare Pages Functions (RFC 8291 + VAPID).
const enc = new TextEncoder();

function b64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromB64url(value) {
  const s = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padded = s + '='.repeat((4 - s.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

function concat(...parts) {
  const length = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hmac(keyBytes, data) {
  const key = await crypto.subtle.importKey(
    'raw', keyBytes, {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, data));
}

async function hkdfExpand(prk, info, length) {
  let previous = new Uint8Array(0);
  const blocks = [];
  let counter = 1;
  while (blocks.reduce((n, b) => n + b.length, 0) < length) {
    previous = await hmac(prk, concat(previous, info, new Uint8Array([counter++])));
    blocks.push(previous);
  }
  return concat(...blocks).slice(0, length);
}

async function encryptPayload(subscription, payload) {
  const receiverPublic = fromB64url(subscription.keys.p256dh);
  const authSecret = fromB64url(subscription.keys.auth);
  if (receiverPublic.length !== 65 || authSecret.length !== 16) {
    throw new Error('Invalid push subscription keys');
  }

  const receiverKey = await crypto.subtle.importKey(
    'raw', receiverPublic, {name: 'ECDH', namedCurve: 'P-256'}, false, []
  );
  const senderPair = await crypto.subtle.generateKey(
    {name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']
  );
  const senderPublic = new Uint8Array(
    await crypto.subtle.exportKey('raw', senderPair.publicKey)
  );
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      {name: 'ECDH', public: receiverKey}, senderPair.privateKey, 256
    )
  );

  const authPrk = await hmac(authSecret, sharedSecret);
  const keyInfo = concat(
    enc.encode('WebPush: info\0'), receiverPublic, senderPublic
  );
  const ikm = await hkdfExpand(authPrk, keyInfo, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = await hkdfExpand(prk, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdfExpand(prk, enc.encode('Content-Encoding: nonce\0'), 12);

  const plaintext = concat(enc.encode(JSON.stringify(payload)), new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey(
    'raw', cek, {name: 'AES-GCM'}, false, ['encrypt']
  );
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({name: 'AES-GCM', iv: nonce}, aesKey, plaintext)
  );

  const rs = new Uint8Array([0, 0, 16, 0]); // 4096-byte record size
  return concat(salt, rs, new Uint8Array([senderPublic.length]), senderPublic, ciphertext);
}

async function makeVapidAuthorization(endpoint, env) {
  const publicBytes = fromB64url(env.VAPID_PUBLIC_KEY);
  const privateBytes = fromB64url(env.VAPID_PRIVATE_KEY);
  if (publicBytes.length !== 65 || privateBytes.length !== 32) {
    throw new Error('VAPID keys are not configured correctly');
  }

  const x = b64url(publicBytes.slice(1, 33));
  const y = b64url(publicBytes.slice(33, 65));
  const d = b64url(privateBytes);
  const jwk = {kty: 'EC', crv: 'P-256', x, y, d, ext: true};
  const key = await crypto.subtle.importKey(
    'jwk', jwk, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign']
  );

  const audience = new URL(endpoint).origin;
  const header = b64url(enc.encode(JSON.stringify({typ: 'JWT', alg: 'ES256'})));
  const claims = b64url(enc.encode(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: env.VAPID_SUBJECT || 'mailto:admin@waraich.pages.dev'
  })));
  const unsigned = `${header}.${claims}`;
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      {name: 'ECDSA', hash: 'SHA-256'}, key, enc.encode(unsigned)
    )
  );
  return `vapid t=${unsigned}.${b64url(signature)}, k=${env.VAPID_PUBLIC_KEY}`;
}

export async function sendPushToAdmins(env, payload) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return;
  const rows = await env.DB.prepare(
    'SELECT id, endpoint, p256dh, auth FROM push_subscriptions'
  ).all();

  await Promise.all((rows.results || []).map(async row => {
    try {
      const subscription = {
        endpoint: row.endpoint,
        keys: {p256dh: row.p256dh, auth: row.auth}
      };
      const body = await encryptPayload(subscription, payload);
      const authorization = await makeVapidAuthorization(row.endpoint, env);
      const response = await fetch(row.endpoint, {
        method: 'POST',
        headers: {
          'Authorization': authorization,
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          'TTL': '86400',
          'Urgency': 'high'
        },
        body
      });

      if (response.status === 404 || response.status === 410) {
        await env.DB.prepare('DELETE FROM push_subscriptions WHERE id=?')
          .bind(row.id).run();
      }
    } catch (error) {
      console.error('Push delivery failed:', error?.message || error);
    }
  }));
}
