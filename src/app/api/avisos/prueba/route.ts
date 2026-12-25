// Notificación de prueba solo para el celular que la pide (ya registrado).
import { enviarPush, supa } from '@/lib/webpush'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const { endpoint } = await req.json().catch(() => ({}))
  if (!endpoint || typeof endpoint !== 'string') return Response.json({ error: 'Falta endpoint' }, { status: 400 })
  try {
    const [s] = await supa(`push_suscripciones?select=endpoint,p256dh,auth&endpoint=eq.${encodeURIComponent(endpoint)}`)
    if (!s) return Response.json({ error: 'Este celular no tiene avisos activados' }, { status: 404 })
    const st = await enviarPush(s, { titulo: '✅ Avisos activados', texto: 'Así te van a llegar los avisos de Operaciones Turiticket.', url: '/' })
    return Response.json({ status: st })
  } catch (e: any) {
    return Response.json({ error: e.message }, { status: 500 })
  }
}
