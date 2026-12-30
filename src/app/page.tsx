'use client'
import { useState, useEffect, useRef, Fragment } from 'react'
import { createClient } from '@supabase/supabase-js'
import { recomendar, ICONO_NIVEL, addDias, type Recomendacion } from '@/lib/recomendador'
import { mensajeOperador } from '@/lib/mensajeOperador'
import { FIJOS, ordenarOperadores, grupoWhatsApp } from '@/lib/operadores'
import { companeros, horaBonita } from '@/lib/transbordo'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

const TIPO_COLOR: any = {
  tour:     'bg-purple-100 text-purple-800',
  transfer: 'bg-blue-100 text-blue-800',
  renta:    'bg-amber-100 text-amber-800',
  local:    'bg-green-100 text-green-800',
  oficina:  'bg-gray-200 text-gray-800',
}

// Franja de color a la izquierda y encabezado de cada servicio,
// para que se distinga uno de otro de un vistazo.
const TIPO_FRANJA: any = {
  tour:     'border-l-purple-500',
  transfer: 'border-l-blue-500',
  renta:    'border-l-amber-500',
  local:    'border-l-green-500',
  oficina:  'border-l-gray-400',
}
const TIPO_FONDO: any = {
  tour:     'bg-purple-50',
  transfer: 'bg-blue-50',
  renta:    'bg-amber-50',
  local:    'bg-green-50',
  oficina:  'bg-gray-50',
}

const TIPO_EMOJI: any = {
  tour: '🗺️', transfer: '🚐', renta: '🔑', local: '🏙️', oficina: '🏢'
}

const TIPO_BG: any = {
  tour:     'bg-purple-100 text-purple-800',
  transfer: 'bg-blue-100 text-blue-800',
  renta:    'bg-amber-100 text-amber-800',
  local:    'bg-green-100 text-green-800',
  oficina:  'bg-[#E3E8EF] text-[#4A5A70]',
}

const DESTINOS_TOUR = [
  'CATEMACO', 'TAJIN', 'XALAPA', 'ORIZABA', 'CEMPOALA',
  'ROCA', 'ALVARADO', 'CAFE', 'DUNAS', 'RAFTING',
  'PUEBLA', 'DUERME EN PUEBLA'
]


// Campo de hora: si ya trae un texto libre ("5:00 am") se respeta como
// texto; si está vacío o es HH:MM se usa el selector de hora.
function CampoHora({ value, onChange, placeholder }: any) {
  const libre = value && !/^\d{2}:\d{2}$/.test(value)
  return (
    <input type={libre ? 'text' : 'time'} placeholder={placeholder} value={value || ''}
      onChange={e => onChange(e.target.value)}
      className="w-full bg-white border border-sky-200 rounded-lg px-2 py-2 text-sm text-[#14213D]" />
  )
}

// Bloque resaltado con la hora y el lugar donde se recoge al primer cliente.
function BloqueRecoleccion({ a, onChange, conFin }: any) {
  return (
    <div className="bg-sky-50 border border-sky-200 rounded-lg p-2">
      <p className="text-[11px] font-semibold text-sky-700 uppercase tracking-wide mb-1">📍 Recolección</p>
      <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-2">
        <CampoHora value={a.hora_inicio} placeholder="Hora" onChange={(v: string) => onChange(a.id, 'hora_inicio', v)} />
        <input placeholder="Hotel / lugar del 1er cliente" value={a.lugar_inicio || ''}
          onChange={e => onChange(a.id, 'lugar_inicio', e.target.value)}
          className="w-full bg-white border border-sky-200 rounded-lg px-2.5 py-2 text-sm text-[#14213D]" />
        {conFin && (
          <>
            <span className="text-[11px] text-sky-700 self-center">Termina</span>
            <CampoHora value={a.hora_fin} placeholder="Si se sabe" onChange={(v: string) => onChange(a.id, 'hora_fin', v)} />
          </>
        )}
      </div>
    </div>
  )
}

