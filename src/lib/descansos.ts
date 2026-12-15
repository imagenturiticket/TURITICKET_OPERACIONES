// Saldo de descansos de los operadores de planta.
// Regla: 2 descansos por quincena (1–15 y 16–fin de mes).
//  - Si en una quincena descansó menos, se le debe la reposición.
//  - Si descansó de más, ese descanso extra se acumula y cubre una
//    quincena futura en la que descanse menos.
// Los saldos se acumulan quincena tras quincena (primero lo más viejo).

const MESES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']
export const DESCANSOS_POR_QUINCENA = 2
// Desde aquí se lleva la cuenta de descansos (decisión de Zeus, dic 2026)
export const DESCANSOS_DESDE = '2026-12-01'

export type ClaseDia = 'trabajo' | 'descanso' | 'neutral'

// Días que no cuentan ni como trabajo ni como descanso
const NEUTRALES = ['vacacion', 'falta', 'pidio dia', 'pidió día', 'permiso']

export function claseDeRegistros(registros: any[]): ClaseDia {
  if (registros.length === 0) return 'descanso'
  const d = (r: any) => (r.destino || '').toLowerCase()
  const trabajo = registros.filter(r => !d(r).includes('descanso') && !NEUTRALES.some(x => d(r).includes(x)))
  if (trabajo.length) return 'trabajo'
  if (registros.some(r => d(r).includes('descanso'))) return 'descanso'
  return 'neutral'
}

export function fechaCorta(f: string) {
  const [, m, d] = f.split('-').map(Number)
  return `${d} ${MESES[m - 1]}`
}

function addDias(f: string, n: number) {
  const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n)
  return d.toISOString().split('T')[0]
}

export function inicioQuincena(f: string) {
  return f.slice(0, 8) + (Number(f.slice(8, 10)) <= 15 ? '01' : '16')
}

function finQuincena(inicio: string) {
  if (inicio.endsWith('-01')) return inicio.slice(0, 8) + '15'
  const [y, m] = inicio.split('-').map(Number)
  return `${inicio.slice(0, 8)}${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
}

function etiquetaQuincena(inicio: string, fin: string) {
  const [y, m] = inicio.split('-').map(Number)
  return `${Number(inicio.slice(8))}–${Number(fin.slice(8))} ${MESES[m - 1]}${y !== new Date().getFullYear() ? ' ' + y : ''}`
}

export interface Quincena {
  inicio: string
  fin: string
  etiqueta: string
  enCurso: boolean
  descansos: string[]     // fechas en que descansó
  requeridos: number
  movimientos: string[]   // qué pasó con el saldo en esta quincena
}

export interface SaldoDescansos {
  quincenas: Quincena[]
  debe: string[]          // quincenas de las que se le debe un descanso (una entrada por descanso)
  deMas: string[]         // fechas de descansos de más que tiene a favor la empresa
}

export function calcularDescansos(registros: any[], desde: string, hoy: string): SaldoDescansos {
  if (desde < DESCANSOS_DESDE) desde = DESCANSOS_DESDE
  const porFecha = new Map<string, any[]>()
  for (const r of registros) {
    if (!porFecha.has(r.fecha)) porFecha.set(r.fecha, [])
    porFecha.get(r.fecha)!.push(r)
  }
  const debe: string[] = []
  const deMas: string[] = []
  const quincenas: Quincena[] = []

  for (let ini = inicioQuincena(desde); ini <= hoy; ini = addDias(finQuincena(ini), 1)) {
    const fin = finQuincena(ini)
    // La quincena se cierra cuando ya se contó su último día
    const enCurso = fin > hoy
    const descansos: string[] = []
    let neutrales = 0, total = 0
    for (let f = ini; f <= fin && f <= hoy; f = addDias(f, 1)) {
      if (f < desde) continue
      total++
      const c = claseDeRegistros(porFecha.get(f) || [])
      if (c === 'descanso') descansos.push(f)
      if (c === 'neutral') neutrales++
    }
    // Si estuvo de vacaciones / permiso buena parte de la quincena, se piden menos descansos
    const dias = Number(fin.slice(8)) - Number(ini.slice(8)) + 1
    const requeridos = neutrales >= dias - 1 ? 0 : neutrales >= Math.ceil(dias / 2) ? 1 : DESCANSOS_POR_QUINCENA
    const q: Quincena = { inicio: ini, fin, etiqueta: etiquetaQuincena(ini, fin), enCurso, descansos, requeridos, movimientos: [] }
    quincenas.push(q)
    if (enCurso || total === 0) continue

    const dif = descansos.length - requeridos
    if (dif < 0) {
      for (let k = 0; k < -dif; k++) {
        const extra = deMas.shift()
        if (extra) q.movimientos.push(`Le faltó 1 descanso; se cubre con el descanso de más del ${fechaCorta(extra)}`)
        else { debe.push(q.etiqueta); q.movimientos.push('Le faltó 1 descanso: se le debe la reposición') }
      }
    } else if (dif > 0) {
      for (const f of descansos.slice(requeridos)) {
        const pendiente = debe.shift()
        if (pendiente) q.movimientos.push(`El ${fechaCorta(f)} se le repuso el descanso que se le debía de la quincena ${pendiente}`)
        else { deMas.push(f); q.movimientos.push(`Descanso de más el ${fechaCorta(f)}`) }
      }
    }
  }
  return { quincenas, debe, deMas }
}
