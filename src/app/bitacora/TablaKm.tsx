'use client'
// ============================================================
// BITÁCORA / KILÓMETROS: tabla de servicios por unidad
// Igual que la hoja "Kms" de Bitácoras unidades. Cada casilla se
// edita con un clic. Colores de "Km para servicio" como la hoja:
//   más de 1,500 verde · 1,000–1,500 amarillo · 1–999 naranja · 0 o menos rojo
// ============================================================
import { useEffect, useRef, useState } from 'react'

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const fechaCorta = (f?: string | null) => {
  if (!f) return '—'
  const [y, m, d] = f.slice(0, 10).split('-').map(Number)
  return `${String(d).padStart(2, '0')}/${MESES[m - 1]}/${y}`
}
const num = (n?: number | null) => (n || n === 0 ? n.toLocaleString('es-MX') : '—')
const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export function colorRestantes(r: number | null) {
  if (r === null) return { fondo: 'bg-[#F1F4F8]', texto: 'text-[#8592A6]', punto: 'bg-[#C9D3E0]', etiqueta: 'Sin datos' }
  if (r <= 0) return { fondo: 'bg-[#FDECEC]', texto: 'text-[#B3191F]', punto: 'bg-[#D9272D]', etiqueta: 'Vencido' }
  if (r < 1000) return { fondo: 'bg-[#FFF1E5]', texto: 'text-[#B45309]', punto: 'bg-[#F08A24]', etiqueta: 'Muy pronto' }
  if (r <= 1500) return { fondo: 'bg-[#FFF9DB]', texto: 'text-[#8A6A00]', punto: 'bg-[#E8C200]', etiqueta: 'Pronto' }
  return { fondo: 'bg-[#E7F5EC]', texto: 'text-[#1B7A43]', punto: 'bg-[#2E9E5B]', etiqueta: 'Al día' }
}

// Casilla que se edita con un clic (Enter guarda, Esc cancela)
function Celda({ valor, mostrar, tipo = 'text', onGuardar, alinear = 'right', ancho = 'w-28', fuerte, tachado }: {
  valor: any; mostrar: React.ReactNode; tipo?: 'text' | 'number' | 'date'; onGuardar: (v: string) => Promise<void>
  alinear?: 'left' | 'right'; ancho?: string; fuerte?: boolean; tachado?: boolean
}) {
  const [editando, setEditando] = useState(false)
  const [v, setV] = useState('')
  const [guardando, setGuardando] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { if (editando) input.current?.select() }, [editando])

  async function guardar() {
    if (guardando) return
    const limpio = tipo === 'number' ? v.replace(/[^\d]/g, '') : v.trim()
    if (String(limpio) === String(valor ?? '')) { setEditando(false); return }
    setGuardando(true)
    try { await onGuardar(limpio); setEditando(false) } catch (e: any) { alert('No se guardó: ' + (e?.message || 'intenta de nuevo')) }
    setGuardando(false)
  }

  if (editando) return (
    <input ref={input} type={tipo === 'number' ? 'text' : tipo} inputMode={tipo === 'number' ? 'numeric' : undefined} value={v} autoFocus
      onChange={e => setV(e.target.value)} onBlur={guardar} disabled={guardando}
      onKeyDown={e => { if (e.key === 'Enter') guardar(); if (e.key === 'Escape') setEditando(false) }}
      className={`${ancho} px-2 py-1.5 rounded-md border-2 border-[#1F3F66] bg-white text-sm outline-none ${alinear === 'right' ? 'text-right' : ''} tabular-nums`} />
  )
  return (
    <button onClick={() => { setV(valor ?? ''); setEditando(true) }} title="Clic para cambiar"
      className={`group w-full px-2 py-1.5 rounded-md hover:bg-[#E8EEF6] hover:ring-1 hover:ring-[#C9D3E0] transition tabular-nums ${alinear === 'right' ? 'text-right' : 'text-left'} ${fuerte ? 'font-semibold text-[#14213D]' : 'text-[#4A5A70]'} ${tachado ? 'line-through' : ''}`}>
      {mostrar}
    </button>
  )
}