function FilaAsignacion({ a, operadores, unidades, onChange, onDelete, recos, onCopiarMensaje, numero, camionetas = 1 }: any) {
  const recosArr: Recomendacion[] = recos || []
  const elegida = recosArr.find(r => r.operador_id === a.operador_id)
  // Operadores en el orden recomendado; los que no salen en la lista
  // (por ejemplo inactivos) se agregan al final.
  const ordenados = recosArr.length
    ? [...recosArr.map(r => operadores.find((o: any) => o.id === r.operador_id)).filter(Boolean),
       ...operadores.filter((o: any) => !recosArr.some(r => r.operador_id === o.id))]
    : operadores

  function elegirOperador(val: string) {
    const r = recosArr.find(x => x.operador_id === val)
    if (r?.nivel === 'no_disponible' &&
        !confirm(`${r.nombre}: ${r.razones[0]}\n\n¿Asignarlo de todos modos?`)) return
    if (r?.autorizar && a.tipo === 'tour') {
      if (!confirm(`${r.nombre}: ${r.autorizar}\nNo se recomienda mandarlo a tour porque no va a dormir lo suficiente.\n\n¿Autorizar de todos modos?`)) return
      onChange(a.id, 'autorizacion', `${r.autorizar} · autorizado el ${new Date().toLocaleString('es-MX')}`)
    } else if (a.autorizacion) {
      onChange(a.id, 'autorizacion', '')
    }
    onChange(a.id, 'operador_id', val)
  }

  return (
    <div className={`bg-white rounded-xl border border-[#C9D3E0] border-l-[6px] ${TIPO_FRANJA[a.tipo] || 'border-l-gray-400'} shadow-sm overflow-hidden`}>
      {/* Encabezado: número, servicio, mensaje al operador y quitar */}
      <div className={`flex items-center gap-2 px-3 py-2 border-b border-[#E3E8EF] ${TIPO_FONDO[a.tipo] || 'bg-gray-50'}`}>
        {numero && <span className="w-6 h-6 shrink-0 rounded-full bg-[#1F3F66] text-white text-xs font-bold flex items-center justify-center">{numero}</span>}
        <span className={`text-xs font-semibold px-2 py-1 rounded-full ${TIPO_COLOR[a.tipo]}`}>{a.tipo}</span>
        <span className="text-sm font-bold text-[#14213D] truncate">{
          a.tipo === 'tour' ? (a.destino || 'Tour sin destino')
          : a.tipo === 'renta' ? (a.cliente || 'Renta')
          : a.tipo === 'transfer' ? (a.nota || 'Transfer')
          : a.tipo === 'local' ? 'Tour local' : 'Oficina'}</span>
        {camionetas > 1 && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-600 text-white shrink-0">🚐 {camionetas} camionetas</span>}
        {onCopiarMensaje && (
          <button onClick={() => onCopiarMensaje(a)} title="Copia el mensaje para el operador y abre su grupo de WhatsApp"
            className="ml-auto bg-emerald-700 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">
            💬 Mensaje operador
          </button>
        )}
        <button onClick={() => onDelete(a.id, a.isNew)} aria-label="Quitar asignación"
          className={`${onCopiarMensaje ? '' : 'ml-auto'} w-8 h-8 rounded-lg text-[#8592A6] hover:text-red-600 hover:bg-red-50 text-xl leading-none`}>×</button>
      </div>

      <div className="p-3 space-y-2.5">
      {/* Datos: en el celular, dos columnas con su nombre arriba */}
      <div className="grid grid-cols-2 md:grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2">
        {a.tipo === 'tour' && (
          <>
            <label className="block">
              <span className="block text-[11px] text-[#6B7A90] mb-0.5">Destino</span>
              <select value={a.destino || ''} onChange={e => onChange(a.id, 'destino', e.target.value)} className="w-full bg-white border border-[#C9D3E0] rounded-lg px-2.5 py-2 text-sm text-[#14213D]">
                <option value="">Elegir…</option>
                {DESTINOS_TOUR.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="block text-[11px] text-[#6B7A90] mb-0.5">Pax</span>
              <input type="number" inputMode="numeric" placeholder="0" value={a.pax || ''} onChange={e => onChange(a.id, 'pax', parseInt(e.target.value))} className="w-full bg-white border border-[#C9D3E0] rounded-lg px-2.5 py-2 text-sm text-[#14213D]" />
            </label>
          </>
        )}
        {a.tipo === 'transfer' && (
          <label className="block col-span-2 md:col-span-1">
            <span className="block text-[11px] text-[#6B7A90] mb-0.5">Notas</span>
            <input placeholder="Notas" value={a.nota || ''} onChange={e => onChange(a.id, 'nota', e.target.value)} className="w-full bg-white border border-[#C9D3E0] rounded-lg px-2.5 py-2 text-sm text-[#14213D]" />
          </label>
        )}
        {a.tipo === 'renta' && (
          <label className="block col-span-2 md:col-span-1">
            <span className="block text-[11px] text-[#6B7A90] mb-0.5">Cliente</span>
            <input placeholder="Cliente" value={a.cliente || ''} onChange={e => onChange(a.id, 'cliente', e.target.value)} className="w-full bg-white border border-[#C9D3E0] rounded-lg px-2.5 py-2 text-sm text-[#14213D]" />
          </label>
        )}
        <label className="block col-span-2 md:col-span-1">
          <span className="block text-[11px] text-[#6B7A90] mb-0.5">Operador</span>
          <select value={a.operador_id || ''} onChange={e => elegirOperador(e.target.value)} className="w-full bg-white border border-[#C9D3E0] rounded-lg px-2.5 py-2 text-sm text-[#14213D]">
            <option value="" disabled>Elegir…</option>
            {ordenados.map((o: any) => {
              const r = recosArr.find(x => x.operador_id === o.id)
              const motivo = r && r.nivel !== 'recomendado' && r.nivel !== 'ok' ? ` · ${r.autorizar || r.razones[0]}` : ''
              return <option key={o.id} value={o.id}>{r ? ICONO_NIVEL[r.nivel] + ' ' : ''}{o.nombre}{motivo}</option>
            })}
          </select>
        </label>
        <label className="block col-span-2 md:col-span-1">
          <span className="block text-[11px] text-[#6B7A90] mb-0.5">Unidad</span>
          <select value={a.unidad_id || ''} onChange={e => onChange(a.id, 'unidad_id', e.target.value)} className="w-full bg-white border border-[#C9D3E0] rounded-lg px-2.5 py-2 text-sm text-[#14213D]">
            <option value="" disabled>Elegir…</option>
            {unidades.map((u: any) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </select>
        </label>
      </div>

      {(a.tipo === 'tour' || a.tipo === 'transfer' || a.tipo === 'renta') && (
        <BloqueRecoleccion a={a} onChange={onChange} conFin={a.tipo === 'renta'} />
      )}

      {elegida && (
        <div className={`text-[11px] ${elegida.nivel === 'evitar' || elegida.nivel === 'no_disponible' ? 'text-amber-700' : 'text-[#6B7A90]'}`}>
          {ICONO_NIVEL[elegida.nivel]} {elegida.nombre}: {elegida.razones.join(' · ')}
        </div>
      )}
      {a.autorizacion && (
        <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
          ✔ Autorizado aunque no se recomendaba: {a.autorizacion}
        </div>
      )}
      </div>
    </div>
  )
}

export default function Home() {
  const [operadores, setOperadores] = useState<any[]>([])
  const [unidades, setUnidades] = useState<any[]>([])
  const [fecha, setFecha] = useState(new Date().toISOString().split('T')[0])
  const [nuevas, setNuevas] = useState<any[]>([])
  const [guardadas, setGuardadas] = useState<any[]>([])
  const [transbordos, setTransbordos] = useState<any[]>([])
  const [guardando, setGuardando] = useState(false)
  const [guardandoEdicion, setGuardandoEdicion] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [esError, setEsError] = useState(false)
  const [refreshTimeline, setRefreshTimeline] = useState(0)
  // Asignaciones de los 16 días anteriores y del propio día, para recomendar operadores
  const [historialReco, setHistorialReco] = useState<any[]>([])

  useEffect(() => { cargarDatos() }, [])
  useEffect(() => { if (fecha) { cargarGuardadas(); cargarHistorialReco() } }, [fecha])

  async function cargarHistorialReco() {
    const { data, error } = await supabase
      .from('asignaciones')
      .select('id, fecha, tipo, destino, operador_id, hora_inicio, hora_fin')
      .gte('fecha', addDias(fecha, -16))
      .lte('fecha', fecha)
    if (error) { console.error('Error cargando historial para recomendar:', error); return }
    setHistorialReco(data || [])
  }

  function recosPara(a: any) {
    // Lo que ya está en pantalla sin guardar también cuenta como "ocupado".
    const enPantalla = nuevas.filter(n => n.id !== a.id && n.operador_id)
      .map(n => ({ id: n.id, fecha, tipo: n.tipo, destino: n.destino, operador_id: n.operador_id }))
    return recomendar({
      operadores, fecha, tipo: a.tipo, destino: a.destino, excluirId: a.id,
      historial: [...historialReco, ...enPantalla],
    })
  }

  async function copiarMensaje(a: any) {
    const r = mensajeOperador({
      tipo: a.tipo, fecha, destino: a.destino,
      hora_inicio: a.hora_inicio, hora_fin: a.hora_fin, lugar_inicio: a.lugar_inicio,
      cliente: a.cliente,
      operador: a.operadores?.nombre || operadores.find(o => o.id === a.operador_id)?.nombre || '',
      unidad: a.unidades?.nombre || unidades.find(u => u.id === a.unidad_id)?.nombre || '',
    })
    if (!r.texto) { avisar(`⚠️ ${r.falta}. Complétalo y vuelve a intentar.`, true); return }
    const nombre = a.operadores?.nombre || operadores.find(o => o.id === a.operador_id)?.nombre || ''
    // Tour en 2 camionetas: se agrega el transbordo al mensaje
    const nom = (id: string) => { const x = guardadas.find(g => g.id === id); return `*${(x?.operadores?.nombre || operadores.find(o => o.id === x?.operador_id)?.nombre || 'su compañero')}* (${(x?.unidades?.nombre || unidades.find(u => u.id === x?.unidad_id)?.nombre || '').toUpperCase()})` }
    const extra = transbordos.filter(t => t.recoge_id === a.id || t.entrega_a_id === a.id).map((t: any) => t.recoge_id === a.id
      ? `🔁 Este tour va en 2 camionetas: usted recoge ${t.pasajeros.length} reserva(s) de ${nom(t.entrega_a_id)} y se las entrega en *${t.hotel}* a las *${horaBonita(t.hora)}*. Los pasajeros vienen en su sobre de la app.`
      : `🔁 Este tour va en 2 camionetas: ${nom(t.recoge_id)} le entrega ${t.pasajeros.length} reserva(s) en *${t.hotel}* a las *${horaBonita(t.hora)}*.`)
    if (extra.length) r.texto = r.texto.replace('Favor de confirmar el servicio', extra.join('\n\n') + '\n\nFavor de confirmar el servicio')
    const grupo = grupoWhatsApp(nombre)
    let copiado = true
    try { await navigator.clipboard.writeText(r.texto) } catch { copiado = false }
    // Abre el grupo de WhatsApp del operador para solo pegar y enviar
    if (grupo) window.open(grupo, '_blank')
    if (!copiado) { avisar('⚠️ No se pudo copiar el mensaje. Intenta de nuevo.', true); return }
    avisar(grupo
      ? `💬 Mensaje para ${nombre} copiado. Se abrió su grupo de WhatsApp: pega y envía.`
      : `💬 Mensaje para ${nombre || 'el operador'} copiado (no tiene grupo guardado)`)
  }

  // Los avisos de éxito se quitan solos; los errores se quedan hasta la
  // siguiente acción para que no pasen desapercibidos.
  function avisar(texto: string, error = false) {
    setMensaje(texto)
    setEsError(error)
    // Solo se borra si sigue siendo el mismo aviso; así un aviso viejo no
    // borra un error que apareció después.
    if (!error) setTimeout(() => setMensaje(m => m === texto ? '' : m), 3000)
  }

  async function cargarDatos() {
    const { data: ops, error: errOps } = await supabase.from('operadores').select('*').eq('activo', true).order('nombre')
    const { data: unis, error: errUnis } = await supabase.from('unidades').select('*').eq('activo', true).order('nombre')
    if (ops) setOperadores(ordenarOperadores(ops))
    if (unis) setUnidades(unis)
    if (errOps || errUnis) {
      console.error('Error cargando catálogos:', errOps || errUnis)
      avisar('❌ No se pudieron cargar operadores y unidades. Recarga la página.', true)
    }
  }

  async function cargarGuardadas() {
    const { data, error } = await supabase
      .from('asignaciones')
      .select('*, operadores(nombre), unidades(nombre)')
      .eq('fecha', fecha)
      .order('tipo')
    if (error) {
      console.error('Error cargando asignaciones:', error)
      avisar('❌ No se pudieron cargar las asignaciones de este día. Recarga la página.', true)
      return
    }
    if (data) {
      setGuardadas(data.map((a: any) => {
        if (a.tipo === 'renta' && a.nota?.startsWith('Cliente:')) {
          const partes = a.nota.split('|')
          return { ...a, cliente: partes[0].replace('Cliente:', '').trim(), nota: partes.slice(1).join('|').trim() }
        }
        return a
      }))
    }
    const tb = await supabase.from('transbordos').select('*').eq('fecha', fecha)
    setTransbordos(tb.data || [])
  }

  function agregarFila(tipo: string) {
    setNuevas([...nuevas, {
      id: 'new-' + Date.now(), tipo, fecha,
      operador_id: '',
      unidad_id: '',
      destino: '', pax: 2, hora_inicio: '', hora_fin: '', nota: '', cliente: '',
      lugar_inicio: '', autorizacion: '',
      isNew: true
    }])
  }

  function actualizarNueva(id: string, campo: string, valor: any) {
    setNuevas(prev => prev.map(a => a.id !== id ? a : { ...a, [campo]: valor }))
  }

  function actualizarGuardada(id: string, campo: string, valor: any) {
    setGuardadas(prev => prev.map(a => {
      if (a.id !== id) return a
      const updated = { ...a, [campo]: valor }
      if (campo === 'operador_id') updated.operadores = { nombre: operadores.find(o => o.id === valor)?.nombre || '' }
      if (campo === 'unidad_id') updated.unidades = { nombre: unidades.find(u => u.id === valor)?.nombre || '' }
      return updated
    }))
  }

  async function eliminarNueva(id: string) {
    setNuevas(nuevas.filter(a => a.id !== id))
  }

  async function eliminarGuardada(id: string) {
    const a = guardadas.find(x => x.id === id)
    const detalle = [a?.tipo, a?.destino, a?.operadores?.nombre].filter(Boolean).join(' · ')
    if (!confirm(`¿Eliminar esta asignación guardada${detalle ? ` (${detalle})` : ''}? No se puede deshacer.`)) return
    const { error } = await supabase.from('asignaciones').delete().eq('id', id)
    if (error) {
      console.error('Error eliminando asignación:', error)
      avisar('❌ No se pudo eliminar la asignación. Intenta de nuevo.', true)
      return
    }
    setGuardadas(actuales => actuales.filter(x => x.id !== id))
    setRefreshTimeline(x => x + 1)
    avisar('✓ Asignación eliminada')
  }

  // Mientras no existan en Supabase las columnas nuevas (lugar_inicio y
  // autorizacion), se guarda sin ellas para no frenar la operación.
  function faltanColumnas(error: any) {
    const m = String(error?.message || '')
    return m.includes('lugar_inicio') || m.includes('autorizacion')
  }
  function sinColumnasNuevas(fila: any) {
    const { lugar_inicio, autorizacion, ...resto } = fila
    return resto
  }

  function buildNota(a: any) {
    if (a.tipo === 'renta' && a.cliente) {
      return `Cliente:${a.cliente}${a.nota ? '|' + a.nota : ''}`
    }
    return a.nota || ''
  }

  async function guardar() {
    if (nuevas.length === 0) return
    setGuardando(true)
    // Se insertan todas en una sola petición: si falla, no se guarda
    // ninguna y las filas se quedan en pantalla para reintentar.
    const filas = nuevas.map(a => {
      const { isNew, id, operadores: _, unidades: __, cliente, ...data } = a
      return { ...data, fecha, nota: buildNota(a) }
    })
    let { error } = await supabase.from('asignaciones').insert(filas)
    let sinColumnas = false
    if (error && faltanColumnas(error)) {
      sinColumnas = true
      ;({ error } = await supabase.from('asignaciones').insert(filas.map(sinColumnasNuevas)))
    }
    if (error) {
      console.error('Error guardando asignaciones:', error)
      setGuardando(false)
      avisar('❌ No se guardaron las asignaciones nuevas. Revisa que tengan operador y unidad, e intenta de nuevo.', true)
      return
    }
    setNuevas([])
    await cargarGuardadas()
    setRefreshTimeline(x => x + 1)
    setGuardando(false)
    cargarHistorialReco()
    avisar(sinColumnas
      ? '⚠️ Guardado, pero sin hotel de recolección ni autorización: falta correr el SQL de las columnas nuevas en Supabase.'
      : '✓ Guardado correctamente', sinColumnas)
  }

  async function guardarEdicion() {
    setGuardandoEdicion(true)
    let fallidas = 0
    let sinColumnas = false
    for (const a of guardadas) {
      const { operadores: _, unidades: __, isNew, cliente, ...data } = a
      const cambios = {
        tipo: data.tipo, destino: data.destino, pax: data.pax,
        hora_inicio: data.hora_inicio, hora_fin: data.hora_fin,
        nota: buildNota(a), operador_id: data.operador_id, unidad_id: data.unidad_id,
        lugar_inicio: data.lugar_inicio || null, autorizacion: data.autorizacion || null,
      }
      let { error } = await supabase.from('asignaciones').update(sinColumnas ? sinColumnasNuevas(cambios) : cambios).eq('id', data.id)
      if (error && faltanColumnas(error)) {
        sinColumnas = true
        ;({ error } = await supabase.from('asignaciones').update(sinColumnasNuevas(cambios)).eq('id', data.id))
      }
      if (error) {
        console.error('Error actualizando asignación', data.id, error)
        fallidas++
      }
    }
    setRefreshTimeline(x => x + 1)
    setGuardandoEdicion(false)
    if (fallidas > 0) {
      avisar(`❌ No se guardaron ${fallidas} de ${guardadas.length} asignaciones. Intenta de nuevo.`, true)
    } else if (sinColumnas) {
      avisar('⚠️ Cambios guardados, pero sin hotel de recolección ni autorización: falta correr el SQL de las columnas nuevas en Supabase.', true)
    } else {
      avisar('✓ Cambios guardados')
    }
  }

  function generarWhatsApp() {
    const meses = ['','Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
    const [y, m, d] = fecha.split('-')
    const fechaStr = `${parseInt(d)} de ${meses[parseInt(m)]}`
    const todas = [...guardadas]

    const tours = todas.filter(a => a.tipo === 'tour')
    const transfers = todas.filter(a => a.tipo === 'transfer')
    const rentas = todas.filter(a => a.tipo === 'renta')
    const locales = todas.filter(a => a.tipo === 'local')
    const oficinas = todas.filter(a => a.tipo === 'oficina')

    const lines: string[] = [`📅 *Asignaciones ${fechaStr}*`, '']

    if (tours.length) {
      lines.push('🗺️ *TOUR*')
      tours.forEach(a => {
        const op = a.operadores?.nombre || ''
        const uni = a.unidades?.nombre || ''
        lines.push(`• ${a.destino} — ${op}, ${uni}${a.pax ? ` (${a.pax} pax)` : ''}`)
      })
      lines.push('')
    }
    if (transfers.length) {
      lines.push('🚐 *TRANSFER*')
      transfers.forEach(a => {
        const op = a.operadores?.nombre || ''
        const uni = a.unidades?.nombre || ''
        lines.push(`• ${a.hora_inicio ? a.hora_inicio + 'hrs' : ''} — ${op}, ${uni}${a.nota ? ' · ' + a.nota : ''}`)
      })
      lines.push('')
    }
    if (rentas.length) {
      lines.push('🔑 *RENTA*')
      rentas.forEach(a => {
        const op = a.operadores?.nombre || ''
        const uni = a.unidades?.nombre || ''
        const cliente = a.cliente ? ` · ${a.cliente}` : ''
        lines.push(`• ${a.hora_inicio || ''}${a.hora_fin ? ' a ' + a.hora_fin : ''} — ${op}, ${uni}${cliente}`)
      })
      lines.push('')
    }
    if (locales.length) {
      lines.push('🏙️ *LOCALES*')
      locales.forEach(a => {
        const op = a.operadores?.nombre || ''
        const uni = a.unidades?.nombre || ''
        lines.push(`• ${op}${uni ? ', ' + uni : ''}`)
      })
      lines.push('')
    }
    if (oficinas.length) {
      lines.push('🏢 *OFICINA*')
      oficinas.forEach(a => {
        const op = a.operadores?.nombre || ''
        const uni = a.unidades?.nombre || ''
        lines.push(`• ${op}${uni ? ', ' + uni : ''}`)
      })
    }

    const texto = lines.join('\n').trim()
    navigator.clipboard.writeText(texto)
    avisar('¡Mensaje copiado para WhatsApp!')
  }

  const tipos = ['tour', 'transfer', 'renta', 'local', 'oficina']
  const fijosOrdenados = operadores.filter(op => FIJOS.includes(op.nombre))

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#14213D] p-3 md:p-4">
      <div className="max-w-5xl mx-auto space-y-6">

        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Asignaciones</h1>
            <p className="text-[#6B7A90] text-sm">Turiticket Operaciones</p>
          </div>
          <button onClick={generarWhatsApp}
            className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded-lg text-sm font-medium text-white">
            📱 WhatsApp
          </button>
        </div>

        {mensaje && (
          <div className={`px-4 py-2 rounded-lg text-sm border ${esError ? 'bg-red-50 border-red-200 text-red-800' : 'bg-[#E8EEF6] border-[#9FB3CC] text-[#1F3F66]'}`}>
            {mensaje}
          </div>
        )}

        <div className="bg-white rounded-xl p-4">
          <label className="text-sm text-[#6B7A90] block mb-1">Fecha</label>
          <input type="date" value={fecha} onChange={e => setFecha(e.target.value)}
            className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
        </div>

        {guardadas.length > 0 && (
          <div className="bg-white rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-[#4A5A70]">Asignaciones del día</h2>
              <button onClick={guardarEdicion} disabled={guardandoEdicion}
                className="bg-[#1F3F66] hover:bg-[#183252] px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 text-white">
                {guardandoEdicion ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </div>
            <div className="space-y-4">
              {guardadas.map((a, i) => (
                <FilaAsignacion key={a.id} numero={i + 1} a={a} operadores={operadores} unidades={unidades}
                  camionetas={companeros(a, guardadas).length + 1}
                  recos={recosPara(a)} onCopiarMensaje={copiarMensaje}
                  onChange={actualizarGuardada} onDelete={(id: string) => eliminarGuardada(id)} />
              ))}
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl p-4">
          <h2 className="text-sm font-semibold text-[#4A5A70] mb-3">Nueva asignación</h2>
          {nuevas.length > 0 && (
            <div className="space-y-4 mb-4">
              {nuevas.map((a, i) => (
                <FilaAsignacion key={a.id} numero={i + 1} a={a} operadores={operadores} unidades={unidades}
                  recos={recosPara(a)}
                  onChange={actualizarNueva} onDelete={(id: string) => eliminarNueva(id)} />
              ))}
            </div>
          )}
          <div className="flex gap-2 flex-wrap mb-4">
            {tipos.map(t => (
              <button key={t} onClick={() => agregarFila(t)}
                className="bg-[#F1F4F8] hover:bg-[#E3E8EF] border border-[#D5DCE6] px-3 py-2 rounded-lg text-sm capitalize">
                {TIPO_EMOJI[t]} + {t}
              </button>
            ))}
          </div>
          {nuevas.length > 0 && (
            <button onClick={guardar} disabled={guardando}
              className="bg-[#1F3F66] hover:bg-[#183252] px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50 w-full text-white">
              {guardando ? 'Guardando...' : `Guardar ${nuevas.length} asignación${nuevas.length > 1 ? 'es' : ''}`}
            </button>
          )}
        </div>

        {fijosOrdenados.length > 0 && (
          <LineaTiempoFijos operadoresFijos={fijosOrdenados} refreshKey={refreshTimeline} />
        )}

      </div>
    </div>
  )
}

// ── Línea de tiempo horizontal de operadores fijos ──────────────────────────
// Operadores en filas, días en columnas, scroll horizontal sin fin (carga más
// días automáticamente al acercarte a cualquiera de los dos extremos).

const DAY_WIDTH = 96
const CHUNK_DIAS = 20
const MAX_DIAS = 240
const MESES_ES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

function clienteDe(s: any) {
  return s?.nota?.startsWith('Cliente:') ? s.nota.split('|')[0].replace('Cliente:', '').trim() : ''
}

function addDays(fechaStr: string, n: number) {
  const d = new Date(fechaStr + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return d.toISOString().split('T')[0]
}

function rangoFechas(inicio: string, fin: string) {
  const dias: string[] = []
  let cur = inicio
  while (cur <= fin) { dias.push(cur); cur = addDays(cur, 1) }
  return dias
}

function esFuturoLejanoTL(fechaStr: string) {
  const pasadoManana = addDays(new Date().toISOString().split('T')[0], 2)
  return fechaStr >= pasadoManana
}

function LineaTiempoFijos({ operadoresFijos, refreshKey }: any) {
  const [dias, setDias] = useState<string[]>([])
  const [data, setData] = useState<any[]>([])
  const containerRef = useRef<HTMLDivElement>(null)
  const diasRef = useRef<string[]>([])
  const loadingRef = useRef(false)
  const inicializadoRef = useRef(false)
  const scrolledRef = useRef(false)
  const primerRenderRef = useRef(true)
  const hoyStr = new Date().toISOString().split('T')[0]

  useEffect(() => { diasRef.current = dias }, [dias])

  async function fetchRango(inicioStr: string, finStr: string) {
    const ids = operadoresFijos.map((o: any) => o.id)
    if (ids.length === 0) return []
    const { data: rows } = await supabase
      .from('asignaciones')
      .select('*')
      .gte('fecha', inicioStr)
      .lte('fecha', finStr)
      .in('operador_id', ids)
    return rows || []
  }

  // Inicializar rango (hoy -20 a hoy +40) cuando ya tenemos operadores
  useEffect(() => {
    if (operadoresFijos.length === 0 || inicializadoRef.current) return
    inicializadoRef.current = true
    const inicio = addDays(hoyStr, -20)
    const fin = addDays(hoyStr, 40)
    const d = rangoFechas(inicio, fin)
    setDias(d)
    fetchRango(inicio, fin).then(rows => setData(rows))
  }, [operadoresFijos])

  // Refrescar datos del rango actual cuando cambian las asignaciones guardadas
  useEffect(() => {
    if (primerRenderRef.current) { primerRenderRef.current = false; return }
    const d = diasRef.current
    if (d.length === 0) return
    fetchRango(d[0], d[d.length - 1]).then(rows => setData(rows))
  }, [refreshKey])

  // Centrar en "hoy" la primera vez que se pinta el rango
  useEffect(() => {
    if (dias.length === 0 || scrolledRef.current) return
    scrolledRef.current = true
    requestAnimationFrame(() => irAHoy())
  }, [dias])

  async function extenderInicio() {
    if (loadingRef.current) return
    const actuales = diasRef.current
    if (actuales.length === 0 || actuales.length >= MAX_DIAS) return
    loadingRef.current = true
    const primerDia = actuales[0]
    const nuevoInicio = addDays(primerDia, -CHUNK_DIAS)
    const nuevoFinChunk = addDays(primerDia, -1)
    const nuevosDias = rangoFechas(nuevoInicio, nuevoFinChunk)
    const rows = await fetchRango(nuevoInicio, nuevoFinChunk)
    const el = containerRef.current
    const prevScrollLeft = el ? el.scrollLeft : 0
    setDias(prev => [...nuevosDias, ...prev])
    setData(prev => [...rows, ...prev])
    requestAnimationFrame(() => {
      if (el) el.scrollLeft = prevScrollLeft + nuevosDias.length * DAY_WIDTH
    })
    loadingRef.current = false
  }

  async function extenderFin() {
    if (loadingRef.current) return
    const actuales = diasRef.current
    if (actuales.length === 0 || actuales.length >= MAX_DIAS) return
    loadingRef.current = true
    const ultimoDia = actuales[actuales.length - 1]
    const nuevoInicioChunk = addDays(ultimoDia, 1)
    const nuevoFin = addDays(ultimoDia, CHUNK_DIAS)
    const nuevosDias = rangoFechas(nuevoInicioChunk, nuevoFin)
    const rows = await fetchRango(nuevoInicioChunk, nuevoFin)
    setDias(prev => [...prev, ...nuevosDias])
    setData(prev => [...prev, ...rows])
    loadingRef.current = false
  }

  function onScroll() {
    const el = containerRef.current
    if (!el) return
    const umbral = DAY_WIDTH * 5
    if (el.scrollLeft < umbral) extenderInicio()
    else if (el.scrollWidth - el.scrollLeft - el.clientWidth < umbral) extenderFin()
  }

  function irAHoy() {
    const el = containerRef.current
    if (!el) return
    const idx = dias.indexOf(hoyStr)
    if (idx === -1) return
    el.scrollLeft = Math.max(0, (idx - 2) * DAY_WIDTH)
  }

  return (
    <div className="bg-white rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-[#4A5A70]">Línea de tiempo — Operadores fijos</h2>
        <button onClick={irAHoy} className="text-xs text-[#1F3F66] hover:text-[#183252] font-medium">
          Ir a hoy
        </button>
      </div>

      <div ref={containerRef} onScroll={onScroll} className="overflow-x-auto rounded-lg border border-[#E3E8EF]">
        <div className="grid" style={{ gridTemplateColumns: `140px repeat(${dias.length}, ${DAY_WIDTH}px)`, minWidth: 'max-content' }}>

          {/* Fila de etiqueta de mes */}
          <div className="sticky left-0 z-30 bg-white" />
          {dias.map((d, i) => {
            const dt = new Date(d + 'T12:00:00')
            const mostrarMes = dt.getDate() === 1 || i === 0
            return (
              <div key={d + '-mes'} className="relative h-5 bg-white">
                {mostrarMes && (
                  <span className="absolute left-1 top-0 text-[11px] font-semibold text-[#6B7A90] whitespace-nowrap z-10">
                    {MESES_ES[dt.getMonth()]} {dt.getFullYear()}
                  </span>
                )}
              </div>
            )
          })}

          {/* Fila de encabezado de días */}
          <div className="sticky left-0 z-30 bg-white border-b border-r border-[#E3E8EF] flex items-end px-2 pb-1 text-[11px] text-[#8592A6] font-semibold">
            Operador
          </div>
          {dias.map(d => {
            const esHoy = d === hoyStr
            const dt = new Date(d + 'T12:00:00')
            return (
              <div key={d + '-h'} className={`text-center text-[10px] py-1 border-b border-[#E3E8EF] ${esHoy ? 'bg-[#EEF3F9] text-[#1F3F66] font-bold' : 'text-[#8592A6]'}`}>
                <div className="capitalize">{dt.toLocaleString('es-MX', { weekday: 'short' })}</div>
                <div>{dt.getDate()}</div>
              </div>
            )
          })}

          {/* Filas de operadores */}
          {operadoresFijos.map((op: any) => {
            const asigOp = data.filter((a: any) => a.operador_id === op.id)
            return (
              <Fragment key={op.id}>
                <div className="sticky left-0 z-20 bg-white flex items-center px-2 py-1 text-xs font-medium text-[#14213D] border-b border-r border-[#E3E8EF]">
                  {op.nombre}
                </div>
                {dias.map(d => {
                  const esHoy = d === hoyStr
                  const serviciosDia = asigOp.filter((a: any) => a.fecha === d)
                  const futuro = esFuturoLejanoTL(d)
                  return (
                    <div key={d} className={`border-b border-[#E3E8EF] px-1 py-1 flex flex-col gap-0.5 justify-center min-h-[42px] ${esHoy ? 'bg-[#EEF3F9]' : ''}`}>
                      {serviciosDia.length === 0 ? (
                        futuro ? (
                          <span className="text-gray-700 text-center text-xs">—</span>
                        ) : (
                          <span className="border border-dashed border-[#C9D3E0] bg-[#F7F9FB] text-[#8592A6] italic rounded px-1 text-[10px] text-center truncate" title="Descanso">
                            💤 Descanso
                          </span>
                        )
                      ) : (
                        serviciosDia.map((s: any, i: number) => {
                          const esDescanso = s.destino?.toLowerCase().includes('descanso')
                          const esVacaciones = s.destino?.toLowerCase().includes('vacacion')
                          const bg = esDescanso
                            ? 'border border-dashed border-[#C9D3E0] bg-[#F7F9FB] text-[#8592A6] italic'
                            : esVacaciones ? 'bg-blue-100 text-blue-700' : TIPO_BG[s.tipo] || 'bg-[#E3E8EF] text-[#4A5A70]'
                          const texto = esDescanso ? '💤 Descanso' : esVacaciones ? '🏖️ Vacaciones' :
                            s.tipo === 'tour' ? `🗺️ ${s.destino || ''}` :
                            s.tipo === 'transfer' ? '🚐 Transfer' :
                            s.tipo === 'renta' ? `🔑 ${clienteDe(s) || 'Renta'}` :
                            s.tipo === 'local' ? '🏙️ Local' :
                            s.tipo === 'oficina' ? '🏢 Oficina' : s.tipo
                          const titulo = s.tipo === 'tour' ? `${s.destino || ''}${s.pax ? ` (${s.pax} pax)` : ''}` :
                            s.tipo === 'transfer' ? `Transfer${s.hora_inicio ? ' ' + s.hora_inicio : ''}` :
                            s.tipo === 'renta' ? `Renta${clienteDe(s) ? ' · ' + clienteDe(s) : ''} ${s.hora_inicio || ''}${s.hora_fin ? '-' + s.hora_fin : ''}` :
                            s.tipo === 'local' ? (s.destino || 'Local') :
                            s.tipo === 'oficina' ? (s.destino || 'Oficina') : s.tipo
                          return (
                            <span key={i} title={titulo} className={`${bg} rounded px-1 text-[10px] text-center truncate leading-tight`}>
                              {texto}
                            </span>
                          )
                        })
                      )}
                    </div>
                  )
                })}
              </Fragment>
            )
          })}
        </div>
      </div>
    </div>
  )
}