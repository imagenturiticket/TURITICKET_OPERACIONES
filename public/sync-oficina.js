// ============================================================
// Sincroniza los manifiestos de la app de oficina (turiticket-ops)
// con la app de Operaciones. Lo usa la tarea programada de las 10 pm:
//   const m = await import('/sync-oficina.js?v=' + Date.now())
//   await m.sincronizar(DATOS)
// DATOS = { fecha: 'AAAA-MM-DD', tours: [{ tour, tipo: 'tour'|'renta'|'transfer'|'otro',
//           unidad, operador, cliente, pasajeros: [{ rsv, nombre, hotel, telefono, pickup, pax, saldo }] }] }
// Reglas (Zeus, 25 dic 2026):
//  - Cada tour se pega a la asignación de Operaciones de esa fecha (por destino, unidad u operador).
//  - Si en oficina falta unidad u operador, se usa lo de Operaciones y se avisa.
//  - Si oficina y Operaciones dicen cosas distintas, se avisa para que Zeus decida.
//  - Si no hay asignación en Operaciones, se guarda sin ligar y se avisa.
// ============================================================
const U = 'https://iyxhxlelpvsbasbcdxtb.supabase.co'
const K = 'sb_publishable_babADgwcweSzJDLcRTf-_g_5Piwwicc'
const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' }

// Nombre completo en oficina -> nombre corto en Operaciones
export const ALIAS = {
  'jose maria mora garcia': 'Chema',
  'herverth esteban perea palagot': 'Hervert',
  'rafael martinez martinez': 'Rafa',
}
const norm = t => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

export function mismoOperador(corto, completo) {
  if (!corto || !completo) return false
  const c = norm(completo), k = norm(corto)
  if (ALIAS[c] && norm(ALIAS[c]) === k) return true
  const primero = c.split(' ')[0]
  return primero === k || primero.startsWith(k) || k.startsWith(primero)
}
const mismaUnidad = (a, b) => !!a && !!b && norm(a) === norm(b)

async function api(ruta, op = {}) {
  const r = await fetch(U + '/rest/v1/' + ruta, { ...op, headers: { ...H, ...(op.headers || {}) } })
  if (!r.ok) throw new Error(ruta + ': ' + r.status + ' ' + (await r.text()))
  return r.status === 204 || r.status === 201 ? null : r.json()
}

export async function sincronizar(DATOS) {
  const { fecha, tours } = DATOS
  const asigs = await api(`asignaciones?select=id,tipo,destino,unidad_id,operador_id,operadores(nombre),unidades(nombre)&fecha=eq.${fecha}`)
  const usadas = new Set()
  const reporte = []
  const filas = []

  for (const t of tours) {
    const tipo = norm(t.tipo || 'tour')
    const nt = norm(t.tour)
    const libres = asigs.filter(a => !usadas.has(a.id))
    // 1) mismo destino (CATEMACO en "Tour Catemaco y los Tuxtlas"), 2) misma unidad, 3) mismo operador
    let cand = libres.filter(a => a.destino && nt.includes(norm(a.destino).split(' ')[0]))
    if (cand.length > 1 && t.unidad) cand = cand.filter(a => mismaUnidad(a.unidades?.nombre, t.unidad)).concat(cand)
    if (!cand.length && t.unidad) cand = libres.filter(a => mismaUnidad(a.unidades?.nombre, t.unidad) && (tipo !== 'tour' || a.tipo === 'tour' || !a.destino))
    if (!cand.length && t.operador) cand = libres.filter(a => mismoOperador(a.operadores?.nombre, t.operador))
    if (!cand.length && tipo === 'renta') cand = libres.filter(a => a.tipo === 'renta')
    const a = cand[0] || null
    if (a) usadas.add(a.id)

    let estado = 'ok', detalle = ''
    if (!a) { estado = 'sin_asignacion'; detalle = 'No hay asignación en Operaciones para este servicio' }
    else {
      const difs = []
      const faltan = []
      if (!t.unidad) faltan.push('unidad'); else if (!mismaUnidad(a.unidades?.nombre, t.unidad)) difs.push(`unidad: oficina ${t.unidad} / Operaciones ${a.unidades?.nombre || '—'}`)
      if (!t.operador) faltan.push('operador'); else if (!mismoOperador(a.operadores?.nombre, t.operador)) difs.push(`operador: oficina ${t.operador} / Operaciones ${a.operadores?.nombre || '—'}`)
      if (difs.length) { estado = 'diferente'; detalle = difs.join(' · ') }
      else if (faltan.length) { estado = 'oficina_incompleta'; detalle = `En oficina falta ${faltan.join(' y ')}; se usa ${a.unidades?.nombre || '—'} · ${a.operadores?.nombre || '—'} de Operaciones` }
    }
    reporte.push({ servicio: t.tour, estado, detalle, operaciones: a ? `${a.unidades?.nombre || '—'} · ${a.operadores?.nombre || '—'}` : '—', oficina: `${t.unidad || 'sin unidad'} · ${t.operador || 'sin operador'}`, pasajeros: (t.pasajeros || []).length })
    filas.push({
      asignacion_id: a ? a.id : null, fecha, tour: t.tour,
      unidad_texto: t.unidad || '', operador_texto: t.operador || '',
      pasajeros: (t.pasajeros || []).map(p => ({ nombre: p.nombre || '', hotel: p.hotel || '', telefono: p.telefono || '', pickup: p.pickup || '', pax: p.pax || '', saldo: p.saldo || '', rsv: p.rsv || '' })),
      archivo: 'oficina:' + JSON.stringify({ estado, detalle, cliente: t.cliente || '', tipo: t.tipo || 'tour' }),
    })
  }

  // Se reemplaza lo que oficina había mandado antes para esa fecha
  await api(`manifiestos?fecha=eq.${fecha}&archivo=like.oficina*`, { method: 'DELETE' })
  const ids = filas.map(f => f.asignacion_id).filter(Boolean)
  if (ids.length) await api(`manifiestos?asignacion_id=in.(${ids.join(',')})`, { method: 'DELETE' })
  if (filas.length) await api('manifiestos', { method: 'POST', body: JSON.stringify(filas), headers: { Prefer: 'return=minimal' } })

  // Asignaciones de Operaciones de esa fecha que no tienen nada en oficina (tours y rentas)
  const sinOficina = asigs.filter(a => !usadas.has(a.id) && (a.tipo === 'tour' || a.tipo === 'renta'))
    .map(a => `${a.unidades?.nombre || '—'} · ${a.operadores?.nombre || '—'} · ${a.tipo} ${a.destino || ''}`.trim())
  return { fecha, servicios: reporte, sinOficina }
}
