'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@supabase/supabase-js'
import { FIJOS } from '@/lib/operadores'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)


export default function Vacaciones() {
  const [operadores, setOperadores] = useState<any[]>([])
  const [vacaciones, setVacaciones] = useState<any[]>([])
  const [operadorId, setOperadorId] = useState('')
  const [fechaInicio, setFechaInicio] = useState('')
  const [fechaFin, setFechaFin] = useState('')
  const [nota, setNota] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [esError, setEsError] = useState(false)

  useEffect(() => { cargar() }, [])

  // Los avisos de éxito se quitan solos; los errores se quedan hasta la
  // siguiente acción para que no pasen desapercibidos.
  function avisar(texto: string, error = false) {
    setMensaje(texto)
    setEsError(error)
    // Solo se borra si sigue siendo el mismo aviso; así un aviso viejo no
    // borra un error que apareció después.
    if (!error) setTimeout(() => setMensaje(m => m === texto ? '' : m), 3000)
  }

  async function cargar() {
    const { data: ops, error: errOps } = await supabase
      .from('operadores')
      .select('*')
      .eq('activo', true)
      .order('nombre')
    if (ops) {
      const fijos = ops.filter(o => FIJOS.includes(o.nombre))
      setOperadores(fijos)
      if (fijos.length > 0) setOperadorId(actual => actual || fijos[0].id)
    }

    const { data: vac, error: errVac } = await supabase
      .from('vacaciones')
      .select('*, operadores(nombre)')
      .order('fecha_inicio', { ascending: false })
    if (vac) setVacaciones(vac)

    if (errOps || errVac) {
      console.error('Error cargando vacaciones:', errOps || errVac)
      avisar('❌ No se pudieron cargar los datos. Recarga la página.', true)
    }
  }

  async function agregar() {
    if (!operadorId || !fechaInicio || !fechaFin) {
      avisar('⚠️ Completa todos los campos', true)
      return
    }
    if (fechaFin < fechaInicio) {
      avisar('⚠️ La fecha fin no puede ser anterior a la fecha inicio', true)
      return
    }
    setGuardando(true)
    const { error } = await supabase.from('vacaciones').insert({
      operador_id: operadorId,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      nota
    })
    if (error) {
      console.error('Error registrando vacaciones:', error)
      setGuardando(false)
      // Se conservan los datos capturados para poder reintentar.
      avisar('❌ No se pudieron registrar las vacaciones. Intenta de nuevo.', true)
      return
    }
    setFechaInicio('')
    setFechaFin('')
    setNota('')
    await cargar()
    setGuardando(false)
    avisar('✓ Vacaciones registradas')
  }

  async function eliminar(v: { id: string; fecha_inicio: string; fecha_fin: string; operadores?: { nombre?: string } }) {
    const quien = v.operadores?.nombre || 'este operador'
    if (!confirm(`¿Eliminar las vacaciones de ${quien} (${formatFecha(v.fecha_inicio)} → ${formatFecha(v.fecha_fin)})?`)) return
    const { error } = await supabase.from('vacaciones').delete().eq('id', v.id)
    if (error) {
      console.error('Error eliminando vacaciones:', error)
      avisar('❌ No se pudieron eliminar las vacaciones. Intenta de nuevo.', true)
      return
    }
    setVacaciones(actuales => actuales.filter(x => x.id !== v.id))
    avisar('✓ Vacaciones eliminadas')
  }

  function formatFecha(f: string) {
    const [y, m, d] = f.split('-')
    const meses = ['','Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
    return `${parseInt(d)} ${meses[parseInt(m)]} ${y}`
  }

  // Verificar quién está de vacaciones hoy
  const hoy = new Date().toISOString().split('T')[0]
  const enVacacionesHoy = vacaciones.filter(v =>
    v.fecha_inicio <= hoy && v.fecha_fin >= hoy
  )

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#14213D] p-3 md:p-4">
      <div className="max-w-2xl mx-auto space-y-6">

        <div>
          <h1 className="text-2xl font-semibold">Vacaciones</h1>
          <p className="text-[#6B7A90] text-sm">Registro de períodos de vacaciones</p>
        </div>

        {mensaje && (
          <div className={`px-4 py-2 rounded-lg text-sm border ${esError ? 'bg-red-50 border-red-200 text-red-800' : 'bg-[#E8EEF6] border-[#9FB3CC] text-[#1F3F66]'}`}>
            {mensaje}
          </div>
        )}

        {/* Quién está de vacaciones hoy */}
        {enVacacionesHoy.length > 0 && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
            <p className="text-blue-700 text-sm font-semibold mb-2">🏖️ De vacaciones hoy:</p>
            {enVacacionesHoy.map(v => (
              <p key={v.id} className="text-blue-800 text-sm">
                • {v.operadores?.nombre} — hasta el {formatFecha(v.fecha_fin)}
              </p>
            ))}
          </div>
        )}

        {/* Formulario */}
        <div className="bg-white rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-semibold text-[#4A5A70]">Registrar vacaciones</h2>

          <div>
            <label className="text-xs text-[#6B7A90] block mb-1">Operador</label>
            <select value={operadorId} onChange={e => setOperadorId(e.target.value)}
              className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D] w-full">
              {operadores.map(o => <option key={o.id} value={o.id}>{o.nombre}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-[#6B7A90] block mb-1">Fecha inicio</label>
              <input type="date" value={fechaInicio} onChange={e => setFechaInicio(e.target.value)}
                className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D] w-full" />
            </div>
            <div>
              <label className="text-xs text-[#6B7A90] block mb-1">Fecha fin</label>
              <input type="date" value={fechaFin} min={fechaInicio || undefined} onChange={e => setFechaFin(e.target.value)}
                className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D] w-full" />
            </div>
          </div>

          <div>
            <label className="text-xs text-[#6B7A90] block mb-1">Nota (opcional)</label>
            <input placeholder="ej. Vacaciones de verano" value={nota} onChange={e => setNota(e.target.value)}
              className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D] w-full" />
          </div>

          <button onClick={agregar} disabled={guardando}
            className="bg-[#1F3F66] hover:bg-[#183252] px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50 w-full text-white">
            {guardando ? 'Guardando...' : 'Registrar vacaciones'}
          </button>
        </div>

        {/* Lista de vacaciones */}
        {vacaciones.length > 0 && (
          <div className="bg-white rounded-xl p-4">
            <h2 className="text-sm font-semibold text-[#4A5A70] mb-3">Períodos registrados</h2>
            <div className="space-y-2">
              {vacaciones.map(v => {
                const activo = v.fecha_inicio <= hoy && v.fecha_fin >= hoy
                const pasado = v.fecha_fin < hoy
                return (
                  <div key={v.id} className={`flex items-center justify-between rounded-lg px-3 py-2 ${activo ? 'bg-blue-50 border border-blue-200' : pasado ? 'bg-[#F1F4F8] opacity-60' : 'bg-[#F1F4F8]'}`}>
                    <div>
                      <span className="font-medium text-sm">{v.operadores?.nombre}</span>
                      <span className="text-[#6B7A90] text-sm mx-2">·</span>
                      <span className="text-[#4A5A70] text-sm">{formatFecha(v.fecha_inicio)} → {formatFecha(v.fecha_fin)}</span>
                      {v.nota && <span className="text-[#8592A6] text-xs ml-2">({v.nota})</span>}
                      {activo && <span className="ml-2 text-xs text-blue-600">🏖️ Activo</span>}
                    </div>
                    <button onClick={() => eliminar(v)} title="Eliminar"
                      className="text-[#8592A6] hover:text-red-600 text-lg ml-4">×</button>
                  </div>
                )
              })}
            </div>
          </div>
        )}

      </div>
    </div>
  )
}