export default function TablaKm({ supabase, unidades, kmRegistros, registros, onCambio }: {
  supabase: any; unidades: any[]; kmRegistros: any[]; registros: any[]; onCambio: () => void
}) {
  const [servs, setServs] = useState<any[]>([])
  const [falta, setFalta] = useState(false)
  const [verBajas, setVerBajas] = useState(false)

  async function cargarServs() {
    const { data, error } = await supabase.from('servicios_unidad').select('*')
    setFalta(!!error)
    setServs(data || [])
  }
  useEffect(() => { cargarServs() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function guardarServ(unidadId: string, cambios: any) {
    const actual = servs.find(s => s.unidad_id === unidadId)
    const { error } = await supabase.from('servicios_unidad')
      .upsert({ intervalo: 10000, ...(actual || {}), unidad_id: unidadId, ...cambios, actualizado: new Date().toISOString() }, { onConflict: 'unidad_id' })
    if (error) throw new Error(error.message.includes('servicios_unidad') ? 'falta correr el SQL de servicios en Supabase' : error.message)
    await cargarServs()
  }
  async function nuevoKm(unidadId: string, km: string) {
    if (!km) return
    const { error } = await supabase.from('kilometraje_unidades').insert({ unidad_id: unidadId, kilometraje: parseInt(km, 10), fecha: hoyISO(), notas: 'Bitácora / Kilómetros' })
    if (error) throw new Error(error.message)
    onCambio()
  }
  async function cambiarFechaKm(reg: any, fecha: string) {
    if (!reg || !fecha) return
    const { error } = await supabase.from('kilometraje_unidades').update({ fecha }).eq('id', reg.id)
    if (error) throw new Error(error.message)
    onCambio()
  }

  const filas = unidades.map(u => {
    const s = servs.find(x => x.unidad_id === u.id) || {}
    const ultimo = kmRegistros.filter(k => k.unidad_id === u.id)
      .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.created_at || '').localeCompare(a.created_at || ''))[0]
    const intervalo = s.intervalo || 10000
    const kmActual = ultimo?.kilometraje ?? null
    const restantes = kmActual !== null && s.km_servicio ? s.km_servicio + intervalo - kmActual : null
    // Servicio en la bitácora más nuevo que el de la tabla
    const enBitacora = registros.filter(r => r.unidad_id === u.id && r.categoria === 'Servicio' && r.kilometraje && r.kilometraje > (s.km_servicio || 0))
      .sort((a, b) => b.kilometraje - a.kilometraje)[0]
    return { u, s, ultimo, intervalo, kmActual, restantes, enBitacora, baja: !!s.baja }
  }).sort((a, b) => Number(a.baja) - Number(b.baja) || (a.s.orden ?? 99) - (b.s.orden ?? 99) || a.u.nombre.localeCompare(b.u.nombre))

  const activas = filas.filter(f => !f.baja)
  const bajas = filas.length - activas.length
  const visibles = verBajas ? filas : activas
  const resumen = { rojo: activas.filter(f => f.restantes !== null && f.restantes <= 0).length, naranja: activas.filter(f => f.restantes !== null && f.restantes > 0 && f.restantes < 1000).length, amarillo: activas.filter(f => f.restantes !== null && f.restantes >= 1000 && f.restantes <= 1500).length }

  const TH = 'px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B7A90] whitespace-nowrap'

  return (
    <div className="mb-6">
      {falta && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Falta correr <b>sql/2026-12-31_servicios_unidad.sql</b> en Supabase para guardar los datos de servicio.
        </div>
      )}

      {/* Resumen */}
      <div className="flex flex-wrap items-center gap-2 mb-3 text-sm">
        {resumen.rojo > 0 && <span className="px-3 py-1 rounded-full bg-[#FDECEC] text-[#B3191F] font-semibold">{resumen.rojo} con servicio vencido</span>}
        {resumen.naranja > 0 && <span className="px-3 py-1 rounded-full bg-[#FFF1E5] text-[#B45309] font-semibold">{resumen.naranja} a menos de 1,000 km</span>}
        {resumen.amarillo > 0 && <span className="px-3 py-1 rounded-full bg-[#FFF9DB] text-[#8A6A00] font-semibold">{resumen.amarillo} a menos de 1,500 km</span>}
        {!resumen.rojo && !resumen.naranja && !resumen.amarillo && <span className="px-3 py-1 rounded-full bg-[#E7F5EC] text-[#1B7A43] font-semibold">Todas al día</span>}
        <span className="ml-auto text-xs text-[#8592A6]">Da clic en cualquier dato para cambiarlo</span>
      </div>

      <div className="bg-white rounded-xl border border-[#E3E8EF] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-[#F5F7FA]">
                <th className={`${TH} text-left sticky left-0 bg-[#F5F7FA] z-10`} rowSpan={2}>Unidad</th>
                <th className={`${TH} text-right`} rowSpan={2}>Año</th>
                <th className={`${TH} text-center border-l border-[#E3E8EF] bg-[#E8EEF6] text-[#1F3F66]`} colSpan={2}>Kilometraje actual</th>
                <th className={`${TH} text-center border-l border-[#E3E8EF] bg-[#FFF9DB] text-[#7A5D00]`} colSpan={3}>Último servicio</th>
                <th className={`${TH} text-right border-l border-[#E3E8EF]`} rowSpan={2}>Cada</th>
                <th className={`${TH} text-right border-l border-[#E3E8EF]`} rowSpan={2}>Km para servicio</th>
              </tr>
              <tr className="bg-[#F5F7FA] border-b border-[#E3E8EF]">
                <th className={`${TH} text-right border-l border-[#E3E8EF]`}>Km</th>
                <th className={`${TH} text-right`}>Fecha</th>
                <th className={`${TH} text-right border-l border-[#E3E8EF]`}>Servicio</th>
                <th className={`${TH} text-right`}>Km</th>
                <th className={`${TH} text-right`}>Fecha</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map(({ u, s, ultimo, intervalo, kmActual, restantes, enBitacora, baja }) => {
                const c = colorRestantes(baja ? null : restantes)
                // Al día = lectura de hoy o de ayer
                const ayer = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
                const alDia = !!ultimo?.fecha && ultimo.fecha.slice(0, 10) >= ayer
                const kmViejo = ultimo?.fecha && (Date.now() - new Date(ultimo.fecha + 'T12:00:00').getTime()) > 8 * 864e5
                return (
                  <tr key={u.id} className={`border-b border-[#EEF1F5] last:border-0 ${baja ? 'opacity-50' : 'hover:bg-[#FAFBFD]'}`}>
                    <td className="px-3 py-1.5 sticky left-0 bg-white z-10">
                      <button onClick={async () => {
                        if (!confirm(baja ? `¿Regresar ${u.nombre} a la flotilla?` : `¿${u.nombre} ya no es de la empresa? Se quita de esta tabla.`)) return
                        try { await guardarServ(u.id, { baja: !baja }) } catch (e: any) { alert('No se guardó: ' + e.message) }
                      }} title={baja ? 'Unidad dada de baja · clic para reactivar' : 'Clic para marcar como baja'}
                        className="flex items-center gap-2 font-semibold text-[#14213D] whitespace-nowrap">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${c.punto}`} />
                        <span className={baja ? 'line-through' : ''}>{u.nombre}</span>
                      </button>
                    </td>
                    <td className={`px-3 py-1.5 text-right tabular-nums text-[#4A5A70] ${baja ? 'line-through' : ''}`}>{s.anio || '—'}</td>
                    <td className="px-1 py-1 border-l border-[#EEF1F5]"><Celda valor={kmActual} mostrar={num(kmActual)} tipo="number" fuerte tachado={baja} onGuardar={v => nuevoKm(u.id, v)} /></td>
                    <td className={`px-1 py-1 ${baja ? '' : alDia ? 'bg-[#D6EEDD]' : 'bg-[#F0F8F2]'}`}>
                      <Celda valor={ultimo?.fecha} mostrar={<span title={kmViejo ? 'Hace más de una semana' : ''}>{fechaCorta(ultimo?.fecha)}</span>}
                        tipo="date" ancho="w-36" tachado={baja} onGuardar={v => cambiarFechaKm(ultimo, v)} />
                    </td>
                    <td className="px-1 py-1 border-l border-[#EEF1F5]"><Celda valor={s.servicio} mostrar={s.servicio || '—'} tachado={baja} onGuardar={v => guardarServ(u.id, { servicio: v || null })} /></td>
                    <td className="px-1 py-1">
                      <Celda valor={s.km_servicio} mostrar={num(s.km_servicio)} tipo="number" tachado={baja} onGuardar={v => guardarServ(u.id, { km_servicio: v ? parseInt(v, 10) : null })} />
                      {enBitacora && !baja && (
                        <button onClick={async () => { try { await guardarServ(u.id, { km_servicio: enBitacora.kilometraje, fecha_servicio: enBitacora.fecha }) } catch (e: any) { alert('No se guardó: ' + e.message) } }}
                          className="block ml-auto mr-2 mb-1 text-[11px] text-[#1F3F66] bg-[#E8EEF6] rounded px-1.5 py-0.5 hover:bg-[#D9E3F0]" title="Hay un servicio más nuevo en la bitácora">
                          Bitácora: {num(enBitacora.kilometraje)} · usar
                        </button>
                      )}
                    </td>
                    <td className="px-1 py-1"><Celda valor={s.fecha_servicio} mostrar={fechaCorta(s.fecha_servicio)} tipo="date" ancho="w-36" tachado={baja} onGuardar={v => guardarServ(u.id, { fecha_servicio: v || null })} /></td>
                    <td className="px-1 py-1 border-l border-[#EEF1F5]"><Celda valor={intervalo} mostrar={num(intervalo)} tipo="number" tachado={baja} onGuardar={v => guardarServ(u.id, { intervalo: parseInt(v, 10) || 10000 })} /></td>
                    <td className="px-3 py-1.5 border-l border-[#EEF1F5] text-right">
                      <span title={restantes !== null && !baja ? `${c.etiqueta} · próximo servicio a los ${num((s.km_servicio || 0) + intervalo)} km` : ''}
                        className={`inline-block min-w-[88px] px-3 py-1.5 rounded-lg font-bold tabular-nums ${baja ? 'bg-[#F1F4F8] text-[#8592A6] line-through' : `${c.fondo} ${c.texto}`}`}>
                        {num(restantes)}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Leyenda */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-[#6B7A90]">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#2E9E5B]" /> Más de 1,500 km</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#E8C200]" /> 1,000 a 1,500 km</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#F08A24]" /> Menos de 1,000 km</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#D9272D]" /> Vencido</span>
        {bajas > 0 && (
          <button onClick={() => setVerBajas(v => !v)} className="underline underline-offset-2 hover:text-[#1F3F66]">
            {verBajas ? 'Ocultar unidades que ya no son de la empresa' : `Ver unidades que ya no son de la empresa (${bajas})`}
          </button>
        )}
        <span className="ml-auto">Km nuevo: clic en el km actual y escribe la lectura (se guarda con la fecha de hoy)</span>
      </div>
    </div>
  )
}
