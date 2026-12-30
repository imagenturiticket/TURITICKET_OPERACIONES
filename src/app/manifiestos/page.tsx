'use client'
// ============================================================
// MANIFIESTOS DE PASAJEROS
// Zeus u oficina suben el PDF del manifiesto; la app lo lee, lo
// pega a la asignación de ese día (misma fecha y unidad) y el
// operador ve a sus pasajeros en su sobre.
// ============================================================
import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { hoyLocal, subirArchivo, slug } from '@/lib/revision'
import { leerPdfManifiesto, estaPagado, totalPax, type Pasajero } from '@/lib/manifiesto'
import { useAutoActualizar } from '@/lib/cambios'

const sinAcentos = (t: string) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const CAMPOS: { k: keyof Pasajero; t: string; w: string }[] = [
  { k: 'nombre', t: 'Nombre', w: 'min-w-[150px]' }, { k: 'hotel', t: 'Hotel / lugar', w: 'min-w-[150px]' },
  { k: 'telefono', t: 'Teléfono', w: 'min-w-[120px]' }, { k: 'pickup', t: 'Pickup', w: 'w-20' },
  { k: 'pax', t: 'Pax', w: 'w-16' }, { k: 'saldo', t: 'Saldo', w: 'w-24' },
]

function etiqueta(a: any) {
  const t = (a.tipo || '').toLowerCase()
  const serv = t === 'tour' ? `Tour ${a.destino || ''}` : t === 'renta' ? 'Renta' : t === 'local' ? 'Locales' : (a.destino || a.tipo || '')
  return `${a.unidades?.nombre || 'Sin unidad'} · ${a.operadores?.nombre || 'Sin operador'} · ${serv.trim()}`
}

type Pendiente = { idx: number; archivo: File; nombre: string; error?: string; tour: string; fecha: string; encabezado: string; operadorTexto: string; pasajeros: Pasajero[]; asignacionId: string; asigsFecha: any[]; guardando?: boolean }

