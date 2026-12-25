'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

const CATEGORIAS = [
  'Servicio', 'Verificación', 'Batería', 'Incidente', 'Frenos', 'Llantas',
  'Revisión', 'Limpiaparabrisas', 'Reporte', 'Refacciones', 'Reparaciones',
  'Alineación y Balanceo', 'Aceite', 'Chasis', 'Fumigación', 'Golpe',
  'Ponche', 'Diagnóstico', 'Accesorios', 'GPS', 'Rotulado', 'Placas',
  'Tapicería', 'Clima', 'Compras', 'Refacciones e insumos', 'Otro'
]

const CAT_COLOR: any = {
  'Servicio':              'bg-blue-100 text-blue-800',
  'Verificación':          'bg-[#E3E8EF] text-[#1E2B45]',
  'Batería':               'bg-yellow-100 text-yellow-800',
  'Incidente':             'bg-red-100 text-red-800',
  'Frenos':                'bg-orange-100 text-orange-800',
  'Llantas':               'bg-green-100 text-green-800',
  'Revisión':              'bg-[#E3E8EF] text-[#1E2B45]',
  'Reporte':               'bg-amber-100 text-amber-800',
  'Reparaciones':          'bg-red-100 text-red-800',
  'Refacciones':           'bg-purple-100 text-purple-800',
  'Alineación y Balanceo': 'bg-teal-100 text-teal-800',
  'Aceite':                'bg-amber-100 text-amber-800',
  'Golpe':                 'bg-rose-100 text-rose-800',
  'Ponche':                'bg-orange-100 text-orange-800',
  'Fumigación':            'bg-lime-100 text-lime-800',
  'Diagnóstico':           'bg-[#E8EEF6] text-[#1F3F66]',
}

const MESES_ES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']

const OPCIONES_REPORTA = ['ZEUS', 'LIC.JUAN', 'AMA', 'OPERADOR']

function formatFecha(fecha: string) {
  if (!fecha) return '—'
  const [y, m, d] = fecha.split('-').map(Number)
  return `${d} de ${MESES_ES[m-1]} de ${y}`
}

