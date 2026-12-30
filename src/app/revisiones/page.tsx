'use client'
// ============================================================
// REVISIONES DE UNIDADES (administración)
// Lo que mandan los operadores desde /operador: fotos, niveles,
// gasolina, kilometraje y notas de voz. Arriba, las alertas del día.
// Abajo, los accesos (PIN) de cada operador.
// ============================================================
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { ordenarOperadores } from '@/lib/operadores'
import { FOTOS, FOTO_NIVEL, textoNivel, alertaNivel, hoyLocal, huellaPin, urlArchivo } from '@/lib/revision'

const colorAlerta = { ok: 'bg-green-100 text-green-700', amarillo: 'bg-yellow-100 text-yellow-700', rojo: 'bg-red-100 text-red-700' }
const colorNivel = (v?: string) => colorAlerta[alertaNivel(v)]

function sumarDias(f: string, n: number) {
  const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return hoyLocal(d)
}
function hora(ts: string) {
  return new Date(ts).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
}

export default function Revisiones() {
  const [supabase] = useState(() => createClient())
  const [fecha, setFecha] = useState(hoyLocal())
  const [revs, setRevs] = useState<any[]>([])
  const [asigs, setAsigs] = useState<any[]>([])
  const [ops, setOps] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [foto, setFoto] = useState<null | { url: string; titulo: string }>(null)
  const [anteriores, setAnteriores] = useState<Record<string, any>>({})
  const [mans, setMans] = useState<any[]>([])

  async function cargar() {
    setCargando(true); setError('')
    const [r, a, o] = await Promise.all([
      supabase.from('revisiones_unidad').select('*, operadores(nombre), unidades(nombre)').eq('fecha', fecha).order('created_at'),
      supabase.from('asignaciones').select('id, tipo, destino, nota, hora_inicio, operador_id, unidad_id, operadores(nombre), unidades(nombre)').eq('fecha', fecha).order('hora_inicio'),
      supabase.from('operadores').select('id, nombre, activo, pin_hash').eq('activo', true),
    ])
    if (r.error) setError(r.error.message.includes('revisiones_unidad')
      ? 'Falta correr el SQL de revisiones en Supabase (sql/2026-12-21_revisiones_operadores.sql).'
      : 'No se pudieron cargar las revisiones: ' + r.error.message)
    setRevs(r.data || []); setAsigs(a.data || []); setOps(ordenarOperadores(o.data || []))
    setAnteriores({})
    const m = await supabase.from('manifiestos').select('asignacion_id, tour').eq('fecha', fecha)
    setMans(m.data || [])
    setCargando(false)
  }
  useEffect(() => { cargar() }, [fecha]) // eslint-disable-line react-hooks/exhaustive-deps

  async function verAnterior(rev: any) {
    if (anteriores[rev.id]) { setAnteriores(a => { const c = { ...a }; delete c[rev.id]; return c }); return }
    const { data } = await supabase.from('revisiones_unidad').select('*, operadores(nombre)')
      .eq('unidad_id', rev.unidad_id).eq('omitida', false).lt('created_at', rev.created_at)
      .order('created_at', { ascending: false }).limit(1)
    setAnteriores(a => ({ ...a, [rev.id]: data?.[0] || 'ninguna' }))
  }

  // ---------- Alertas ----------
  const alertas: { tipo: string; texto: string }[] = []
  for (const r of revs) {
    const quien = `${r.operadores?.nombre || '¿?'} · ${r.unidades?.nombre || '¿?'}`
    if (r.omitida) alertas.push({ tipo: 'gris', texto: `${quien}: entró sin revisión de ${r.momento} (“${r.motivo_omision}”)` })
    if (r.todo_bien === false) alertas.push({ tipo: 'rojo', texto: `${quien}: reportó algo en la unidad al ${r.momento === 'salida' ? 'salir' : 'regresar'}${r.audio ? ' (nota de voz)' : ''}${r.nota ? `: “${r.nota}”` : ''}` })
    for (const campo of ['aceite', 'anticongelante']) {
      const a = alertaNivel(r[campo])
      if (a !== 'ok') alertas.push({ tipo: a, texto: `${quien}: ${campo} en ${textoNivel(r[campo]).toLowerCase()}` })
    }
    if (alertaNivel(r.gasolina) !== 'ok') alertas.push({ tipo: alertaNivel(r.gasolina), texto: `${quien}: gasolina en ${textoNivel(r.gasolina).toLowerCase()}` })
  }
  const esPasadoOHoy = fecha <= hoyLocal()
  if (esPasadoOHoy) {
    const vistos = new Set<string>()
    for (const a of asigs) {
      if (!a.unidad_id || !a.operador_id) continue
      const k = a.operador_id + a.unidad_id
      if (vistos.has(k)) continue
      vistos.add(k)
      const tiene = revs.some(r => r.momento === 'salida' && r.operador_id === a.operador_id && r.unidad_id === a.unidad_id)
      if (!tiene) alertas.push({ tipo: 'gris', texto: `${a.operadores?.nombre || '¿?'} · ${a.unidades?.nombre || '¿?'}: sin revisión de salida todavía` })
    }
  }
  const estiloAlerta: Record<string, string> = { rojo: 'border-red-200 bg-red-50', amarillo: 'border-yellow-200 bg-yellow-50', gris: 'border-[#D5DCE6] bg-white' }

  // ---------- Un recuadro por servicio (tour y unidad) ----------
  const servicios: any[] = []
  for (const a of asigs) {
    if (!a.unidad_id || !a.operador_id) continue
    const k = a.operador_id + a.unidad_id
    let sv = servicios.find(x => x.k === k)
    if (!sv) { sv = { k, asigs: [], unidad: a.unidades?.nombre || '—', operador: a.operadores?.nombre || '—', operador_id: a.operador_id, unidad_id: a.unidad_id }; servicios.push(sv) }
    sv.asigs.push(a)
  }
  // Revisiones de operadores que no tienen asignación ese día
  for (const r of revs) {
    const k = r.operador_id + r.unidad_id
    if (!servicios.find(x => x.k === k)) servicios.push({ k, asigs: [], unidad: r.unidades?.nombre || '—', operador: r.operadores?.nombre || '—', operador_id: r.operador_id, unidad_id: r.unidad_id })
  }
  const nombreServicio = (a: any) => {
    const man = mans.find(m => m.asignacion_id === a.id)
    if (man?.tour) return man.tour
    const t = (a.tipo || '').toLowerCase()
    const d = (a.destino || '').toLowerCase().replace(/(^|\s)(\S)/g, (_: string, e: string, l: string) => e + l.toUpperCase())
    if (t === 'tour') return `Tour ${d}`.trim()
    if (t === 'renta') { const c = (a.nota || '').match(/Cliente:([^|]*)/i); return c ? `Renta · ${c[1].trim()}` : 'Renta' }
    if (t === 'local') return 'Servicios locales'
    if (t === 'oficina') return 'Oficina'
    return d || a.tipo || 'Servicio'
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#14213D] p-4 md:p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="text-2xl font-semibold">Revisiones de unidades</h1>
            <p className="text-[#6B7A90] text-sm">Fotos, niveles y kilometraje que mandan los operadores desde su app</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setFecha(sumarDias(fecha, -1))} className="bg-[#F1F4F8] hover:bg-[#E3E8EF] px-3 py-2 rounded-lg">‹</button>
            <input type="date" value={fecha} onChange={e => e.target.value && setFecha(e.target.value)}
              className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm" />
            <button onClick={() => setFecha(sumarDias(fecha, 1))} className="bg-[#F1F4F8] hover:bg-[#E3E8EF] px-3 py-2 rounded-lg">›</button>
            <button onClick={() => setFecha(hoyLocal())} className="bg-[#F1F4F8] hover:bg-[#E3E8EF] px-3 py-2 rounded-lg text-sm">Hoy</button>
          </div>
        </div>

        {error && <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 mb-6">{error}</div>}
        {cargando && <p className="text-[#6B7A90]">Cargando…</p>}

        {!cargando && (
          <div className="mb-8">
            <h2 className="text-lg font-semibold mb-3">Alertas del día {alertas.length ? `(${alertas.length})` : ''}</h2>
            {!alertas.length && <p className="text-[#8592A6] text-sm">Sin alertas.</p>}
            <div className="space-y-2">
              {alertas.map((a, i) => <div key={i} className={`border rounded-lg px-4 py-2 text-sm ${estiloAlerta[a.tipo]}`}>{a.texto}</div>)}
            </div>
          </div>
        )}

        {!cargando && !servicios.length && !error && <p className="text-[#8592A6] mb-8">No hay servicios ni revisiones este día.</p>}

        <div className="space-y-5 mb-10">
          {servicios.map(sv => {
            const salida = revs.find(r => r.momento === 'salida' && r.operador_id === sv.operador_id && r.unidad_id === sv.unidad_id)
            const regreso = revs.find(r => r.momento === 'regreso' && r.operador_id === sv.operador_id && r.unidad_id === sv.unidad_id)
            const estado = regreso ? { t: 'Unidad entregada', c: 'bg-green-100 text-green-800' }
              : salida ? { t: 'En servicio', c: 'bg-blue-100 text-blue-800' }
              : { t: 'Sin revisión de salida', c: 'bg-amber-100 text-amber-800' }
            const recorridos = salida?.kilometraje && regreso?.kilometraje ? regreso.kilometraje - salida.kilometraje : null
            return (
              <section key={sv.k} className="bg-white border border-[#D5DCE6] rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(16,24,40,.05)]">
                {/* Encabezado: tour y unidad */}
                <header className="px-5 py-4 bg-[#F7F9FB] border-b border-[#E3E8EF] flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="min-w-0 mr-auto">
                    <p className="text-lg font-bold leading-tight">{sv.asigs.length ? [...new Set(sv.asigs.map(nombreServicio))].join(' + ') : 'Sin servicio asignado'}</p>
                    <p className="flex flex-wrap items-center gap-2 mt-1.5">
                      <span className="text-sm font-bold text-white bg-[#1F3F66] rounded-md px-2.5 py-0.5">{sv.unidad}</span>
                      <span className="text-sm font-medium text-[#4A5A70]">{sv.operador}</span>
                    </p>
                  </div>
                  {recorridos !== null && <span className="text-sm text-[#4A5A70]">Recorrió <b className="text-[#14213D]">{recorridos.toLocaleString('es-MX')} km</b></span>}
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${estado.c}`}>{estado.t}</span>
                </header>

                <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E3E8EF]">
                  {[['salida', salida], ['regreso', regreso]].map(([momento, r]: any) => (
                    <div key={momento} className="p-5">
                      <div className="flex items-center gap-2 mb-3">
                        <span className={`text-xs font-bold uppercase tracking-wide ${momento === 'salida' ? 'text-green-700' : 'text-blue-700'}`}>{momento === 'salida' ? 'Salida' : 'Regreso'}</span>
                        {r && <span className="text-sm text-[#6B7A90]">{hora(r.created_at)}</span>}
                      </div>
                      {!r && <p className="text-sm text-[#8592A6]">{momento === 'salida' ? 'Todavía no hace la revisión de salida.' : 'Todavía no entrega la unidad.'}</p>}
                      {r?.omitida && <p className="text-sm rounded-lg bg-[#F1F4F8] px-3 py-2">Entró sin revisión: <b>{r.motivo_omision}</b></p>}
                      {r && !r.omitida && (
                        <>
                          <div className={`grid ${momento === 'salida' ? 'grid-cols-3 sm:grid-cols-5' : 'grid-cols-2'} gap-2`}>
                            <Dato titulo="Kilometraje" valor={r.kilometraje ? Number(r.kilometraje).toLocaleString('es-MX') : '—'} />
                            {momento === 'salida' && <Dato titulo="Aceite" valor={textoNivel(r.aceite)} nivel={r.aceite} foto={urlArchivo(supabase, r.fotos?.[FOTO_NIVEL.aceite])} onFoto={setFoto} />}
                            {momento === 'salida' && <Dato titulo="Anticongelante" valor={textoNivel(r.anticongelante)} nivel={r.anticongelante} foto={urlArchivo(supabase, r.fotos?.[FOTO_NIVEL.anticongelante])} onFoto={setFoto} />}
                            {momento === 'salida' && <Dato titulo="Gasolina" valor={textoNivel(r.gasolina)} nivel={r.gasolina} foto={urlArchivo(supabase, r.fotos?.[FOTO_NIVEL.gasolina])} onFoto={setFoto} />}
                            <Dato titulo="Unidad" valor={r.todo_bien === false ? 'Reportó algo' : 'Todo bien'} alerta={r.todo_bien === false} />
                          </div>
                          {(r.audio || r.nota) && (
                            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
                              {r.audio && <audio controls src={urlArchivo(supabase, r.audio)} className="w-full" />}
                              {r.nota && <p className="text-sm text-red-900 mt-1">{r.nota}</p>}
                            </div>
                          )}
                          <div className="mt-3"><FilaFotos supabase={supabase} fotos={r.fotos} onAbrir={setFoto} /></div>
                          <button onClick={() => verAnterior(r)} className="mt-2 text-sm text-[#1F3F66] hover:text-[#183252]">
                            {anteriores[r.id] ? 'Ocultar revisión anterior' : '↔ Comparar con la revisión anterior'}
                          </button>
                          {anteriores[r.id] === 'ninguna' && <p className="text-[#8592A6] text-sm mt-1">No hay revisión anterior de esta unidad.</p>}
                          {anteriores[r.id] && anteriores[r.id] !== 'ninguna' && (
                            <div className="mt-2 border-t border-[#E3E8EF] pt-2">
                              <p className="text-xs text-[#6B7A90] mb-2">
                                Anterior: {anteriores[r.id].momento} de {anteriores[r.id].operadores?.nombre} · {new Date(anteriores[r.id].created_at).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                {anteriores[r.id].kilometraje ? ` · ${Number(anteriores[r.id].kilometraje).toLocaleString('es-MX')} km` : ''}
                              </p>
                              <FilaFotos supabase={supabase} fotos={anteriores[r.id].fotos} onAbrir={setFoto} />
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )
          })}
        </div>

        <Accesos supabase={supabase} ops={ops} onCambio={cargar} />
      </div>

      {foto && (
        <div className="fixed inset-0 bg-black/90 z-50 flex flex-col items-center justify-center p-4" onClick={() => setFoto(null)}>
          <p className="text-[#14213D] mb-3">{foto.titulo}</p>
          <img src={foto.url} alt={foto.titulo} className="max-h-[85vh] max-w-full rounded-lg" />
          <p className="text-[#6B7A90] text-sm mt-3">Toca para cerrar</p>
        </div>
      )}
    </div>
  )
}

function Dato({ titulo, valor, nivel, alerta, foto, onFoto }: { titulo: string; valor: string; nivel?: string; alerta?: boolean; foto?: string | null; onFoto?: (f: { url: string; titulo: string }) => void }) {
  const a = alerta ? 'rojo' : nivel ? alertaNivel(nivel) : 'ok'
  const c = a === 'rojo' ? 'border-red-200 bg-red-50 text-red-800' : a === 'amarillo' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-[#E3E8EF] bg-[#F7F9FB] text-[#14213D]'
  return (
    <div className={`rounded-lg border px-3 py-2 ${c}`}>
      <p className="text-[11px] text-[#6B7A90] leading-none mb-1">{titulo}</p>
      <p className="text-base font-bold leading-tight">{valor}</p>
      {foto && (
        <img src={foto} alt={titulo} loading="lazy" onClick={() => onFoto?.({ url: foto, titulo: `${titulo}: ${valor}` })}
          onError={e => { e.currentTarget.style.display = 'none' }}
          className="mt-2 w-full aspect-[4/3] object-cover rounded-md cursor-zoom-in bg-[#F1F4F8]" />
      )}
    </div>
  )
}

function FilaFotos({ supabase, fotos, onAbrir }: { supabase: any; fotos: any; onAbrir: (f: { url: string; titulo: string }) => void }) {
  return (
    <div className="grid grid-cols-5 gap-2">
      {FOTOS.map(f => {
        const url = urlArchivo(supabase, fotos?.[f.clave])
        return (
          <div key={f.clave}>
            {url
              ? <img src={url} alt={f.titulo} loading="lazy" onClick={() => onAbrir({ url, titulo: f.titulo })}
                  onError={e => { const el = e.currentTarget; el.onerror = null; el.style.display = 'none'; el.insertAdjacentHTML('afterend', '<div class="w-full aspect-[4/3] rounded-lg bg-[#F1F4F8] flex items-center justify-center text-center text-[#8592A6] text-[11px] px-1">Borrada (más de 75 días)</div>') }}
                  className="w-full aspect-[4/3] object-cover rounded-lg cursor-zoom-in bg-[#F1F4F8]" />
              : <div className="w-full aspect-[4/3] rounded-lg bg-[#F1F4F8] flex items-center justify-center text-[#9AA7B8] text-xs">Sin foto</div>}
            <p className="text-[11px] text-[#6B7A90] mt-1 text-center">{f.titulo.charAt(0) + f.titulo.slice(1).toLowerCase()}</p>
          </div>
        )
      })}
    </div>
  )
}

// ---------- Accesos de operadores (PIN) ----------
function Accesos({ supabase, ops, onCambio }: { supabase: any; ops: any[]; onCambio: () => void }) {
  const [editando, setEditando] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const [aviso, setAviso] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [link, setLink] = useState('/operador')
  useEffect(() => { setLink(`${window.location.origin}/operador`) }, [])

  async function guardarPin(o: any) {
    if (!/^\d{4}$/.test(pin)) { setAviso('El PIN debe ser de 4 números'); return }
    const { error } = await supabase.from('operadores').update({ pin_hash: await huellaPin(o.id, pin) }).eq('id', o.id)
    if (error) { setAviso('No se guardó: ' + (error.message.includes('pin_hash') ? 'falta correr el SQL de revisiones en Supabase' : error.message)); return }
    setAviso(`✅ PIN de ${o.nombre}: ${pin}. Díselo en persona; aquí ya no se vuelve a mostrar.`)
    setEditando(null); setPin(''); onCambio()
  }
  async function quitar(o: any) {
    await supabase.from('operadores').update({ pin_hash: null }).eq('id', o.id)
    setAviso(`Se quitó el acceso de ${o.nombre}.`); onCambio()
  }
  function pinAlAzar() { setPin(String(Math.floor(1000 + Math.random() * 9000))) }

  return (
    <div className="mt-12 bg-white border border-[#E3E8EF] rounded-xl p-5">
      <h2 className="text-lg font-semibold">Accesos de operadores</h2>
      <p className="text-[#6B7A90] text-sm mb-3">
        Los operadores entran en <span className="text-[#14213D] font-mono">{link}</span> tocando su nombre y poniendo su PIN.
        En Chrome de su celular: menú ⋮ → <b>Agregar a pantalla principal</b>.
      </p>
      <button onClick={async () => { try { await navigator.clipboard.writeText(link); setCopiado(true); setTimeout(() => setCopiado(false), 2000) } catch {} }}
        className="bg-[#F1F4F8] hover:bg-[#E3E8EF] px-3 py-1.5 rounded-lg text-sm mb-4">{copiado ? '✅ Copiado' : '📋 Copiar link'}</button>
      {aviso && <p className="text-sm bg-[#F5F7FA] border border-[#D5DCE6] rounded-lg px-3 py-2 mb-3">{aviso}</p>}
      <div className="divide-y divide-[#EEF1F5]">
        {ops.map(o => (
          <div key={o.id} className="flex flex-wrap items-center gap-3 py-2">
            <span className="w-28 font-medium">{o.nombre}</span>
            <span className={`text-xs px-2 py-0.5 rounded-full ${o.pin_hash ? 'bg-green-100 text-green-700' : 'bg-[#F1F4F8] text-[#6B7A90]'}`}>
              {o.pin_hash ? 'Con acceso' : 'Sin acceso'}
            </span>
            {editando === o.id ? (
              <>
                <input value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" placeholder="4 números"
                  className="w-28 bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-1.5 text-sm font-mono" />
                <button onClick={pinAlAzar} className="text-sm text-[#4A5A70] hover:text-[#1F3F66]">🎲 Al azar</button>
                <button onClick={() => guardarPin(o)} className="bg-[#1F3F66] hover:bg-[#183252] px-3 py-1.5 rounded-lg text-sm text-white">Guardar</button>
                <button onClick={() => { setEditando(null); setPin('') }} className="text-sm text-[#6B7A90]">Cancelar</button>
              </>
            ) : (
              <>
                <button onClick={() => { setEditando(o.id); setPin(''); setAviso('') }} className="text-sm text-[#1F3F66] hover:text-[#183252]">
                  {o.pin_hash ? 'Cambiar PIN' : 'Dar acceso'}
                </button>
                {o.pin_hash && <button onClick={() => quitar(o)} className="text-sm text-[#8592A6] hover:text-red-700">Quitar acceso</button>}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