export default function Manifiestos() {
  const [supabase] = useState(() => createClient())
  const [fecha, setFecha] = useState(hoyLocal())
  const [asigs, setAsigs] = useState<any[]>([])
  const [mans, setMans] = useState<any[]>([])
  const [pendientes, setPendientes] = useState<Pendiente[]>([])
  const [leyendo, setLeyendo] = useState(false)
  const [aviso, setAviso] = useState('')
  const [abierto, setAbierto] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const unidades = useRef<any[]>([])

  const fechaActual = useRef(fecha)
  async function cargar(callada = false) {
    fechaActual.current = fecha
    const [a, m, u] = await Promise.all([
      supabase.from('asignaciones').select('id, fecha, tipo, destino, operador_id, unidad_id, hora_inicio, operadores(nombre), unidades(nombre)').eq('fecha', fecha).order('hora_inicio'),
      supabase.from('manifiestos').select('*').eq('fecha', fecha),
      supabase.from('unidades').select('id, nombre'),
    ])
    if (fechaActual.current !== fecha) return // ya cambió de día mientras cargaba
    if (callada && (a.error || m.error || u.error)) return // sin internet: se queda lo que ya se veía
    setAsigs(a.data || []); setMans(m.data || []); unidades.current = u.data || []
    if (m.error) setAviso(m.error.message.includes('manifiestos') ? 'Falta correr el SQL nuevo en Supabase (sql/2026-12-21_revisiones_operadores.sql).' : m.error.message)
  }
  useEffect(() => { cargar() }, [fecha]) // eslint-disable-line react-hooks/exhaustive-deps
  useAutoActualizar(() => cargar(true))

  async function alElegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivos = Array.from(e.target.files || [])
    e.target.value = ''
    if (!archivos.length) return
    setLeyendo(true); setAviso('')
    const nuevos: Pendiente[] = []
    for (const [i, f] of archivos.entries()) {
      const base: Pendiente = { idx: Date.now() + i, archivo: f, nombre: f.name, tour: '', fecha: '', encabezado: '', operadorTexto: '', pasajeros: [], asignacionId: '', asigsFecha: [] }
      if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) { nuevos.push({ ...base, error: 'Por ahora solo se leen archivos PDF.' }); continue }
      try {
        const l = await leerPdfManifiesto(f)
        const fch = l.fecha || fecha
        const { data: delDia } = await supabase.from('asignaciones')
          .select('id, fecha, tipo, destino, operador_id, unidad_id, operadores(nombre), unidades(nombre)').eq('fecha', fch)
        // ¿Qué unidad dice el encabezado? (p. ej. "Urvan 1")
        const enc = sinAcentos(l.encabezado)
        const unidad = [...unidades.current].sort((a, b) => b.nombre.length - a.nombre.length).find(u => enc.includes(sinAcentos(u.nombre)))
        const candidatas = (delDia || []).filter((a: any) => unidad && a.unidad_id === unidad.id)
        const elegida = candidatas.find((a: any) => a.tipo === 'tour') || candidatas[0]
        nuevos.push({ ...base, tour: l.tour, fecha: fch, encabezado: l.encabezado, operadorTexto: l.operadorTexto, pasajeros: l.pasajeros, asignacionId: elegida?.id || '', asigsFecha: delDia || [] })
      } catch (err: any) {
        nuevos.push({ ...base, error: err?.message || 'No se pudo leer el PDF.' })
      }
    }
    setPendientes(p => [...nuevos, ...p])
    setLeyendo(false)
  }

  function cambiar(idx: number, cambios: Partial<Pendiente>) {
    setPendientes(p => p.map(x => x.idx === idx ? { ...x, ...cambios } : x))
  }
  function cambiarPasajero(idx: number, fila: number, campo: keyof Pasajero, valor: string) {
    setPendientes(p => p.map(x => x.idx !== idx ? x : { ...x, pasajeros: x.pasajeros.map((ps, i) => i === fila ? { ...ps, [campo]: valor } : ps) }))
  }

  async function guardar(pd: Pendiente) {
    if (!pd.asignacionId) { cambiar(pd.idx, { error: 'Elige a qué asignación pertenece.' }); return }
    cambiar(pd.idx, { guardando: true, error: undefined })
    const asig = pd.asigsFecha.find(a => a.id === pd.asignacionId)
    let archivo: string | null = null
    try {
      archivo = await subirArchivo(supabase, `manifiestos/${pd.fecha}/${slug(asig?.unidades?.nombre || 'unidad')}-${Date.now()}.pdf`, pd.archivo, 'application/pdf')
    } catch { /* si el PDF no se sube, igual se guardan los datos */ }
    await supabase.from('manifiestos').delete().eq('asignacion_id', pd.asignacionId)
    const { error } = await supabase.from('manifiestos').insert({
      asignacion_id: pd.asignacionId, fecha: pd.fecha, tour: pd.tour, unidad_texto: asig?.unidades?.nombre || '',
      operador_texto: pd.operadorTexto, pasajeros: pd.pasajeros, archivo,
    })
    if (error) { cambiar(pd.idx, { guardando: false, error: 'No se guardó: ' + error.message }); return }
    setPendientes(p => p.filter(x => x.idx !== pd.idx))
    setAviso(`✅ Manifiesto de ${pd.tour || 'servicio'} guardado: ${pd.pasajeros.length} pasajeros para ${etiqueta(asig)}.`)
    if (pd.fecha !== fecha) setFecha(pd.fecha); else cargar()
  }

  async function borrar(m: any) {
    await supabase.from('manifiestos').delete().eq('id', m.id)
    cargar()
  }

  const locales = mans.filter(esLocal).sort((a, b) => horaDe(a).localeCompare(horaDe(b)))

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#14213D] p-4 md:p-6">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold">Manifiestos de pasajeros</h1>
          <p className="text-[#6B7A90] text-sm">Sube el PDF del manifiesto y le aparece al operador en su sobre, con botones para llamar y mandar WhatsApp a cada cliente.</p>
        </div>

        <input ref={input} type="file" accept="application/pdf,.pdf" multiple className="hidden" onChange={alElegir} />
        <button onClick={() => input.current?.click()} disabled={leyendo}
          className="w-full border-2 border-dashed border-[#9FB3CC] hover:border-[#1F3F66] bg-[#F3F6FA] rounded-xl py-8 text-lg font-medium disabled:opacity-50">
          {leyendo ? 'Leyendo…' : '📄 Subir manifiesto(s) en PDF'}
          <span className="block text-sm text-[#6B7A90] font-normal mt-1">Puedes elegir varios a la vez</span>
        </button>

        {aviso && <p className="mt-4 text-sm bg-white border border-[#D5DCE6] rounded-lg px-4 py-2">{aviso}</p>}

        {pendientes.map(pd => (
          <div key={pd.idx} className="mt-5 bg-white border border-[#9FB3CC] rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <p className="font-semibold">{pd.tour || pd.nombre}</p>
                <p className="text-sm text-[#6B7A90]">{pd.nombre}{pd.fecha ? ` · ${pd.fecha}` : ''}{pd.operadorTexto ? ` · PDF dice: ${pd.operadorTexto}` : ''}</p>
              </div>
              <button onClick={() => setPendientes(p => p.filter(x => x.idx !== pd.idx))} className="text-sm text-[#6B7A90] hover:text-[#1F3F66]">Descartar</button>
            </div>
            {pd.error && <p className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2 mb-3">{pd.error}</p>}
            {!!pd.pasajeros.length && (
              <>
                <label className="text-sm text-[#6B7A90] block mb-1">¿De qué asignación es? (fecha {pd.fecha})</label>
                <select value={pd.asignacionId} onChange={e => cambiar(pd.idx, { asignacionId: e.target.value, error: undefined })}
                  className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm mb-3 w-full max-w-lg">
                  <option value="">— Elegir —</option>
                  {pd.asigsFecha.map(a => <option key={a.id} value={a.id}>{etiqueta(a)}</option>)}
                </select>
                {!pd.asigsFecha.length && <p className="text-sm text-yellow-700 mb-3">No hay asignaciones el {pd.fecha}. Crea primero la asignación y vuelve a subir el PDF.</p>}
                <p className="text-xs text-[#8592A6] mb-2">Revisa que esté bien; puedes corregir cualquier dato antes de guardar.</p>
                <div className="overflow-x-auto">
                  <table className="text-sm w-full">
                    <thead><tr className="text-[#6B7A90] text-left">{CAMPOS.map(c => <th key={c.k} className="px-1 pb-1 font-normal">{c.t}</th>)}</tr></thead>
                    <tbody>
                      {pd.pasajeros.map((ps, i) => (
                        <tr key={i}>
                          {CAMPOS.map(c => (
                            <td key={c.k} className="p-1">
                              <input value={ps[c.k]} onChange={e => cambiarPasajero(pd.idx, i, c.k, e.target.value)}
                                className={`${c.w} w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded px-2 py-1`} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button onClick={() => guardar(pd)} disabled={pd.guardando}
                  className="mt-3 bg-[#1F3F66] hover:bg-[#183252] px-5 py-2 rounded-lg text-sm font-medium disabled:opacity-50 text-white">
                  {pd.guardando ? 'Guardando…' : `💾 Guardar ${pd.pasajeros.length} pasajeros`}
                </button>
              </>
            )}
          </div>
        ))}

        <div className="flex flex-wrap items-center gap-2 mt-10 mb-3">
          <h2 className="text-lg font-semibold mr-auto">Servicios del día</h2>
          <input type="date" value={fecha} onChange={e => e.target.value && setFecha(e.target.value)}
            className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm" />
          <button onClick={() => setFecha(hoyLocal())} className="bg-[#F1F4F8] hover:bg-[#E3E8EF] px-3 py-2 rounded-lg text-sm">Hoy</button>
          <button onClick={() => { const d = new Date(); d.setDate(d.getDate() + 1); setFecha(hoyLocal(d)) }} className="bg-[#F1F4F8] hover:bg-[#E3E8EF] px-3 py-2 rounded-lg text-sm">Mañana</button>
        </div>

        {/* Avisos de la sincronización con la app de oficina */}
        {(() => {
          const avisos = mans.map(m => ({ m, i: infoOficina(m) })).filter(x => x.i && x.i.estado !== 'ok' && !esLocal(x.m))
          if (!avisos.length) return null
          return (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="font-semibold text-amber-900 mb-2">Revisar con la app de oficina ({avisos.length})</p>
              <ul className="space-y-1.5 text-sm">
                {avisos.map(({ m, i }) => (
                  <li key={m.id} className="flex gap-2">
                    <span className={`shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full h-fit ${i!.estado === 'diferente' ? 'bg-red-100 text-red-800' : i!.estado === 'sin_asignacion' ? 'bg-[#E3E8EF] text-[#1E2B45]' : 'bg-amber-100 text-amber-800'}`}>
                      {i!.estado === 'diferente' ? 'No coincide' : i!.estado === 'sin_asignacion' ? 'Sin asignación' : 'Falta en oficina'}
                    </span>
                    <span><b>{m.tour}</b> — {i!.detalle}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        })()}
        {!asigs.length && <p className="text-[#8592A6] text-sm">No hay asignaciones este día.</p>}
        <div className="space-y-2">
          {asigs.map(a => {
            const m = mans.find(x => x.asignacion_id === a.id)
            return (
              <div key={a.id} className="bg-white border border-[#E3E8EF] rounded-lg px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-sm">{etiqueta(a)}</span>
                  {m && infoOficina(m) && <span className="text-xs px-2 py-0.5 rounded-full bg-[#E8EEF6] text-[#1F3F66]">De la app de oficina</span>}
                  {m ? (
                    <>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700">✅ {m.pasajeros?.length || 0} pasajeros</span>
                      <button onClick={() => setAbierto(abierto === m.id ? null : m.id)} className="text-sm text-[#1F3F66]">{abierto === m.id ? 'Ocultar' : 'Ver'}</button>
                      <button onClick={() => borrar(m)} className="text-sm text-[#8592A6] hover:text-red-700">Quitar</button>
                    </>
                  ) : <span className="text-xs px-2 py-0.5 rounded-full bg-[#F1F4F8] text-[#6B7A90]">Sin manifiesto</span>}
                </div>
                {m && abierto === m.id && <ListaPasajeros m={m} />}
              </div>
            )
          })}
          {mans.filter(m => !m.asignacion_id && !esLocal(m)).map(m => (
            <div key={m.id} className="bg-white border border-dashed border-[#C9D3E0] rounded-lg px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm"><b>{m.tour}</b> · {m.unidad_texto || 'sin unidad'} · {m.operador_texto || 'sin operador'}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-[#E3E8EF] text-[#1E2B45]">Sin asignación en Operaciones · {cuantos(m)}</span>
                <button onClick={() => setAbierto(abierto === m.id ? null : m.id)} className="text-sm text-[#1F3F66]">{abierto === m.id ? 'Ocultar' : 'Ver'}</button>
              </div>
              {abierto === m.id && <ListaPasajeros m={m} />}
            </div>
          ))}
        </div>

        {/* Locales: solo los ve oficina; no se ligan a ningún operador */}
        {!!locales.length && (
          <>
            <div className="flex flex-wrap items-baseline gap-x-3 mt-8 mb-3">
              <h2 className="text-lg font-semibold">Tours locales</h2>
              <p className="text-sm text-[#6B7A90]">Solo los ve oficina; no le aparecen al operador.</p>
            </div>
            <div className="space-y-2">
              {locales.map(m => (
                <div key={m.id} className="bg-white border border-[#E3E8EF] rounded-lg px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm font-semibold">{m.tour}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[#E8EEF6] text-[#1F3F66]">{cuantos(m)}</span>
                    <button onClick={() => setAbierto(abierto === m.id ? null : m.id)} className="text-sm text-[#1F3F66]">{abierto === m.id ? 'Ocultar' : 'Ver'}</button>
                  </div>
                  {abierto === m.id && <ListaPasajeros m={m} />}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** Tour local que manda la integración con la bitácora: va sin asignación */
function esLocal(m: any) { return !m.asignacion_id && infoOficina(m)?.tipo === 'local' }
/** Hora del recorrido: "Mandinga · 15:00" o, si no viene en el nombre, la del detalle */
function horaDe(m: any) {
  const h = `${m.tour || ''} ${infoOficina(m)?.detalle || ''}`.match(/\b(\d{1,2}):(\d{2})\b/)
  return h ? `${h[1].padStart(2, '0')}:${h[2]}` : '99'
}
function cuantos(m: any) {
  const lista: Pasajero[] = m.pasajeros || []
  const personas = lista.reduce((t, p) => t + totalPax(p.pax), 0)
  return `${lista.length} ${lista.length === 1 ? 'reserva' : 'reservas'} · ${personas} ${personas === 1 ? 'persona' : 'personas'}`
}
function ListaPasajeros({ m }: { m: any }) {
  return (
    <div className="mt-3 text-sm text-[#4A5A70] space-y-1">
      <p className="text-[#6B7A90]">{m.tour}</p>
      {(m.pasajeros || []).map((p: Pasajero, i: number) => (
        <p key={i}>{i + 1}. <b>{p.nombre}</b>{[p.hotel, p.telefono, p.pickup, p.pax].filter(Boolean).map((x, k) => <span key={k}> · {x}</span>)} · <span className={estaPagado(p.saldo) ? 'text-green-600' : 'text-red-600'}>{p.saldo}</span></p>
      ))}
    </div>
  )
}

/** Datos que deja la sincronización de oficina en el campo "archivo" */
function infoOficina(m: any): null | { estado: string; detalle: string; cliente?: string; tipo?: string } {
  if (typeof m?.archivo !== 'string' || !m.archivo.startsWith('oficina')) return null
  try { return JSON.parse(m.archivo.slice(8)) } catch { return { estado: 'ok', detalle: '' } }
}
