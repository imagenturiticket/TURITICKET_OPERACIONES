// La app de operadores avisa aquí cuando un operador toca "Ya entregué"
// en un tour de 2 camionetas (transbordo de pasajeros).
import { avisarATodos, supa } from '@/lib/webpush'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const { id } = await req.json().catch(() => ({}))
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: 'id inválido' }, { status: 400 })
  try {
    const [t] = await supa(`transbordos?id=eq.${id}&select=*`)
    if (!t?.entregado_at) return Response.json({ enviados: 0 })
    // Solo entregas recientes (evita reenviar avisos viejos)
    if (Date.now() - new Date(t.entregado_at).getTime() > 30 * 60 * 1000) return Response.json({ enviados: 0 })
    const asigs = await supa(`asignaciones?id=in.(${t.recoge_id},${t.entrega_a_id})&select=id,destino,operadores(nombre),unidades(nombre)`)
    const de = asigs.find((a: any) => a.id === t.recoge_id)
    const a = asigs.find((x: any) => x.id === t.entrega_a_id)
    const n = (t.pasajeros || []).length
    return Response.json(await avisarATodos({
      titulo: `🔁 Transbordo hecho · Tour ${de?.destino || a?.destino || ''}`.trim(),
      texto: `${de?.operadores?.nombre || 'Operador'} (${de?.unidades?.nombre || '—'}) entregó ${n} reserva${n === 1 ? '' : 's'} a ${a?.operadores?.nombre || '—'} (${a?.unidades?.nombre || '—'}) en ${t.hotel}.`,
      url: '/manifiestos',
    }))
  } catch (e: any) {
    return Response.json({ error: e.message }, { status: 500 })
  }
}
