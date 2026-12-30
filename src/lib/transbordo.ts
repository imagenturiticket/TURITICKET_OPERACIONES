// ============================================================
// TOUR EN 2 CAMIONETAS: TRANSBORDO DE PASAJEROS
// Cuando un mismo tour sale en dos camionetas, una ("recoge")
// pasa por algunos pasajeros de la otra ("entrega_a") y se los
// entrega en un hotel céntrico. Los pasajeros vienen en el
// manifiesto de la camioneta donde van a viajar.
// ============================================================
import type { Pasajero } from './manifiesto'

export type Transbordo = {
  id: string; fecha: string; recoge_id: string; entrega_a_id: string
  hotel: string; hora: string; pasajeros: string[]; entregado_at: string | null
}

const norm = (t?: string | null) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** Clave fija de un pasajero (no cambia cuando se vuelve a cargar el manifiesto) */
export function clavePasajero(p: Partial<Pasajero> & { rsv?: string }) {
  return (p.rsv || '').trim() || norm(p.nombre)
}

/** Otras asignaciones del mismo tour (mismo día y destino) */
export function companeros(a: any, delDia: any[]) {
  if ((a?.tipo || '').toLowerCase() !== 'tour' || !a?.destino) return []
  const d = norm(a.destino)
  return delDia.filter(x => x.id !== a.id && (x.tipo || '').toLowerCase() === 'tour' && norm(x.destino) === d && (!a.fecha || !x.fecha || x.fecha === a.fecha))
}

/** "7:40" / "07:40" -> "7:40 a. m." */
export function horaBonita(h?: string | null) {
  const m = (h || '').match(/^(\d{1,2}):(\d{2})/)
  if (!m) return h || ''
  const hh = +m[1]
  return `${hh % 12 === 0 ? 12 : hh % 12}:${m[2]} ${hh < 12 ? 'a. m.' : 'p. m.'}`
}
