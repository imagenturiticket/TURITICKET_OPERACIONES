// ============================================================
// Notificaciones push (Web Push, RFC 8291 + VAPID) sin librerías.
// Solo se usa en el servidor (rutas /api/avisos).
// ============================================================
import crypto from 'node:crypto'
import { VAPID_PUBLIC } from './avisos'

const b64 = (s: string) => Buffer.from(s, 'base64url')
const u64 = (b: Buffer | Uint8Array) => Buffer.from(b).toString('base64url')

export type Suscripcion = { endpoint: string; p256dh: string; auth: string }

/** Cifra el mensaje para un navegador (aes128gcm) */
export function cifrar(sub: Suscripcion, texto: string) {
  const uaPub = b64(sub.p256dh)
  const authSecret = b64(sub.auth)
  const ecdh = crypto.createECDH('prime256v1')
  ecdh.generateKeys()
  const asPub = ecdh.getPublicKey()
  const compartido = ecdh.computeSecret(uaPub)
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub])
  const ikm = Buffer.from(crypto.hkdfSync('sha256', compartido, authSecret, info, 32))
  const sal = crypto.randomBytes(16)
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, sal, Buffer.from('Content-Encoding: aes128gcm\0'), 16))
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, sal, Buffer.from('Content-Encoding: nonce\0'), 12))
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce)
  const cuerpo = Buffer.concat([c.update(Buffer.concat([Buffer.from(texto), Buffer.from([2])])), c.final(), c.getAuthTag()])
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096)
  return Buffer.concat([sal, rs, Buffer.from([asPub.length]), asPub, cuerpo])
}

/** Encabezado VAPID (firma ES256) para el servicio de push */
function vapid(endpoint: string, privada: string) {
  const pub = b64(VAPID_PUBLIC)
  const llave = crypto.createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', d: privada, x: u64(pub.subarray(1, 33)), y: u64(pub.subarray(33, 65)) },
    format: 'jwk',
  })
  const cab = u64(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const datos = u64(Buffer.from(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: 'https://turiticket-operaciones.vercel.app',
  })))
  const firma = crypto.sign('sha256', Buffer.from(`${cab}.${datos}`), { key: llave, dsaEncoding: 'ieee-p1363' })
  return `vapid t=${cab}.${datos}.${u64(firma)}, k=${VAPID_PUBLIC}`
}

/** Manda una notificación. Regresa el status HTTP del servicio de push. */
export async function enviarPush(sub: Suscripcion, aviso: { titulo: string; texto: string; url?: string }) {
  const privada = process.env.VAPID_PRIVATE_KEY
  if (!privada) throw new Error('Falta VAPID_PRIVATE_KEY en Vercel')
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: vapid(sub.endpoint, privada),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'high',
    },
    body: new Uint8Array(cifrar(sub, JSON.stringify(aviso))),
  })
  return r.status
}

// ---------- Supabase (lado servidor) ----------
const SB = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SK = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const H = () => ({ apikey: SK, Authorization: 'Bearer ' + SK })

export async function supa(ruta: string, op: RequestInit = {}) {
  const r = await fetch(`${SB}/rest/v1/${ruta}`, { ...op, headers: { ...H(), 'Content-Type': 'application/json', ...(op.headers || {}) }, cache: 'no-store' })
  if (!r.ok) throw new Error(`${ruta}: ${r.status} ${await r.text()}`)
  return r.status === 204 || r.status === 201 ? null : r.json()
}

/** Manda el aviso a todos los celulares/computadoras que activaron avisos */
export async function avisarATodos(aviso: { titulo: string; texto: string; url?: string }) {
  const subs: (Suscripcion & { id: string })[] = await supa('push_suscripciones?select=id,endpoint,p256dh,auth')
  let enviados = 0
  for (const s of subs) {
    try {
      const st = await enviarPush(s, aviso)
      if (st === 404 || st === 410) await supa(`push_suscripciones?id=eq.${s.id}`, { method: 'DELETE' })
      else if (st < 300) enviados++
    } catch { /* un celular que falla no detiene a los demás */ }
  }
  return { enviados, total: subs.length }
}
