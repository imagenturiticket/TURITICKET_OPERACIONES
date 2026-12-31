// ============================================================
// ACTUALIZACIÓN AUTOMÁTICA
// - useAutoActualizar: vuelve a pedir los datos cada cierto tiempo,
//   al regresar a la app (de WhatsApp, Maps...) y al volver el internet.
// - compararDia: dice qué cambió en el día del operador.
// Nada de esto se guarda en el celular: solo vive mientras la app está abierta.
// ============================================================
import { useEffect, useRef } from 'react'
import { totalPax } from './manifiesto'

export const CADA_MS = 2 * 60 * 1000

export function useAutoActualizar(actualizar: () => void, activo = true, cada = CADA_MS) {
  const fn = useRef(actualizar)
  useEffect(() => { fn.current = actualizar })
  useEffect(() => {
    if (!activo) return
    const siVisible = () => { if (document.visibilityState === 'visible') fn.current() }
    const reloj = setInterval(siVisible, cada)
    document.addEventListener('visibilitychange', siVisible)
    window.addEventListener('online', siVisible)
    return () => {
      clearInterval(reloj)
      document.removeEventListener('visibilitychange', siVisible)
      window.removeEventListener('online', siVisible)
    }
  }, [activo, cada])
}

export type Cambio = { asignacionId: string; general: string; detalle: string }
export type Dia = { asigs: any[]; mans: any[] }

/** Pasajeros con llave única (reservación; si no trae, nombre y teléfono) */
function porLlave(pasajeros: any[]) {
  const mapa = new Map<string, any>()
  const veces: Record<string, number> = {}
  for (const p of pasajeros || []) {
    const base = p.rsv || `${p.nombre}|${p.telefono}`
    veces[base] = (veces[base] || 0) + 1
    mapa.set(`${base}#${veces[base]}`, p)
  }
  return mapa
}
const pax = (p: any) => `${totalPax(p.pax) || p.pax || '?'} pax`

export function compararDia(antes: Dia, ahora: Dia): Cambio[] {
  const cambios: Cambio[] = []
  const agregar = (asignacionId: string, general: string, detalle = general) => cambios.push({ asignacionId, general, detalle })

  for (const a of ahora.asigs) {
    const previa = antes.asigs.find(x => x.id === a.id)
    if (!previa) { agregar(a.id, 'Te asignaron un servicio nuevo'); continue }
    if (previa.unidad_id !== a.unidad_id) agregar(a.id, `Cambió tu unidad: ahora es ${a.unidades?.nombre || 'por confirmar'}`)
    if ((previa.hora_inicio || '') !== (a.hora_inicio || '')) agregar(a.id, `Cambió la hora de inicio: ${a.hora_inicio || 'por confirmar'}`)
    if ((previa.lugar_inicio || '') !== (a.lugar_inicio || '')) agregar(a.id, `Cambió el lugar de inicio: ${a.lugar_inicio || 'por confirmar'}`)
    if ((previa.nota || '') !== (a.nota || '')) agregar(a.id, 'Cambiaron las notas de tu servicio')

    const G = 'Cambió tu lista de pasajeros'
    const v = porLlave(antes.mans.find(m => m.asignacion_id === a.id)?.pasajeros)
    const n = porLlave(ahora.mans.find(m => m.asignacion_id === a.id)?.pasajeros)
    if (!v.size && n.size) { agregar(a.id, 'Ya está tu lista de pasajeros'); continue }
    for (const [k, p] of n) {
      const o = v.get(k)
      if (!o) { agregar(a.id, G, `Se agregó ${p.nombre} (${pax(p)})`); continue }
      const que: string[] = []
      if ((o.pickup || '') !== (p.pickup || '')) que.push(`recolección ${p.pickup || 'por confirmar'}`)
      if ((o.hotel || '') !== (p.hotel || '')) que.push(`lugar: ${p.hotel || 'por confirmar'}`)
      if ((o.pax || '') !== (p.pax || '')) que.push(`ahora son ${pax(p)}`)
      if ((o.telefono || '') !== (p.telefono || '')) que.push('teléfono nuevo')
      if ((o.saldo || '') !== (p.saldo || '')) que.push('saldo actualizado')
      if (que.length) agregar(a.id, G, `${p.nombre}: ${que.join(', ')}`)
    }
    for (const [k, p] of v) if (!n.has(k)) agregar(a.id, G, `Ya no va ${p.nombre} (${pax(p)})`)
  }
  for (const a of antes.asigs) if (!ahora.asigs.some(x => x.id === a.id)) agregar(a.id, 'Te quitaron un servicio. Confirma con oficina')
  return cambios
}
