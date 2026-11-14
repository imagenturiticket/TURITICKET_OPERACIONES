// Recomienda operadores para una asignación según:
//  - si ese día está de descanso / vacaciones / falta
//  - cuántos días lleva seguidos sin descansar y sus descansos en la quincena
//  - si ayer hizo el mismo tour (para no repetir destino)
//  - si ayer terminó una renta de madrugada (de 12:00 a. m. en adelante):
//    en ese caso no se recomienda para tour y hay que autorizarlo.
import { aMinutos, formatoHora } from './mensajeOperador'

export const FIJOS = ['Rafa', 'Chema', 'Hector', 'Hervert', 'Alfonso']

const NO_TRABAJA = ['descanso', 'vacacion', 'falta', 'pidio dia', 'pidió día']

export type Nivel = 'recomendado' | 'ok' | 'evitar' | 'no_disponible'

export interface Recomendacion {
  operador_id: string
  nombre: string
  nivel: Nivel
  puntos: number
  razones: string[]
  // Texto del motivo cuando se necesita autorizar (renta de madrugada).
  autorizar?: string
}

export function addDias(fecha: string, n: number) {
  const d = new Date(fecha + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return d.toISOString().split('T')[0]
}

function esNoTrabaja(a: any) {
  const d = (a.destino || '').toLowerCase()
  return NO_TRABAJA.some(x => d.includes(x))
}

function etiquetaNoTrabaja(a: any) {
  const d = (a.destino || '').toLowerCase()
  if (d.includes('vacacion')) return 'de vacaciones'
  if (d.includes('falta')) return 'con falta registrada'
  if (d.includes('pidi')) return 'pidió el día'
  return 'de descanso'
}

// Una renta "de madrugada" es la que terminó entre las 12:00 a. m. y las 6:00 a. m.
function terminoDeMadrugada(a: any) {
  const fin = aMinutos(a.hora_fin)
  if (fin === null) return null
  return fin < 6 * 60 ? fin : null
}

export function recomendar(params: {
  operadores: any[]
  historial: any[]          // asignaciones de ~16 días antes hasta la fecha
  fecha: string
  tipo: string
  destino?: string | null
  excluirId?: string        // la propia asignación, si ya está guardada
}): Recomendacion[] {
  const { operadores, historial, fecha, tipo, destino, excluirId } = params
  const ayer = addDias(fecha, -1)
  const dia = Number(fecha.slice(8, 10))
  const inicioQuincena = fecha.slice(0, 8) + (dia <= 15 ? '01' : '16')

  const res = operadores.map((op: any): Recomendacion => {
    const fijo = FIJOS.includes(op.nombre)
    const propias = historial.filter(a => a.operador_id === op.id && a.id !== excluirId)
    const delDia = (f: string) => propias.filter(a => a.fecha === f)
    const trabajo = (f: string) => delDia(f).filter(a => !esNoTrabaja(a))
    const razones: string[] = []
    let puntos = fijo ? 100 : 60
    let nivel: Nivel = 'ok'
    let autorizar: string | undefined
    let repite = false

    // ── Ese mismo día ──
    const hoy = delDia(fecha)
    const ausente = hoy.find(esNoTrabaja)
    if (ausente) {
      return { operador_id: op.id, nombre: op.nombre, nivel: 'no_disponible', puntos: -1000, razones: [`Está ${etiquetaNoTrabaja(ausente)}`] }
    }
    const ocupados = trabajo(fecha)
    if (ocupados.length) {
      puntos -= 40
      razones.push(`Ya tiene ${ocupados.map(a => a.tipo === 'tour' ? `tour ${a.destino || ''}`.trim() : a.tipo).join(' y ')} ese día`)
    }

    // ── Días seguidos sin descanso (solo fijos: día vacío = descanso) ──
    if (fijo) {
      let seguidos = 0
      let f = ayer
      while (seguidos < 20 && trabajo(f).length > 0) { seguidos++; f = addDias(f, -1) }
      if (seguidos >= 6) { puntos -= 30 + (seguidos - 6) * 5; razones.unshift(`Lleva ${seguidos} días seguidos sin descanso`) }
      else if (seguidos >= 4) { puntos -= 10; razones.push(`Lleva ${seguidos} días seguidos`) }
      else if (seguidos === 0) { puntos += 5; razones.push('Ayer descansó') }

      // Descansos que lleva en la quincena (hasta ayer)
      let descansos = 0
      for (let g = inicioQuincena; g < fecha; g = addDias(g, 1)) {
        if (trabajo(g).length === 0) descansos++
      }
      razones.push(`${descansos} descanso${descansos === 1 ? '' : 's'} en la quincena`)
      if (descansos === 0 && fecha.slice(8) !== '01' && fecha.slice(8) !== '16') puntos -= 8
    } else {
      razones.push('Operador de respaldo')
    }

    // ── Lo que hizo ayer ──
    const deAyer = trabajo(ayer)
    if (tipo === 'tour' && destino) {
      const mismo = deAyer.find(a => a.tipo === 'tour' && (a.destino || '').toUpperCase() === destino.toUpperCase())
      if (mismo) { puntos -= 35; razones.unshift(`Ayer también fue a ${destino}`); repite = true }
    }
    const tourAyer = deAyer.find(a => a.tipo === 'tour')
    if (tourAyer && !(destino && (tourAyer.destino || '').toUpperCase() === destino.toUpperCase())) {
      razones.push(`Ayer: tour ${tourAyer.destino || ''}`.trim())
    }

    for (const r of deAyer.filter(a => a.tipo === 'renta')) {
      const fin = terminoDeMadrugada(r)
      if (fin !== null) {
        const txt = `Ayer terminó una renta a las ${formatoHora(fin)}`
        razones.unshift(txt)
        if (tipo === 'tour') { puntos -= 60; autorizar = txt }
        else puntos -= 15
      } else if (!r.hora_fin) {
        razones.push('Ayer tuvo renta (sin hora de término capturada)')
      }
    }

    if (autorizar || repite) nivel = 'evitar'
    else if (puntos >= 95) nivel = 'recomendado'
    else if (puntos < 60) nivel = 'evitar'
    return { operador_id: op.id, nombre: op.nombre, nivel, puntos, razones, autorizar }
  })

  return res.sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre))
}

export const ICONO_NIVEL: Record<Nivel, string> = {
  recomendado: '⭐',
  ok: '✅',
  evitar: '⚠️',
  no_disponible: '⛔',
}
