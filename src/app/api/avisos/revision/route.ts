// La app de operadores avisa aquí cuando termina una revisión.
// Solo manda notificación si hay algo que atender (reporte, nivel bajo o "no pude").
// No recibe texto: lo arma con los datos guardados de la revisión.
import { avisarATodos, supa } from '@/lib/webpush'
import { alertaNivel, textoNivel } from '@/lib/revision'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const { id } = await req.json().catch(() => ({}))
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: 'id inválido' }, { status: 400 })
  try {
    const [r] = await supa(`revisiones_unidad?id=eq.${id}&select=*,operadores(nombre),unidades(nombre)`)
    if (!r) return Response.json({ error: 'no existe' }, { status: 404 })
    // Solo revisiones recientes (evita reenviar avisos viejos)
    if (Date.now() - new Date(r.created_at).getTime() > 2 * 3600 * 1000) return Response.json({ enviados: 0 })
    const quien = `${r.operadores?.nombre || 'Operador'} · ${r.unidades?.nombre || ''}`
    const cosas: string[] = []
    // "No pude hacer la revisión" no avisa (Zeus lo pidió así); solo queda registrado
    if (r.omitida) return Response.json({ enviados: 0 })
    if (r.todo_bien === false) cosas.push(`reportó algo al ${r.momento === 'salida' ? 'salir' : 'regresar'}${r.nota ? `: “${r.nota}”` : r.audio ? ' (nota de voz)' : ''}`)
    for (const [c, n] of [['aceite', 'Aceite'], ['anticongelante', 'Anticongelante'], ['gasolina', 'Gasolina']] as const) {
      if (alertaNivel(r[c]) !== 'ok') cosas.push(`${n} en ${textoNivel(r[c])}`)
    }
    if (!cosas.length) return Response.json({ enviados: 0 })
    return Response.json(await avisarATodos({ titulo: `⚠️ ${quien}`, texto: cosas.join(' · '), url: '/revisiones' }))
  } catch (e: any) {
    return Response.json({ error: e.message }, { status: 500 })
  }
}
