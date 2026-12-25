'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

export default function Reportes() {
  const [operadores, setOperadores] = useState<any[]>([])
  const [unidades, setUnidades] = useState<any[]>([])
  const [reportes, setReportes] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [mostrarForm, setMostrarForm] = useState(false)
  const [form, setForm] = useState({
    fecha: new Date().toISOString().split('T')[0],
    unidad_id: '',
    operador_responsable_id: '',
    reportado_por_id: '',
    tipo: 'unidad_sucia',
    descripcion: '',
    bono_descontado: true,
  })

  useEffect(() => { cargar() }, [])

  async function cargar() {
    setLoading(true)
    const { data: ops, error: e1 } = await supabase.from('operadores').select('*').eq('activo', true).order('nombre')
    const { data: unis, error: e2 } = await supabase.from('unidades').select('*').eq('activo', true).order('nombre')
    const { data: reps, error: e3 } = await supabase.from('reportes_incidencia')
      .select('*, unidades(nombre), operador_resp:operadores!operador_responsable_id(nombre), reportado_por:operadores!reportado_por_id(nombre)')
      .order('fecha', { ascending: false })
      .limit(50)
    if (ops) setOperadores(ops)
    if (unis) setUnidades(unis)
    if (reps) setReportes(reps)
    if (e1 || e2 || e3) {
      console.error('Error cargando reportes:', e1 || e2 || e3)
      setMensaje('❌ No se pudieron cargar los reportes. Recarga la página.')
    }
    setLoading(false)
  }

  async function buscarUltimoOperador(unidadId: string, fecha: string) {
    const { data } = await supabase.from('asignaciones')
      .select('*, operadores(nombre)')
      .eq('unidad_id', unidadId)
      .lt('fecha', fecha)
      .order('fecha', { ascending: false })
      .limit(1)
    if (data && data.length > 0) {
      setForm(f => ({ ...f, operador_responsable_id: data[0].operador_id }))
      avisar(`Último operador detectado: ${data[0].operadores?.nombre} (${data[0].fecha})`, 4000)
    } else {
      avisar('No se encontró uso previo de esta unidad', 3000)
    }
  }

  // Muestra un aviso; con ms > 0 se quita solo, pero únicamente si sigue
  // siendo el mismo aviso (así un aviso viejo no borra un error nuevo).
  // Los errores se dejan fijos.
  function avisar(texto: string, ms = 0) {
    setMensaje(texto)
    if (ms > 0) setTimeout(() => setMensaje(m => m === texto ? '' : m), ms)
  }

  async function guardar() {
    if (!form.unidad_id || !form.operador_responsable_id) {
      avisar('⚠️ Selecciona unidad y operador responsable', 3000)
      return
    }
    setGuardando(true)
    const { error } = await supabase.from('reportes_incidencia').insert(form)
    if (error) {
      avisar('❌ Error al guardar: ' + error.message)
    } else {
      avisar('✅ Reporte guardado correctamente', 4000)
      setMostrarForm(false)
      setForm({ fecha: new Date().toISOString().split('T')[0], unidad_id: '', operador_responsable_id: '', reportado_por_id: '', tipo: 'unidad_sucia', descripcion: '', bono_descontado: true })
      cargar()
    }
    setGuardando(false)
  }

  async function eliminar(id: string) {
    if (!confirm('¿Eliminar este reporte?')) return
    const { error } = await supabase.from('reportes_incidencia').delete().eq('id', id)
    if (error) {
      console.error('Error eliminando reporte:', error)
      setMensaje('❌ No se pudo eliminar el reporte. Intenta de nuevo.')
      return
    }
    cargar()
  }

  const TIPOS: any = {
    unidad_sucia: { label: 'Unidad sucia', color: 'bg-orange-100 text-orange-800' },
    llegada_tarde: { label: 'Llegada tarde', color: 'bg-yellow-100 text-yellow-800' },
    falta: { label: 'Falta', color: 'bg-red-100 text-red-800' },
    otro: { label: 'Otro', color: 'bg-[#E3E8EF] text-[#1E2B45]' },
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#14213D] p-4 md:p-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-semibold">Reportes de incidencias</h1>
            <p className="text-[#6B7A90] text-sm">Unidades sucias, faltas y llegadas tarde</p>
          </div>
          <button onClick={() => setMostrarForm(!mostrarForm)} className="bg-[#1F3F66] hover:bg-[#183252] px-4 py-2 rounded-lg text-sm font-medium text-white">
            {mostrarForm ? 'Cancelar' : '+ Nuevo reporte'}
          </button>
        </div>

        {mensaje && <div className={`mb-4 border px-4 py-3 rounded-lg text-sm ${mensaje.startsWith('❌') ? 'bg-red-50 border-red-200 text-red-800' : 'bg-white border-[#D5DCE6]'}`}>{mensaje}</div>}

        {mostrarForm && (
          <div className="bg-white rounded-xl p-5 mb-6 border border-[#D5DCE6]">
            <h2 className="text-sm font-medium text-[#4A5A70] mb-4">Nuevo reporte</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="text-xs text-[#6B7A90] block mb-1">Fecha</label>
                <input type="date" value={form.fecha} onChange={e => setForm({...form, fecha: e.target.value})}
                  className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
              </div>
              <div>
                <label className="text-xs text-[#6B7A90] block mb-1">Tipo de incidencia</label>
                <select value={form.tipo} onChange={e => setForm({...form, tipo: e.target.value})}
                  className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]">
                  <option value="unidad_sucia">Unidad sucia</option>
                  <option value="llegada_tarde">Llegada tarde</option>
                  <option value="falta">Falta</option>
                  <option value="otro">Otro</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[#6B7A90] block mb-1">Unidad</label>
                <div className="flex gap-2">
                  <select value={form.unidad_id} onChange={e => { setForm({...form, unidad_id: e.target.value}); if(e.target.value) buscarUltimoOperador(e.target.value, form.fecha) }}
                    className="flex-1 bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]">
                    <option value="">Seleccionar...</option>
                    {unidades.map(u => <option key={u.id} value={u.id}>{u.nombre}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs text-[#6B7A90] block mb-1">Operador responsable</label>
                <select value={form.operador_responsable_id} onChange={e => setForm({...form, operador_responsable_id: e.target.value})}
                  className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]">
                  <option value="">Seleccionar...</option>
                  {operadores.map(o => <option key={o.id} value={o.id}>{o.nombre}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-[#6B7A90] block mb-1">Reportado por</label>
                <select value={form.reportado_por_id} onChange={e => setForm({...form, reportado_por_id: e.target.value})}
                  className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]">
                  <option value="">Seleccionar...</option>
                  {operadores.map(o => <option key={o.id} value={o.id}>{o.nombre}</option>)}
                </select>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.bono_descontado} onChange={e => setForm({...form, bono_descontado: e.target.checked})}
                    className="w-4 h-4 rounded" />
                  <span className="text-sm text-[#4A5A70]">Descontar bono ($100)</span>
                </label>
              </div>
            </div>
            <div className="mb-4">
              <label className="text-xs text-[#6B7A90] block mb-1">Descripción</label>
              <textarea value={form.descripcion} onChange={e => setForm({...form, descripcion: e.target.value})}
                rows={2} placeholder="Describe la incidencia..."
                className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D] resize-none" />
            </div>
            <button onClick={guardar} disabled={guardando}
              className="bg-[#1F3F66] hover:bg-[#183252] px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50 text-white">
              {guardando ? 'Guardando...' : 'Guardar reporte'}
            </button>
          </div>
        )}

        {loading ? <div className="text-center text-[#6B7A90] py-12">Cargando...</div> : (
          <div className="bg-white rounded-xl overflow-hidden">
            {reportes.length === 0 ? (
              <div className="text-center text-[#8592A6] py-12">No hay reportes registrados</div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E3E8EF]">
                    <th className="text-left px-4 py-3 text-[#6B7A90] font-medium">Fecha</th>
                    <th className="text-left px-4 py-3 text-[#6B7A90] font-medium">Tipo</th>
                    <th className="text-left px-4 py-3 text-[#6B7A90] font-medium">Unidad</th>
                    <th className="text-left px-4 py-3 text-[#6B7A90] font-medium">Responsable</th>
                    <th className="text-left px-4 py-3 text-[#6B7A90] font-medium">Reportó</th>
                    <th className="text-left px-4 py-3 text-[#6B7A90] font-medium">Bono</th>
                    <th className="text-left px-4 py-3 text-[#6B7A90] font-medium">Descripción</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {reportes.map((r, i) => (
                    <tr key={r.id} className={`border-b border-[#E3E8EF] ${i%2===0?'':'bg-[#F5F7FA]'}`}>
                      <td className="px-4 py-3 text-[#4A5A70]">{r.fecha}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-1 rounded-full ${TIPOS[r.tipo]?.color || 'bg-[#E3E8EF] text-[#1E2B45]'}`}>
                          {TIPOS[r.tipo]?.label || r.tipo}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium">{r.unidades?.nombre || '—'}</td>
                      <td className="px-4 py-3 text-red-600 font-medium">{r.operador_resp?.nombre || '—'}</td>
                      <td className="px-4 py-3 text-[#6B7A90]">{r.reportado_por?.nombre || '—'}</td>
                      <td className="px-4 py-3">
                        {r.bono_descontado
                          ? <span className="text-red-600 text-xs font-medium">-$100</span>
                          : <span className="text-[#8592A6] text-xs">Sin descuento</span>}
                      </td>
                      <td className="px-4 py-3 text-[#6B7A90] text-xs max-w-xs truncate">{r.descripcion || '—'}</td>
                      <td className="px-4 py-3">
                        <button onClick={() => eliminar(r.id)} className="text-[#8592A6] hover:text-red-600 text-lg">×</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