function ModalRegistro({ unidades, operadores, registro, onClose, onSave }: any) {
  const [form, setForm] = useState(registro || {
    unidad_id: '', fecha: new Date().toISOString().split('T')[0],
    kilometraje: '', categoria: '', detalles: '',
    costo: '', taller_mecanico: '', anexos: '', recomendaciones: ''
  })
  const REPORTA_FIJOS = ['ZEUS', 'LIC.JUAN', 'AMA']
  const reportaInicial = registro?.reporta || ''
  const esOperadorInicial = reportaInicial && !REPORTA_FIJOS.includes(reportaInicial)
  const [reportaTipo, setReportaTipo] = useState(() => {
    if (!reportaInicial) return ''
    return esOperadorInicial ? 'OPERADOR' : reportaInicial
  })
  const [reportaOperador, setReportaOperador] = useState(esOperadorInicial ? reportaInicial : '')
  const [guardando, setGuardando] = useState(false)

  async function guardar() {
    if (!form.unidad_id || !form.fecha || !form.categoria || !form.detalles) {
      alert('Completa unidad, fecha, categoría y detalles')
      return
    }
    if (!reportaTipo || (reportaTipo === 'OPERADOR' && !reportaOperador)) {
      alert('Indica quién reporta')
      return
    }
    setGuardando(true)
    const reporta = reportaTipo === 'OPERADOR' ? reportaOperador : reportaTipo
    const data = {
      unidad_id: form.unidad_id,
      fecha: form.fecha,
      kilometraje: form.kilometraje ? parseInt(form.kilometraje) : null,
      categoria: form.categoria,
      detalles: form.detalles,
      costo: form.costo ? parseFloat(form.costo) : null,
      taller_mecanico: form.taller_mecanico || null,
      anexos: form.anexos || null,
      recomendaciones: form.recomendaciones || null,
      reporta,
    }
    const { error } = form.id
      ? await supabase.from('bitacora_unidades').update(data).eq('id', form.id)
      : await supabase.from('bitacora_unidades').insert(data)
    setGuardando(false)
    if (error) {
      console.error('Error guardando registro de bitácora:', error)
      // El formulario se queda abierto con lo capturado para reintentar.
      alert('❌ No se pudo guardar el registro. Intenta de nuevo.')
      return
    }
    onSave()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/70" />
      <div className="relative bg-white rounded-2xl p-6 w-full max-w-2xl border border-[#D5DCE6] shadow-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-4 right-4 text-[#8592A6] hover:text-[#1F3F66] text-xl">×</button>
        <h2 className="text-lg font-bold text-[#14213D] mb-5">{form.id ? 'Editar registro' : 'Nuevo registro'}</h2>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-[#6B7A90] block mb-1">Unidad *</label>
            <select value={form.unidad_id} onChange={e => setForm({...form, unidad_id: e.target.value})}
              className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]">
              <option value="">— Seleccionar —</option>
              {unidades.map((u: any) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-[#6B7A90] block mb-1">Fecha *</label>
            <input type="date" value={form.fecha} onChange={e => setForm({...form, fecha: e.target.value})}
              className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
          </div>
          <div>
            <label className="text-xs text-[#6B7A90] block mb-1">Categoría *</label>
            <select value={form.categoria} onChange={e => setForm({...form, categoria: e.target.value})}
              className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]">
              <option value="">— Seleccionar —</option>
              {CATEGORIAS.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-[#6B7A90] block mb-1">Kilometraje</label>
            <input type="number" placeholder="ej. 150000" value={form.kilometraje} onChange={e => setForm({...form, kilometraje: e.target.value})}
              className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
          </div>
          <div>
            <label className="text-xs text-[#6B7A90] block mb-1">Reporta *</label>
            <select value={reportaTipo} onChange={e => { setReportaTipo(e.target.value); if (e.target.value !== 'OPERADOR') setReportaOperador('') }}
              className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]">
              <option value="">— Seleccionar —</option>
              {OPCIONES_REPORTA.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          {reportaTipo === 'OPERADOR' && (
            <div>
              <label className="text-xs text-[#6B7A90] block mb-1">¿Cuál operador? *</label>
              <select value={reportaOperador} onChange={e => setReportaOperador(e.target.value)}
                className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]">
                <option value="">— Seleccionar —</option>
                {operadores.map((o: any) => <option key={o.id} value={o.nombre}>{o.nombre}</option>)}
              </select>
            </div>
          )}
          <div className="col-span-2">
            <label className="text-xs text-[#6B7A90] block mb-1">Detalles *</label>
            <textarea rows={3} value={form.detalles} onChange={e => setForm({...form, detalles: e.target.value})}
              className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D] resize-none" />
          </div>
          <div>
            <label className="text-xs text-[#6B7A90] block mb-1">Costo</label>
            <input type="number" placeholder="$0.00" value={form.costo} onChange={e => setForm({...form, costo: e.target.value})}
              className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
          </div>
          <div>
            <label className="text-xs text-[#6B7A90] block mb-1">Taller / Mecánico</label>
            <input type="text" value={form.taller_mecanico} onChange={e => setForm({...form, taller_mecanico: e.target.value})}
              className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
          </div>
          <div className="col-span-2">
            <label className="text-xs text-[#6B7A90] block mb-1">Anexos (links o nombres de archivos)</label>
            <input type="text" value={form.anexos} onChange={e => setForm({...form, anexos: e.target.value})}
              className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
          </div>
          <div className="col-span-2">
            <label className="text-xs text-[#6B7A90] block mb-1">Recomendaciones / Presupuestos</label>
            <textarea rows={2} value={form.recomendaciones} onChange={e => setForm({...form, recomendaciones: e.target.value})}
              className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D] resize-none" />
          </div>
        </div>

        <div className="flex gap-3 mt-5">
          <button onClick={guardar} disabled={guardando}
            className="bg-[#1F3F66] hover:bg-[#183252] px-5 py-2 rounded-lg text-sm font-medium disabled:opacity-50 flex-1 text-white">
            {guardando ? 'Guardando...' : form.id ? 'Guardar cambios' : 'Agregar registro'}
          </button>
          <button onClick={onClose} className="bg-[#E3E8EF] hover:bg-[#D5DCE6] px-5 py-2 rounded-lg text-sm">Cancelar</button>
        </div>
      </div>
    </div>
  )
}

export default function Bitacora() {
  const [unidades, setUnidades] = useState<any[]>([])
  const [operadores, setOperadores] = useState<any[]>([])
  const [registros, setRegistros] = useState<any[]>([])
  const [unidadFiltro, setUnidadFiltro] = useState('')
  const [categoriaFiltro, setCategoriaFiltro] = useState('')
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState<any>(null) // null = cerrado, {} = nuevo, registro = editar
  const [vista, setVista] = useState<'bitacora' | 'kilometros'>('bitacora')

  // Kilometraje
  const [kmRegistros, setKmRegistros] = useState<any[]>([])
  const [kmForm, setKmForm] = useState({ unidad_id: '', kilometraje: '', fecha: new Date().toISOString().split('T')[0], notas: '' })
  const [guardandoKm, setGuardandoKm] = useState(false)
  const [errorCarga, setErrorCarga] = useState('')

  useEffect(() => { cargar() }, [])

  async function cargar() {
    setLoading(true)
    const { data: unis, error: e1 } = await supabase.from('unidades').select('*').eq('activo', true).order('nombre')
    const { data: ops, error: e2 } = await supabase.from('operadores').select('*').eq('activo', true).order('nombre')
    const { data: regs, error: e3 } = await supabase.from('bitacora_unidades').select('*').order('fecha', { ascending: false })
    const { data: kms, error: e4 } = await supabase.from('kilometraje_unidades').select('*').order('fecha', { ascending: false })
    if (unis) setUnidades(unis)
    if (ops) setOperadores(ops)
    if (regs) setRegistros(regs)
    if (kms) setKmRegistros(kms)
    const errorCarga = e1 || e2 || e3 || e4
    if (errorCarga) console.error('Error cargando bitácora:', errorCarga)
    setErrorCarga(errorCarga ? 'No se pudo cargar toda la bitácora. Lo que ves puede estar incompleto; recarga la página.' : '')
    setLoading(false)
  }

  async function eliminar(id: string) {
    if (!confirm('¿Eliminar este registro?')) return
    const { error } = await supabase.from('bitacora_unidades').delete().eq('id', id)
    if (error) {
      console.error('Error eliminando registro de bitácora:', error)
      alert('❌ No se pudo eliminar el registro. Intenta de nuevo.')
      return
    }
    cargar()
  }

  async function guardarKm() {
    if (!kmForm.unidad_id || !kmForm.kilometraje || !kmForm.fecha) {
      alert('Completa unidad, kilometraje y fecha')
      return
    }
    setGuardandoKm(true)
    const { error } = await supabase.from('kilometraje_unidades').insert({
      unidad_id: kmForm.unidad_id,
      kilometraje: parseInt(kmForm.kilometraje),
      fecha: kmForm.fecha,
      notas: kmForm.notas || null
    })
    if (error) {
      console.error('Error guardando kilometraje:', error)
      setGuardandoKm(false)
      alert('❌ No se pudo guardar el kilometraje. Intenta de nuevo.')
      return
    }
    setKmForm({ unidad_id: '', kilometraje: '', fecha: new Date().toISOString().split('T')[0], notas: '' })
    setGuardandoKm(false)
    cargar()
  }

  // Intervalo de servicio por unidad (km)
  const CONFIG_UNIDADES: any = {
    'Avanza 1':  { intervalo: 10000, kmUltimoServicio: 20132 },
    'Avanza 2':  { intervalo: 10000, kmUltimoServicio: 1507 },
    'Urvan 1':   { intervalo: 10000, kmUltimoServicio: 228381 },
    'Urvan 2':   { intervalo: 10000, kmUltimoServicio: 156704 },
    'Hiace 1':   { intervalo: 10000, kmUltimoServicio: 356532 },
    'Sprinter 1':{ intervalo: 25000, kmUltimoServicio: 148779 },
    'Sprinter 2':{ intervalo: 25000, kmUltimoServicio: 97950 },
    'Sprinter 3':{ intervalo: 25000, kmUltimoServicio: 83608 },
  }

  function getDashboardKm() {
    return unidades.map(u => {
      const kmsU = kmRegistros.filter((k: any) => k.unidad_id === u.id).sort((a: any, b: any) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
      const ultimoKm = kmsU[0]
      const serviciosU = registros
        .filter((r: any) => r.unidad_id === u.id && r.categoria === 'Servicio' && r.kilometraje)
        .sort((a: any, b: any) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
      const ultimoServicio = serviciosU[0]
      const cfg = CONFIG_UNIDADES[u.nombre]
      const intervalo = cfg?.intervalo || 10000
      const kmActual = ultimoKm?.kilometraje || null
      const kmServicioBitacora = ultimoServicio?.kilometraje || null
      const kmServicioConfig = cfg?.kmUltimoServicio || null
      const kmServicio = (kmServicioBitacora && kmServicioBitacora > (kmServicioConfig || 0)) ? kmServicioBitacora : kmServicioConfig
      const kmSiguiente = kmServicio ? kmServicio + intervalo : null
      const kmRestantes = kmActual && kmSiguiente ? kmSiguiente - kmActual : null
      let alerta = ''
      if (kmRestantes !== null) {
        if (kmRestantes <= 300) alerta = 'rojo'
        else if (kmRestantes <= 1000) alerta = 'naranja'
        else if (kmRestantes <= 1500) alerta = 'amarillo'
      }
      return { ...u, ultimoKm, ultimoServicio, kmActual, kmSiguiente, kmServicio, kmRestantes, alerta, intervalo }
    })
  }

  const registrosFiltrados = registros.filter(r => {
    if (unidadFiltro && r.unidad_id !== unidadFiltro) return false
    if (categoriaFiltro && r.categoria !== categoriaFiltro) return false
    return true
  })

  const dashboard = getDashboardKm()

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#14213D] p-3 md:p-4">
      <div className="max-w-7xl mx-auto">

        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-semibold">Bitácora de Unidades</h1>
            <p className="text-[#6B7A90] text-sm">Historial de mantenimiento y eventos</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setVista('bitacora')}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${vista === 'bitacora' ? 'bg-[#1F3F66] text-white' : 'bg-[#F1F4F8] text-[#6B7A90] hover:text-[#1F3F66]'}`}>
              📋 Bitácora
            </button>
            <button onClick={() => setVista('kilometros')}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${vista === 'kilometros' ? 'bg-[#1F3F66] text-white' : 'bg-[#F1F4F8] text-[#6B7A90] hover:text-[#1F3F66]'}`}>
              🚗 Kilómetros
            </button>
          </div>
        </div>

        {errorCarga && (
          <div className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-xl p-4 mb-4">{errorCarga}</div>
        )}

        {/* VISTA BITÁCORA */}
        {vista === 'bitacora' && (
          <>
            {/* Filtros + botón nuevo */}
            <div className="bg-white rounded-xl p-4 mb-4 flex flex-wrap gap-3 items-center">
              <select value={unidadFiltro} onChange={e => setUnidadFiltro(e.target.value)}
                className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]">
                <option value="">Todas las unidades</option>
                {unidades.map(u => <option key={u.id} value={u.id}>{u.nombre}</option>)}
              </select>
              <select value={categoriaFiltro} onChange={e => setCategoriaFiltro(e.target.value)}
                className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]">
                <option value="">Todas las categorías</option>
                {CATEGORIAS.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <div className="ml-auto">
                <button onClick={() => setModal({})}
                  className="bg-[#1F3F66] hover:bg-[#183252] px-4 py-2 rounded-lg text-sm font-medium text-white">
                  + Nuevo registro
                </button>
              </div>
            </div>

            {/* Tabla de registros */}
            {loading ? <p className="text-[#6B7A90]">Cargando...</p> : (
              <div className="bg-white rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#E3E8EF] text-[#6B7A90] text-xs">
                        <th className="px-4 py-3 text-left">Fecha</th>
                        <th className="px-4 py-3 text-left">Unidad</th>
                        <th className="px-4 py-3 text-left">Categoría</th>
                        <th className="px-4 py-3 text-left">Detalles</th>
                        <th className="px-4 py-3 text-left">Reporta</th>
                        <th className="px-4 py-3 text-right">Km</th>
                        <th className="px-4 py-3 text-right">Costo</th>
                        <th className="px-4 py-3 text-left">Taller</th>
                        <th className="px-4 py-3 text-left">Recomendaciones</th>
                        <th className="px-4 py-3"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {registrosFiltrados.length === 0 ? (
                        <tr><td colSpan={10} className="text-center text-[#8592A6] py-12">No hay registros</td></tr>
                      ) : registrosFiltrados.map((r, i) => {
                        const catColor = CAT_COLOR[r.categoria] || 'bg-[#E3E8EF] text-[#4A5A70]'
                        return (
                          <tr key={r.id} className={`border-b border-[#E3E8EF] hover:bg-[#F5F7FA] ${i % 2 === 0 ? '' : 'bg-[#F5F7FA]'}`}>
                            <td className="px-4 py-3 text-[#4A5A70] text-xs whitespace-nowrap">{formatFecha(r.fecha)}</td>
                            <td className="px-4 py-3 font-medium text-[#14213D] whitespace-nowrap">{unidades.find((u:any) => u.id === r.unidad_id)?.nombre || '—'}</td>
                            <td className="px-4 py-3">
                              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${catColor}`}>{r.categoria}</span>
                            </td>
                            <td className="px-4 py-3 text-[#4A5A70] text-xs max-w-xs">
                              <div className="line-clamp-2">{r.detalles}</div>
                            </td>
                            <td className="px-4 py-3 text-[#6B7A90] text-xs whitespace-nowrap">{r.reporta || '—'}</td>
                            <td className="px-4 py-3 text-right text-[#6B7A90] text-xs whitespace-nowrap">
                              {r.kilometraje ? r.kilometraje.toLocaleString() : '—'}
                            </td>
                            <td className="px-4 py-3 text-right text-green-600 text-xs whitespace-nowrap">
                              {r.costo ? `$${parseFloat(r.costo).toLocaleString()}` : '—'}
                            </td>
                            <td className="px-4 py-3 text-[#6B7A90] text-xs max-w-[120px]">
                              <div className="truncate">{r.taller_mecanico || '—'}</div>
                            </td>
                            <td className="px-4 py-3 text-[#6B7A90] text-xs max-w-[150px]">
                              <div className="line-clamp-2">{r.recomendaciones || '—'}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex gap-2">
                                <button onClick={() => setModal(r)} className="text-[#8592A6] hover:text-[#183252] text-xs">✏️</button>
                                <button onClick={() => eliminar(r.id)} className="text-[#8592A6] hover:text-red-600 text-xs">🗑</button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {/* VISTA KILÓMETROS */}
        {vista === 'kilometros' && (
          <>
            {/* Dashboard de unidades */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-6">
              {dashboard.map(u => (
                <div key={u.id} className={`bg-white rounded-xl p-4 border ${
                  u.alerta === 'rojo' ? 'border-red-600' :
                  u.alerta === 'naranja' ? 'border-orange-500' :
                  u.alerta === 'amarillo' ? 'border-yellow-500' :
                  'border-[#E3E8EF]'
                }`}>
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-semibold text-[#14213D]">{u.nombre}</span>
                    {u.alerta === 'rojo' && <span className="text-xs bg-red-100 text-red-800 px-2 py-0.5 rounded-full">🔴 Urgente</span>}
                    {u.alerta === 'naranja' && <span className="text-xs bg-orange-100 text-orange-800 px-2 py-0.5 rounded-full">🟠 Próximo</span>}
                    {u.alerta === 'amarillo' && <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded-full">🟡 Atención</span>}
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-[#6B7A90]">Km actual</span>
                      <span className="font-medium text-[#14213D]">{u.kmActual ? u.kmActual.toLocaleString() : '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#6B7A90]">Último servicio</span>
                      <span className="text-[#4A5A70] text-xs">{u.ultimoServicio ? `${u.ultimoServicio.kilometraje?.toLocaleString()} km` : '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#6B7A90]">Próximo servicio</span>
                      <span className="text-[#4A5A70] text-xs">{u.kmSiguiente ? `${u.kmSiguiente.toLocaleString()} km` : '—'}</span>
                    </div>
                    <div className="flex justify-between border-t border-[#E3E8EF] pt-2">
                      <span className="text-[#6B7A90]">Km restantes</span>
                      <span className={`font-bold ${
                        u.alerta === 'rojo' ? 'text-red-600' :
                        u.alerta === 'naranja' ? 'text-orange-600' :
                        u.alerta === 'amarillo' ? 'text-yellow-600' :
                        'text-green-600'
                      }`}>
                        {u.kmRestantes !== null ? u.kmRestantes.toLocaleString() : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#6B7A90]">Intervalo</span>
                      <span className="text-[#8592A6] text-xs">c/ {u.intervalo.toLocaleString()} km</span>
                    </div>
                    {u.ultimoKm && (
                      <div className="text-xs text-[#9AA7B8] text-right">
                        Actualizado: {formatFecha(u.ultimoKm.fecha)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Formulario para registrar nuevo kilometraje */}
            <div className="bg-white rounded-xl p-5 mb-6">
              <h3 className="text-sm font-semibold text-[#4A5A70] mb-4">Registrar kilometraje</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="text-xs text-[#6B7A90] block mb-1">Unidad</label>
                  <select value={kmForm.unidad_id} onChange={e => setKmForm({...kmForm, unidad_id: e.target.value})}
                    className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]">
                    <option value="">— Seleccionar —</option>
                    {unidades.map(u => <option key={u.id} value={u.id}>{u.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-[#6B7A90] block mb-1">Kilometraje</label>
                  <input type="number" placeholder="ej. 150000" value={kmForm.kilometraje}
                    onChange={e => setKmForm({...kmForm, kilometraje: e.target.value})}
                    className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
                </div>
                <div>
                  <label className="text-xs text-[#6B7A90] block mb-1">Fecha</label>
                  <input type="date" value={kmForm.fecha}
                    onChange={e => setKmForm({...kmForm, fecha: e.target.value})}
                    className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
                </div>
                <div>
                  <label className="text-xs text-[#6B7A90] block mb-1">Notas</label>
                  <input type="text" placeholder="Opcional" value={kmForm.notas}
                    onChange={e => setKmForm({...kmForm, notas: e.target.value})}
                    className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
                </div>
              </div>
              <button onClick={guardarKm} disabled={guardandoKm}
                className="mt-4 bg-[#1F3F66] hover:bg-[#183252] px-5 py-2 rounded-lg text-sm font-medium disabled:opacity-50 text-white">
                {guardandoKm ? 'Guardando...' : '💾 Guardar kilometraje'}
              </button>
            </div>

            {/* Historial de kilometrajes */}
            <div className="bg-white rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-[#E3E8EF]">
                <h3 className="text-sm font-semibold text-[#4A5A70]">Historial de kilometrajes</h3>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E3E8EF] text-[#6B7A90] text-xs">
                    <th className="px-4 py-3 text-left">Fecha</th>
                    <th className="px-4 py-3 text-left">Unidad</th>
                    <th className="px-4 py-3 text-right">Kilometraje</th>
                    <th className="px-4 py-3 text-left">Notas</th>
                  </tr>
                </thead>
                <tbody>
                  {kmRegistros.length === 0 ? (
                    <tr><td colSpan={4} className="text-center text-[#8592A6] py-8">No hay registros</td></tr>
                  ) : kmRegistros.slice(0, 30).map((k, i) => (
                    <tr key={k.id} className={`border-b border-[#E3E8EF] ${i % 2 === 0 ? '' : 'bg-[#F5F7FA]'}`}>
                      <td className="px-4 py-2 text-[#4A5A70] text-xs">{formatFecha(k.fecha)}</td>
                      <td className="px-4 py-2 font-medium">{unidades.find((u:any) => u.id === k.unidad_id)?.nombre || '—'}</td>
                      <td className="px-4 py-2 text-right font-bold text-green-600">{k.kilometraje?.toLocaleString()}</td>
                      <td className="px-4 py-2 text-[#6B7A90] text-xs">{k.notas || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {modal !== null && (
        <ModalRegistro
          unidades={unidades}
          operadores={operadores}
          registro={modal.id ? modal : null}
          onClose={() => setModal(null)}
          onSave={() => { setModal(null); cargar() }}
        />
      )}
    </div>
  )
}