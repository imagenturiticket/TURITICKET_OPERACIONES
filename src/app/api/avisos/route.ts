// Avisos que mandan las tareas programadas (8:30 y 9 pm).
// POST con encabezado Authorization: Bearer <AVISOS_TOKEN> y cuerpo { titulo, texto, url? }
import { avisarATodos } from '@/lib/webpush'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const token = process.env.AVISOS_TOKEN
  if (!token || req.headers.get('authorization') !== `Bearer ${token}`) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  const { titulo, texto, url } = await req.json().catch(() => ({}))
  if (!titulo || !texto) return Response.json({ error: 'Falta titulo o texto' }, { status: 400 })
  try {
    return Response.json(await avisarATodos({ titulo: String(titulo).slice(0, 120), texto: String(texto).slice(0, 1500), url: url || '/' }))
  } catch (e: any) {
    return Response.json({ error: e.message }, { status: 500 })
  }
}
