'use client'
// ============================================================
// APP DE OPERADORES
// Entran con su nombre + PIN (se queda guardado en el celular).
// Ven su servicio del día y, antes de abrir su sobre, hacen la
// revisión de la unidad: 5 fotos, aceite, anticongelante,
// gasolina y kilometraje. Al regresar: 5 fotos, km y "¿todo bien?".
// Diseño: fondo blanco, azul marino y rojo de Turiticket.
// ============================================================
import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { ordenarOperadores } from '@/lib/operadores'
import LogoPin from '@/components/LogoPin'
import {
  FOTOS, NIVELES, GASOLINA, MOTIVOS_OMISION, BLOQUEO_DESDE,
  hoyLocal, huellaPin, comprimirFoto, subirArchivo, slug, FOTO_NIVEL } from '@/lib/revision'
import {
  mensajeVoyLlegando, mensajeYaLlegue, linkWhatsApp, telefonoLlamada, estaPagado, totalPax, type Pasajero,
} from '@/lib/manifiesto'
import { clavePasajero, horaBonita } from '@/lib/transbordo'
import { useAutoActualizar, compararDia, type Cambio, type Dia } from '@/lib/cambios'

const CLAVE_SESION = 'tt-operador-sesion'
type Sesion = { id: string; nombre: string; huella: string }

const HORA_VISIBLE = 2   // a partir de esta hora el operador ve su servicio del día

function leerLocal(clave: string) { try { return JSON.parse(localStorage.getItem(clave) || 'null') } catch { return null } }
function guardarLocal(clave: string, v: any) { try { localStorage.setItem(clave, JSON.stringify(v)) } catch {} }
function borrarLocal(clave: string) { try { localStorage.removeItem(clave) } catch {} }
function vibrar(ms = 12) { try { navigator.vibrate?.(ms) } catch {} }

// ------------------------------------------------------------
// Estilos base
// ------------------------------------------------------------
const BTN = 'w-full rounded-xl py-3.5 text-[17px] font-semibold transition active:scale-[.98] disabled:opacity-40'
const BTN_PRI = `${BTN} bg-[#1F3F66] text-white shadow-sm`
const BTN_SEC = `${BTN} bg-white text-[#1F3F66] border border-[#C9D3E0]`
const TARJETA = 'bg-white rounded-2xl border border-[#E3E8EF] shadow-[0_1px_2px_rgba(16,24,40,.05)]'

// Íconos (línea, 24×24)
const RUTAS: Record<string, string> = {
  camara: 'M4 8h3l2-3h6l2 3h3v11H4z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  candado: 'M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3',
  reloj: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 2',
  pin: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  personas: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6 M16 4.5a3.5 3.5 0 0 1 0 6.5 M18 14c2 .7 3 2.8 3 6',
  telefono: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z',
  mensaje: 'M4 5h16v11H9l-5 4z',
  palomita: 'M5 12.5l4.5 4.5L19 7.5',
  flecha: 'M15 5l-7 7 7 7',
  derecha: 'M9 5l7 7-7 7',
  alerta: 'M12 4l9 16H3z M12 10v4 M12 17.5v.5',
  micro: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M5 11a7 7 0 0 0 14 0 M12 18v3',
  alto: 'M7 7h10v10H7z',
  salir: 'M15 4h4v16h-4 M10 8l-4 4 4 4 M6 12h10',
  camioneta: 'M3 7h11l4 4h3v6H3z M7 19a1.8 1.8 0 1 0 0-3.6A1.8 1.8 0 0 0 7 19z M17 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z M14 7v4h4',
  documento: 'M7 3h7l4 4v14H7z M14 3v4h4 M10 12h5 M10 16h5',
  repetir: 'M4 12a8 8 0 0 1 14-5.3L20 9 M20 4v5h-5 M20 12a8 8 0 0 1-14 5.3L4 15 M4 20v-5h5',
}
function Icono({ n, className = 'w-5 h-5', grosor = 1.8 }: { n: string; className?: string; grosor?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={grosor} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={RUTAS[n]} />
    </svg>
  )
}

function Marca() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoPin className="w-8 h-9 shrink-0" />
      <span className="leading-tight">
        <span className="block font-bold text-[#1F3F66] tracking-tight">Turiticket</span>
        <span className="block text-xs text-[#6B7A90]">Operadores</span>
      </span>
    </div>
  )
}

function Pantalla({ children, barra }: { children: React.ReactNode; barra?: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#14213D]">
      <header className="sticky top-0 z-30 bg-white border-b border-[#E3E8EF]">
        <div className="max-w-md mx-auto px-4 h-14 flex items-center justify-between">
          <Marca />
          {barra}
        </div>
        <div className="h-[3px] bg-[#D9272D]" />
      </header>
      <main className="max-w-md mx-auto px-4 pt-5 pb-12">{children}</main>
    </div>
  )
}

// ------------------------------------------------------------
export default function AppOperador() {
  const [supabase] = useState(() => createClient())
  const [sesion, setSesion] = useState<Sesion | null>(null)
  const [listo, setListo] = useState(false)

  useEffect(() => {
    (async () => {
      const s = leerLocal(CLAVE_SESION)
      if (s?.id) {
        const { data, error } = await supabase.from('operadores').select('id, pin_hash, activo').eq('id', s.id).maybeSingle()
        // Sin internet se le deja pasar; si le cambiaron el PIN, vuelve a entrar
        if (error || (data && data.pin_hash === s.huella && data.activo !== false)) setSesion(s)
        else borrarLocal(CLAVE_SESION)
      }
      setListo(true)
    })()
  }, [supabase])

  if (!listo) return <Pantalla><p className="text-center text-[#6B7A90] mt-24">Cargando…</p></Pantalla>
  if (!sesion) return <Entrar supabase={supabase} onEntrar={s => { guardarLocal(CLAVE_SESION, s); setSesion(s) }} />
  return <MiDia supabase={supabase} sesion={sesion} onSalir={() => { borrarLocal(CLAVE_SESION); setSesion(null) }} />
}

// ============================================================
// ENTRAR: toca tu nombre y pon tu PIN
// ============================================================
function Iniciales({ nombre, chica }: { nombre: string; chica?: boolean }) {
  const ini = nombre.replace(/\(.*\)/, '').trim().split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase()
  return <span className={`${chica ? 'w-9 h-9 text-sm' : 'w-11 h-11'} rounded-full bg-[#E8EEF6] text-[#1F3F66] font-bold flex items-center justify-center shrink-0`}>{ini}</span>
}

function Entrar({ supabase, onEntrar }: { supabase: any; onEntrar: (s: Sesion) => void }) {
  const [ops, setOps] = useState<any[]>([])
  const [elegido, setElegido] = useState<any>(null)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    supabase.from('operadores').select('id, nombre, pin_hash, activo').eq('activo', true).then(({ data }: any) => {
      setOps(ordenarOperadores((data || []).filter((o: any) => o.pin_hash)))
      setCargando(false)
    })
  }, [supabase])

  async function teclear(d: string) {
    if (d === 'borrar') { setPin(p => p.slice(0, -1)); setError(''); return }
    const nuevo = (pin + d).slice(0, 4)
    vibrar(8)
    setPin(nuevo); setError('')
    if (nuevo.length === 4) {
      const huella = await huellaPin(elegido.id, nuevo)
      if (huella === elegido.pin_hash) onEntrar({ id: elegido.id, nombre: elegido.nombre, huella })
      else { vibrar(120); setError('PIN incorrecto. Intenta otra vez.'); setTimeout(() => setPin(''), 350) }
    }
  }

  if (!elegido) return (
    <Pantalla>
      <h1 className="text-2xl font-bold tracking-tight">Bienvenido</h1>
      <p className="text-[#6B7A90] mb-5">Selecciona tu nombre para entrar</p>
      {cargando && <p className="text-[#6B7A90]">Cargando…</p>}
      {!cargando && !ops.length && <p className="text-[#6B7A90]">Aún no hay operadores con acceso. Pide tu PIN en oficina.</p>}
      <div className={`${TARJETA} divide-y divide-[#EEF1F5] overflow-hidden`}>
        {ops.map(o => (
          <button key={o.id} onClick={() => { setElegido(o); setPin('') }}
            className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-[#F5F7FA]">
            <Iniciales nombre={o.nombre} />
            <span className="flex-1 text-[17px] font-semibold">{o.nombre}</span>
            <Icono n="derecha" className="w-5 h-5 text-[#9AA7B8]" />
          </button>
        ))}
      </div>
    </Pantalla>
  )

  return (
    <Pantalla>
      <button onClick={() => setElegido(null)} className="flex items-center gap-1 text-[#1F3F66] font-medium -ml-1 mb-4">
        <Icono n="flecha" /> Cambiar de usuario
      </button>
      <div className="flex flex-col items-center">
        <Iniciales nombre={elegido.nombre} />
        <p className="text-xl font-bold mt-2">{elegido.nombre}</p>
        <p className="text-[#6B7A90]">Escribe tu PIN de 4 números</p>
        <div className="flex gap-4 my-5">
          {[0, 1, 2, 3].map(i => (
            <span key={i} className={`w-3.5 h-3.5 rounded-full transition ${pin.length > i ? 'bg-[#1F3F66]' : 'bg-[#D5DCE6]'} ${error ? 'bg-[#D9272D]' : ''}`} />
          ))}
        </div>
        <p className="text-[#D9272D] text-sm h-5 mb-2">{error}</p>
      </div>
      <div className="grid grid-cols-3 gap-2.5 max-w-xs mx-auto">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'borrar'].map((d, i) => d === '' ? <span key={i} /> : (
          <button key={i} onClick={() => teclear(d)} aria-label={d === 'borrar' ? 'Borrar' : d}
            className={`h-14 rounded-xl text-2xl font-semibold active:scale-95 transition ${d === 'borrar' ? 'text-base text-[#6B7A90]' : 'bg-white border border-[#E3E8EF] shadow-[0_1px_2px_rgba(16,24,40,.05)]'}`}>
            {d === 'borrar' ? 'Borrar' : d}
          </button>
        ))}
      </div>
    </Pantalla>
  )
}

// ============================================================
// MI DÍA: servicios de hoy, revisión y sobre
// ============================================================
function etiquetaServicio(a: any) {
  const t = (a.tipo || '').toLowerCase()
  const dest = (a.destino || '').toLowerCase().replace(/(^|\s)(\S)/g, (_: string, e: string, l: string) => e + l.toUpperCase())
  if (t === 'tour') return `Tour ${dest}`.trim()
  if (t === 'renta') return 'Renta'
  if (t === 'local') return 'Servicios locales'
  if (t === 'oficina') return 'Oficina'
  return dest || a.tipo || 'Servicio'
}
function clienteDeNota(nota?: string) {
  const m = (nota || '').match(/Cliente:([^|]*)/i)
  return m ? m[1].trim() : ''
}
function notaLimpia(nota?: string) {
  return (nota || '').split('|').filter(x => !/^\s*Cliente:/i.test(x)).join(' · ').trim()
}

function MiDia({ supabase, sesion, onSalir }: { supabase: any; sesion: Sesion; onSalir: () => void }) {
  const [hoy, setHoy] = useState(hoyLocal())
  const [asigs, setAsigs] = useState<any[]>([])
  const [revs, setRevs] = useState<any[]>([])
  const [mans, setMans] = useState<any[]>([])
  const [tbs, setTbs] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorCarga, setErrorCarga] = useState(false)
  const [cambios, setCambios] = useState<Cambio[]>([])
  const [hora, setHora] = useState('')          // última vez que se actualizó bien
  const [sinSenal, setSinSenal] = useState(false)
  const anterior = useRef<{ fecha: string; dia: Dia } | null>(null)
  const turno = useRef({ n: 0, desde: 0 })     // para que una carga lenta no pise a una más nueva
  const [revision, setRevision] = useState<null | { momento: 'salida' | 'regreso'; grupo: any }>(null)
  const [omitir, setOmitir] = useState<null | { momento: 'salida' | 'regreso'; grupo: any }>(null)

  // callada = actualización automática: no borra la pantalla y, si falla, deja lo que ya se veía
  // El servicio del día se ve a partir de las 2 a. m. (por si hay cambios de última hora)
  const [temprano, setTemprano] = useState(() => new Date().getHours() < HORA_VISIBLE)
  useEffect(() => {
    if (!temprano) return
    const t = setInterval(() => { if (new Date().getHours() >= HORA_VISIBLE) { setTemprano(false); cargar() } }, 60000)
    return () => clearInterval(t)
  }, [temprano]) // eslint-disable-line react-hooks/exhaustive-deps

  async function cargar(callada = false) {
    if (new Date().getHours() < HORA_VISIBLE) {
      setTemprano(true); setAsigs([]); setMans([]); setTbs([]); setCambios([]); anterior.current = null; setCargando(false); return
    }
    setTemprano(false)
    if (callada && Date.now() - turno.current.desde < 20000) return // ya hay una en camino
    const n = turno.current.n + 1
    turno.current = { n, desde: Date.now() }
    if (!callada) { setCargando(true); setErrorCarga(false) }
    const fecha = hoyLocal()
    try {
      const [a, r] = await Promise.all([
        supabase.from('asignaciones').select('*, unidades(nombre)').eq('fecha', fecha).eq('operador_id', sesion.id).order('hora_inicio'),
        supabase.from('revisiones_unidad').select('*').eq('fecha', fecha).eq('operador_id', sesion.id),
      ])
      if (a.error || r.error) throw a.error || r.error
      const ids = (a.data || []).map((x: any) => x.id)
      let lista: any[] = []
      let transb: any[] = []
      if (ids.length) {
        const [m, t1, t2] = await Promise.all([
          supabase.from('manifiestos').select('*').in('asignacion_id', ids),
          supabase.from('transbordos').select('*').in('recoge_id', ids),
          supabase.from('transbordos').select('*').in('entrega_a_id', ids),
        ])
        if (m.error) throw m.error
        lista = m.data || []
        // Tour en 2 camionetas: datos del compañero y de sus pasajeros
        const tl = [...(t1.data || []), ...(t2.data || [])]
        const otros = [...new Set(tl.map((t: any) => ids.includes(t.recoge_id) ? t.entrega_a_id : t.recoge_id))]
        if (otros.length) {
          const [oa, om] = await Promise.all([
            supabase.from('asignaciones').select('id, operadores(nombre), unidades(nombre)').in('id', otros),
            supabase.from('manifiestos').select('asignacion_id, pasajeros').in('asignacion_id', otros),
          ])
          transb = tl.map((t: any) => {
            const otroId = ids.includes(t.recoge_id) ? t.entrega_a_id : t.recoge_id
            return { ...t, otra: (oa.data || []).find((x: any) => x.id === otroId), otroMan: (om.data || []).find((x: any) => x.asignacion_id === otroId) }
          })
        }
      }
      if (turno.current.n !== n) return
      const dia: Dia = { asigs: a.data || [], mans: lista }
      const previo = anterior.current
      if (previo && previo.fecha === fecha) {
        const nuevos = compararDia(previo.dia, dia)
        if (nuevos.length) { setCambios(c => [...c, ...nuevos]); vibrar(200) }
      } else setCambios([])
      anterior.current = { fecha, dia }
      setHoy(fecha); setAsigs(dia.asigs); setRevs(r.data || []); setMans(dia.mans); setTbs(transb)
      setHora(new Date().toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' }))
      setSinSenal(false); setErrorCarga(false)
    } catch {
      if (turno.current.n !== n) return
      if (anterior.current?.fecha === fecha) setSinSenal(true)
      else setErrorCarga(true)
    } finally {
      if (turno.current.n === n) { turno.current.desde = 0; setCargando(false) }
    }
  }
  useEffect(() => { cargar() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Se detiene mientras hace la revisión, para no moverle nada
  useAutoActualizar(() => cargar(true), !revision && !omitir)

  // Un grupo por unidad: la revisión es de la camioneta, no de cada servicio
  const grupos: any[] = []
  for (const a of asigs) {
    const clave = a.unidad_id || 'sin-unidad'
    let g = grupos.find(x => x.clave === clave)
    if (!g) { g = { clave, unidadId: a.unidad_id, unidad: a.unidades?.nombre || '', asigs: [] }; grupos.push(g) }
    g.asigs.push(a)
  }

  const fechaTxt = new Date(hoy + 'T12:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
  const fechaBonita = fechaTxt.charAt(0).toUpperCase() + fechaTxt.slice(1)
  const h = new Date().getHours()
  const saludo = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'

  // Con el sobre cerrado (sin revisión de salida) no se muestran nombres de pasajeros
  const avisos = [...new Set(cambios.map(c => {
    const a = asigs.find(x => x.id === c.asignacionId)
    const abierto = hoy < BLOQUEO_DESDE || (!!a && revs.some(r => r.momento === 'salida' && r.unidad_id === a.unidad_id))
    return abierto ? c.detalle : c.general
  }))]

  if (revision) return (
    <Revision supabase={supabase} sesion={sesion} momento={revision.momento} grupo={revision.grupo} hoy={hoy}
      onCancelar={() => setRevision(null)} onTerminar={() => { setRevision(null); cargar() }} />
  )

  const salirBtn = (
    <button onClick={onSalir} className="flex items-center gap-2 text-sm text-[#6B7A90]">
      <Iniciales nombre={sesion.nombre} chica /><span className="sr-only">Salir</span><Icono n="salir" className="w-4 h-4" />
    </button>
  )

  return (
    <Pantalla barra={salirBtn}>
      <p className="text-sm text-[#6B7A90]">{fechaBonita}</p>
      <h1 className="text-2xl font-bold tracking-tight">{saludo}, {sesion.nombre}</h1>
      {hora && !errorCarga && (
        <div className="flex items-center justify-between gap-2 mt-1 text-sm">
          <span className={sinSenal ? 'text-[#B3191F] font-medium' : 'text-[#6B7A90]'}>
            {sinSenal ? `Sin internet. Ves los datos de las ${hora}` : `Actualizado ${hora}`}
          </span>
          <button onClick={() => cargar(true)} className="flex items-center gap-1 text-[#1F3F66] font-semibold py-1 px-1">
            <Icono n="repetir" className="w-4 h-4" /> Actualizar
          </button>
        </div>
      )}

      {!!avisos.length && (
        <div role="status" className="mt-4 rounded-2xl border-2 border-[#D9272D] bg-[#FDECEC] p-4 text-[#8E1418]">
          <p className="font-bold flex items-center gap-2"><Icono n="alerta" className="w-5 h-5 shrink-0" /> Hubo cambios en tu servicio</p>
          <ul className="mt-2 space-y-1 list-disc pl-5">{avisos.map(t => <li key={t}>{t}</li>)}</ul>
          <button onClick={() => setCambios([])} className="mt-3 w-full h-11 rounded-xl bg-[#D9272D] text-white font-semibold active:opacity-90">Entendido</button>
        </div>
      )}

      {temprano && (
        <div className={`${TARJETA} p-6 mt-6 text-center`}>
          <span className="w-12 h-12 rounded-full bg-[#E8EEF6] text-[#1F3F66] inline-flex items-center justify-center"><Icono n="reloj" className="w-6 h-6" /></span>
          <p className="text-lg font-semibold mt-3">Tu servicio de hoy aparece a las 2:00 a. m.</p>
          <p className="text-[#6B7A90] mt-1">Vuelve a abrir la app más tarde. Descansa.</p>
        </div>
      )}
      {!temprano && cargando && <p className="text-[#6B7A90] mt-10">Cargando tu día…</p>}
      {!cargando && errorCarga && (
        <div className={`${TARJETA} p-5 mt-6 text-center`}>
          <p className="font-medium">No se pudo cargar. Revisa tu internet.</p>
          <button onClick={() => cargar()} className={`${BTN_PRI} mt-4`}>Reintentar</button>
        </div>
      )}
      {!temprano && !cargando && !errorCarga && !grupos.length && (
        <div className={`${TARJETA} p-6 mt-6 text-center`}>
          <p className="text-lg font-semibold">Hoy no tienes servicios asignados</p>
          <p className="text-[#6B7A90] mt-1">Si crees que es un error, avisa a oficina.</p>
          <button onClick={() => cargar()} className={`${BTN_SEC} mt-4`}>Actualizar</button>
        </div>
      )}

      {grupos.map(g => {
        const salida = revs.find(r => r.momento === 'salida' && r.unidad_id === g.unidadId)
        const regreso = revs.find(r => r.momento === 'regreso' && r.unidad_id === g.unidadId)
        const practica = hoy < BLOQUEO_DESDE
        const sobreAbierto = !!salida || practica
        const pasos = [
          { t: 'Revisión de salida', ok: !!salida },
          { t: 'Servicio', ok: !!salida && !!regreso },
          { t: 'Entrega de unidad', ok: !!regreso },
        ]
        return (
          <section key={g.clave} className="mt-5">
            <div className={`${TARJETA} p-4`}>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7A90]">Servicio de hoy</p>
              <p className="text-xl font-bold leading-snug mt-0.5">{g.asigs.map(etiquetaServicio).join(' + ')}</p>
              <div className="flex items-center gap-2 mt-2 text-[#1F3F66]">
                <Icono n="camioneta" />
                <span className="font-semibold">{g.unidad || 'Unidad por confirmar'}</span>
              </div>

              {/* Avance del día */}
              <ol className="flex items-center mt-4">
                {pasos.map((p, i) => (
                  <li key={p.t} className="flex-1 flex items-center">
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${p.ok ? 'bg-[#1F3F66] text-white' : 'bg-[#E8EEF6] text-[#6B7A90]'}`}>
                      {p.ok ? <Icono n="palomita" className="w-3.5 h-3.5" grosor={3} /> : i + 1}
                    </span>
                    <span className={`ml-1.5 text-xs leading-tight ${p.ok ? 'text-[#14213D] font-medium' : 'text-[#6B7A90]'}`}>{p.t}</span>
                    {i < pasos.length - 1 && <span className="flex-1 h-px bg-[#E3E8EF] mx-2" />}
                  </li>
                ))}
              </ol>

              {!salida && (
                <div className="mt-4">
                  <button onClick={() => setRevision({ momento: 'salida', grupo: g })} disabled={!g.unidadId}
                    className={`${BTN_PRI} flex items-center justify-center gap-2`}>
                    <Icono n="camara" /> Iniciar revisión de salida
                  </button>
                  <button onClick={() => setOmitir({ momento: 'salida', grupo: g })} className="w-full mt-2 py-2 text-sm text-[#6B7A90] underline underline-offset-2">
                    No pude hacer la revisión
                  </button>
                </div>
              )}
              {salida && !regreso && (
                <p className="mt-4 flex items-center gap-2 text-sm text-[#1B7A43] font-medium">
                  <Icono n="palomita" className="w-4 h-4" grosor={2.5} /> Revisión de salida enviada{salida.omitida ? ' (sin fotos)' : ''}
                </p>
              )}
              {regreso && (
                <p className="mt-4 flex items-center gap-2 text-sm text-[#1B7A43] font-medium">
                  <Icono n="palomita" className="w-4 h-4" grosor={2.5} /> Unidad entregada. Gracias.
                </p>
              )}
            </div>

            {!sobreAbierto && (
              <div className="mt-3 rounded-2xl border border-dashed border-[#C9D3E0] bg-white/60 p-5 flex items-center gap-3 text-[#6B7A90]">
                <Icono n="candado" className="w-6 h-6 shrink-0" />
                <p>Tu sobre se abre al terminar la revisión de salida.</p>
              </div>
            )}

            {sobreAbierto && (
              <>
                {!salida && practica && (
                  <p className="mt-3 rounded-xl bg-[#FFF7E6] border border-[#F5D9A3] text-[#7A5200] px-4 py-3 text-sm">
                    Periodo de práctica: a partir del {new Date(BLOQUEO_DESDE + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })} el sobre solo se abre con la revisión hecha.
                  </p>
                )}
                {g.asigs.map((a: any) => <Sobre key={a.id} a={a} manifiesto={mans.find(m => m.asignacion_id === a.id)} operador={sesion.nombre} unidad={g.unidad}
                  tbs={tbs.filter(t => t.recoge_id === a.id || t.entrega_a_id === a.id)} supabase={supabase} onCambio={cargar} />)}
                {salida && !regreso && (
                  <div className="mt-4">
                    <button onClick={() => setRevision({ momento: 'regreso', grupo: g })} className={`${BTN_PRI} flex items-center justify-center gap-2`}>
                      <Icono n="camioneta" /> Entregar unidad
                    </button>
                    <button onClick={() => setOmitir({ momento: 'regreso', grupo: g })} className="w-full mt-2 py-2 text-sm text-[#6B7A90] underline underline-offset-2">
                      No pude hacer la revisión de regreso
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )
      })}

      {omitir && <Omitir supabase={supabase} sesion={sesion} hoy={hoy} {...omitir}
        onCerrar={() => setOmitir(null)} onListo={() => { setOmitir(null); cargar() }} />}
    </Pantalla>
  )
}

// ------------------------------------------------------------
// SOBRE
// ------------------------------------------------------------
function Fila({ icono, titulo, valor, fuerte }: { icono: string; titulo: string; valor: string; fuerte?: boolean }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icono n={icono} className="w-5 h-5 text-[#1F3F66] mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="text-xs text-[#6B7A90]">{titulo}</p>
        <p className={`${fuerte ? 'text-xl font-bold' : 'font-semibold'} leading-snug break-words`}>{valor}</p>
      </div>
    </div>
  )
}

function Sobre({ a, manifiesto, operador, unidad, tbs = [], supabase, onCambio }: { a: any; manifiesto?: any; operador: string; unidad: string; tbs?: any[]; supabase?: any; onCambio?: () => void }) {
  let infoOf: any = null
  try { if (typeof manifiesto?.archivo === 'string' && manifiesto.archivo.startsWith('oficina')) infoOf = JSON.parse(manifiesto.archivo.slice(8)) } catch {}
  const cliente = clienteDeNota(a.nota) || infoOf?.cliente || ''
  const nota = notaLimpia(a.nota)
  const pasajeros: Pasajero[] = [...(manifiesto?.pasajeros || [])].sort((x, y) => (x.pickup || '').localeCompare(y.pickup || ''))
  const tipo = (a.tipo || '').toLowerCase()
  // Locales y oficina: el horario cambia según el día, se confirma con oficina
  if (tipo === 'local' || tipo === 'oficina') return (
    <div className={`${TARJETA} mt-3 overflow-hidden`}>
      <div className="bg-[#1F3F66] text-white px-4 py-3 flex items-center gap-2">
        <Icono n="documento" />
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-white/70">Tu sobre</p>
          <p className="font-semibold leading-tight">{tipo === 'local' ? 'Servicios locales' : 'Oficina'}</p>
        </div>
      </div>
      <div className="p-4">
        <div className="rounded-xl border-2 border-[#D9272D] bg-[#FDECEC] p-4 flex gap-3">
          <Icono n="alerta" className="w-7 h-7 text-[#D9272D] shrink-0" />
          <div>
            <p className="text-lg font-bold text-[#8E1418] leading-snug">Confirma el horario con oficina</p>
            <p className="text-[#8E1418] mt-1">{tipo === 'local'
              ? 'Te esperamos para la salida a Ulúa y Mandinga. El horario cambia según el día: confírmalo con oficina antes de salir.'
              : 'Te esperamos en oficina. Confirma tu horario con oficina antes de salir.'}</p>
          </div>
        </div>
        {notaLimpia(a.nota) && <p className="mt-3 text-sm"><b>Notas:</b> {notaLimpia(a.nota)}</p>}
      </div>
    </div>
  )
  const tour = manifiesto?.tour || etiquetaServicio(a)
  const totalPersonas = pasajeros.reduce((t, p) => t + totalPax(p.pax), 0)
  // Tour en 2 camionetas: lo que este operador recoge para otro, y lo que otro le entrega
  const recojo = tbs.filter((t: any) => t.recoge_id === a.id)
  const recibo = tbs.filter((t: any) => t.entrega_a_id === a.id)

  return (
    <div className={`${TARJETA} mt-3 overflow-hidden`}>
      <div className="bg-[#1F3F66] text-white px-4 py-3 flex items-center gap-2">
        <Icono n="documento" />
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-white/70">Tu sobre</p>
          <p className="font-semibold leading-tight truncate">{tour}</p>
        </div>
        {!!pasajeros.length && <span className="ml-auto text-sm text-white/80 shrink-0">{totalPersonas} pax</span>}
      </div>

      {recibo.map((t: any) => (
        <div key={t.id} className="mx-4 mt-4 rounded-xl border-2 border-purple-400 bg-purple-50 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-purple-700">Tour en 2 camionetas</p>
          <p className="text-lg font-bold text-purple-950 leading-snug mt-1">
            {t.otra?.operadores?.nombre || 'Tu compañero'} ({t.otra?.unidades?.nombre || '—'}) te entrega {t.pasajeros.length} reserva{t.pasajeros.length === 1 ? '' : 's'}
          </p>
          <p className="text-purple-900 mt-1 flex items-center gap-1.5"><Icono n="pin" className="w-4 h-4 shrink-0" /> <b>{t.hotel}</b> · {horaBonita(t.hora)}</p>
          <p className={`mt-2 text-sm font-semibold ${t.entregado_at ? 'text-[#1B7A43]' : 'text-purple-800'}`}>
            {t.entregado_at ? `✅ Ya te los entregó (${new Date(t.entregado_at).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })})` : 'Espéralo ahí. A ellos no les llames: los recoge él.'}
          </p>
        </div>
      ))}

      {recojo.map((t: any) => (
        <Recojo key={t.id} t={t} operador={operador} tour={tour} unidad={unidad} supabase={supabase} onCambio={onCambio} />
      ))}

      {!pasajeros.length && (
        <div className="px-4 py-1 divide-y divide-[#EEF1F5]">
          {cliente && <Fila icono="personas" titulo="Cliente" valor={cliente} />}
          {a.hora_inicio && <Fila icono="reloj" titulo="Hora de recolección" valor={a.hora_inicio} fuerte />}
          {a.lugar_inicio && <Fila icono="pin" titulo="Lugar" valor={a.lugar_inicio} />}
          {a.hora_fin && <Fila icono="reloj" titulo="Termina" valor={a.hora_fin} />}
          {!!a.pax && <Fila icono="personas" titulo="Pasajeros" valor={String(a.pax)} />}
          {nota && <Fila icono="documento" titulo="Notas" valor={nota} />}
        </div>
      )}

      {!!pasajeros.length && (
        <div className="divide-y divide-[#EEF1F5]">
          {nota && <p className="px-4 py-3 text-sm bg-[#F5F7FA]"><b>Notas:</b> {nota}</p>}
          {pasajeros.map((p, i) => {
            const k = clavePasajero(p)
            const tb = recibo.find((t: any) => t.pasajeros.includes(k))
            return <FilaPasajero key={i} p={p} operador={operador} tour={tour} unidad={unidad}
              llegaCon={tb ? `Te lo entrega ${tb.otra?.operadores?.nombre || 'tu compañero'} en ${tb.hotel}` : ''} />
          })}
        </div>
      )}
    </div>
  )
}


// Tour en 2 camionetas: pasajeros que este operador recoge y le entrega
// a su compañero en un hotel céntrico, con su botón "Ya entregué".
function Recojo({ t, operador, tour, unidad, supabase, onCambio }: any) {
  const [enviando, setEnviando] = useState(false)
  const todos: Pasajero[] = t.otroMan?.pasajeros || []
  const suyos = todos.filter(p => t.pasajeros.includes(clavePasajero(p))).sort((x, y) => (x.pickup || '').localeCompare(y.pickup || ''))
  const compa = `${t.otra?.operadores?.nombre || 'tu compañero'} (${t.otra?.unidades?.nombre || '—'})`

  async function entregue() {
    if (!confirm(`¿Ya le entregaste los pasajeros a ${compa}?`)) return
    setEnviando(true)
    const { error } = await supabase.from('transbordos').update({ entregado_at: new Date().toISOString() }).eq('id', t.id)
    if (!error) fetch('/api/avisos/transbordo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: t.id }) }).catch(() => {})
    setEnviando(false)
    if (error) alert('No se guardó. Revisa tu internet e intenta de nuevo.')
    onCambio?.()
  }

  return (
    <div className="mx-3 my-4 rounded-xl border-2 border-purple-400 overflow-hidden">
      <div className="bg-purple-50 p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-purple-700">Primero · Tour en 2 camionetas</p>
        <p className="text-lg font-bold text-purple-950 leading-snug mt-1">Recoges a {suyos.length || t.pasajeros.length} reserva{(suyos.length || t.pasajeros.length) === 1 ? '' : 's'} de {compa}</p>
        <p className="text-purple-900 mt-1 flex items-start gap-1.5"><Icono n="pin" className="w-4 h-4 shrink-0 mt-1" /> <span>Entrégaselos en <b>{t.hotel}</b> · {horaBonita(t.hora)}</span></p>
      </div>
      <div className="divide-y divide-[#EEF1F5] bg-white">
        {suyos.map((p, i) => <FilaPasajero key={i} p={p} operador={operador} tour={tour} unidad={unidad} />)}
      </div>
      <div className="p-3 bg-white border-t border-[#EEF1F5]">
        {t.entregado_at
          ? <p className="text-center font-semibold text-[#1B7A43] py-2">✅ Entregados a las {new Date(t.entregado_at).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}</p>
          : <button onClick={entregue} disabled={enviando} className="w-full h-12 rounded-xl bg-purple-700 text-white font-semibold active:opacity-90 disabled:opacity-50">
              {enviando ? 'Guardando…' : 'Ya los entregué'}
            </button>}
      </div>
    </div>
  )
}

// Un pasajero del sobre con sus botones de llamar y WhatsApp
function FilaPasajero({ p, operador, tour, unidad, llegaCon }: { p: Pasajero; operador: string; tour: string; unidad: string; llegaCon?: string }) {
  const pagado = estaPagado(p.saldo)
  return (
              <div className="px-4 py-3.5">
                <div className="flex gap-3">
                  <div className="w-14 shrink-0">
                    <p className="text-lg font-bold text-[#1F3F66] leading-none">{p.pickup || '—'}</p>
                    <p className="text-xs text-[#6B7A90] mt-1">{totalPax(p.pax) || p.pax} pax</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug">{p.nombre}</p>
                    <p className="text-sm text-[#4A5A70] flex items-center gap-1 mt-0.5"><Icono n="pin" className="w-4 h-4 shrink-0" /> <span className="truncate">{p.hotel}</span></p>
                  </div>
                  <span className={`self-start text-[11px] font-bold px-2 py-1 rounded-md shrink-0 ${pagado ? 'bg-[#E7F5EC] text-[#1B7A43]' : 'bg-[#FDECEC] text-[#B3191F]'}`}>
                    {pagado ? 'PAGADO' : `COBRAR ${p.saldo}`}
                  </span>
                </div>
                {llegaCon && (
                  <p className="mt-2 text-sm font-semibold text-purple-800 bg-purple-50 rounded-lg px-3 py-1.5">🔁 {llegaCon}</p>
                )}
                {p.telefono && !llegaCon && (
                  <div className="grid grid-cols-3 gap-2 mt-3">
                    <a href={`tel:${telefonoLlamada(p.telefono)}`}
                      className="h-10 rounded-lg border border-[#C9D3E0] text-[#1F3F66] text-sm font-semibold flex items-center justify-center gap-1.5 active:bg-[#F5F7FA]">
                      <Icono n="telefono" className="w-4 h-4" /> Llamar
                    </a>
                    <a href={linkWhatsApp(p.telefono, mensajeVoyLlegando(p, { operador, tour }))} target="_blank" rel="noreferrer"
                      className="h-10 rounded-lg bg-[#1F3F66] text-white text-sm font-semibold flex items-center justify-center gap-1.5 active:opacity-90">
                      <Icono n="mensaje" className="w-4 h-4" /> Voy llegando
                    </a>
                    <a href={linkWhatsApp(p.telefono, mensajeYaLlegue(p, { unidad }))} target="_blank" rel="noreferrer"
                      className="h-10 rounded-lg border border-[#1F3F66] text-[#1F3F66] text-sm font-semibold flex items-center justify-center gap-1.5 active:bg-[#F5F7FA]">
                      <Icono n="palomita" className="w-4 h-4" grosor={2.4} /> Ya llegué
                    </a>
                  </div>
                )}
              </div>
  )
}

// ============================================================
// "NO PUDE HACER LA REVISIÓN": lo deja pasar, pero queda registrado
// ============================================================
function Omitir({ supabase, sesion, hoy, momento, grupo, onCerrar, onListo }: any) {
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  async function elegir(motivo: string) {
    setGuardando(true); setError('')
    const { data: guardada, error } = await supabase.from('revisiones_unidad').insert({
      fecha: hoy, momento, operador_id: sesion.id, unidad_id: grupo.unidadId,
      asignacion_id: grupo.asigs[0]?.id || null, omitida: true, motivo_omision: motivo,
    }).select('id').single()
    setGuardando(false)
    if (error) { setError('No se pudo guardar. Revisa tu internet e intenta otra vez.'); return }
    // "No pude hacer la revisión" no avisa a Zeus (solo queda registrado): así lo pidió
    void guardada
    onListo()
  }
  return (
    <div className="fixed inset-0 bg-[#14213D]/50 flex items-end z-50" onClick={onCerrar}>
      <div className="bg-white w-full max-w-md mx-auto rounded-t-2xl p-5 pb-8" onClick={e => e.stopPropagation()}>
        <div className="w-10 h-1 rounded-full bg-[#D5DCE6] mx-auto mb-4" />
        <p className="text-lg font-bold">¿Por qué no pudiste hacer la revisión?</p>
        <p className="text-sm text-[#6B7A90] mb-4">Quedará registrado.</p>
        <div className={`${TARJETA} divide-y divide-[#EEF1F5] overflow-hidden`}>
          {MOTIVOS_OMISION.map(m => (
            <button key={m} disabled={guardando} onClick={() => elegir(m)}
              className="w-full text-left px-4 py-3.5 font-medium flex items-center justify-between active:bg-[#F5F7FA] disabled:opacity-50">
              {m}<Icono n="derecha" className="w-4 h-4 text-[#9AA7B8]" />
            </button>
          ))}
        </div>
        {error && <p className="text-[#D9272D] text-sm mt-3">{error}</p>}
        <button onClick={onCerrar} className={`${BTN_SEC} mt-4`}>Cancelar</button>
      </div>
    </div>
  )
}

// ============================================================
// REVISIÓN: una cosa por pantalla
// ============================================================
type EstadoFoto = { vista: string; ruta?: string; blob?: Blob; estado: 'subiendo' | 'ok' | 'error' }

function Revision({ supabase, sesion, momento, grupo, hoy, onCancelar, onTerminar }: {
  supabase: any; sesion: Sesion; momento: 'salida' | 'regreso'; grupo: any; hoy: string
  onCancelar: () => void; onTerminar: () => void
}) {
  const esSalida = momento === 'salida'
  const pasos: string[] = ['fotos', ...(esSalida ? ['aceite', 'anticongelante', 'gasolina'] : []), 'km', 'todo_bien']
  const claveBorrador = `tt-revision-${hoy}-${grupo.unidadId}-${momento}`
  const borrador = useRef<any>(leerLocal(claveBorrador) || {})

  const [paso, setPaso] = useState(0)
  const [fotos, setFotos] = useState<Record<string, EstadoFoto>>(() => {
    const f: Record<string, EstadoFoto> = {}
    for (const [lado, ruta] of Object.entries(borrador.current.fotos || {})) f[lado] = { vista: '', ruta: ruta as string, estado: 'ok' }
    return f
  })
  const [niveles, setNiveles] = useState<Record<string, string>>({
    aceite: borrador.current.aceite || '', anticongelante: borrador.current.anticongelante || '', gasolina: borrador.current.gasolina || '',
  })
  const [km, setKm] = useState<string>(borrador.current.km || '')
  const [ultimoKm, setUltimoKm] = useState<number | null>(null)
  const [avisoKm, setAvisoKm] = useState('')
  const [malo, setMalo] = useState(false)
  const [enviando, setEnviando] = useState('')
  const [error, setError] = useState('')
  const [hecho, setHecho] = useState(false)
  const subidas = useRef<Record<string, Promise<void>>>({})

  // Si cerró la app a la mitad, retoma en el primer paso que falte
  useEffect(() => {
    const b = borrador.current
    const i = pasos.findIndex(p => {
      if (p === 'fotos') return FOTOS.some(f => !b.fotos?.[f.clave])
      if (p === 'km') return !b.km
      if (p === 'todo_bien') return true
      return !b[p] || (FOTO_NIVEL[p] && !b.fotos?.[FOTO_NIVEL[p]])
    })
    if (i > 0) setPaso(i)
    supabase.from('kilometraje_unidades').select('kilometraje').eq('unidad_id', grupo.unidadId)
      .order('created_at', { ascending: false }).limit(1).then(({ data }: any) => {
        const k = data?.[0]?.kilometraje
        if (k) { setUltimoKm(k); if (!b.km) setKm(String(k)) }
      })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function guardarBorrador(cambios: any) {
    borrador.current = { ...borrador.current, ...cambios }
    guardarLocal(claveBorrador, borrador.current)
  }

  function subirFoto(lado: string, blob: Blob) {
    const hora = new Date().toTimeString().slice(0, 8).replace(/:/g, '')
    const ruta = `${hoy}/${slug(grupo.unidad)}/${momento}-${hora}-${slug(sesion.nombre)}-${lado}.jpg`
    setFotos(f => ({ ...f, [lado]: { ...f[lado], blob, estado: 'subiendo' } }))
    const p = subirArchivo(supabase, ruta, blob, 'image/jpeg').then(() => {
      setFotos(f => ({ ...f, [lado]: { ...f[lado], ruta, estado: 'ok' } }))
      guardarBorrador({ fotos: { ...(borrador.current.fotos || {}), [lado]: ruta } })
    }).catch(() => {
      setFotos(f => ({ ...f, [lado]: { ...f[lado], estado: 'error' } }))
    })
    subidas.current[lado] = p
  }

  function nuevaFoto(lado: string, blob: Blob) {
    // Si repite una foto, la anterior deja de contar
    if (borrador.current.fotos?.[lado]) {
      const f = { ...borrador.current.fotos }; delete f[lado]; guardarBorrador({ fotos: f })
    }
    setFotos(f => ({ ...f, [lado]: { vista: URL.createObjectURL(blob), blob, estado: 'subiendo' } }))
    subirFoto(lado, blob)
  }

  function siguiente() { setAvisoKm(''); setPaso(p => p + 1) }
  function atras() { setAvisoKm(''); setMalo(false); setError(''); if (paso === 0) onCancelar(); else setPaso(p => p - 1) }

  function confirmarKm() {
    const n = parseInt(km.replace(/\D/g, ''), 10)
    if (!n) { setAvisoKm('Escribe el kilometraje.'); return }
    if (!avisoKm && ultimoKm) {
      if (n < ultimoKm) { setAvisoKm(`Es menor al último registro (${ultimoKm.toLocaleString('es-MX')} km). Revisa el número; si está bien, toca Continuar otra vez.`); return }
      if (n - ultimoKm > 1500) { setAvisoKm(`Son ${(n - ultimoKm).toLocaleString('es-MX')} km más que el último registro. Revisa el número; si está bien, toca Continuar otra vez.`); return }
    }
    guardarBorrador({ km: String(n) })
    siguiente()
  }

  async function enviar(todoBien: boolean, audio?: Blob | null, nota?: string) {
    setError('')
    setEnviando('Subiendo fotos…')
    const requeridas = [...FOTOS.map(f => f.clave as string), ...(esSalida ? Object.values(FOTO_NIVEL) : [])]
    for (const c of requeridas) await subidas.current[c]?.catch(() => {})
    for (const c of requeridas) {
      if (borrador.current.fotos?.[c]) continue
      const ef = fotos[c]
      if (ef?.blob) { subirFoto(c, ef.blob); await subidas.current[c]?.catch(() => {}) }
    }
    const rutas: Record<string, string> = { ...(borrador.current.fotos || {}) }
    const fallidas = requeridas.filter(c => !rutas[c]).length
    if (fallidas) { setEnviando(''); setError(`No se subieron ${fallidas} foto(s). Revisa tu internet e intenta de nuevo.`); return }

    let rutaAudio: string | null = null
    if (audio) {
      setEnviando('Subiendo nota de voz…')
      const ext = audio.type.includes('mp4') ? 'm4a' : audio.type.includes('ogg') ? 'ogg' : 'webm'
      try {
        rutaAudio = await subirArchivo(supabase, `${hoy}/${slug(grupo.unidad)}/${momento}-${Date.now()}-${slug(sesion.nombre)}-audio.${ext}`, audio, audio.type || 'audio/webm')
      } catch { setEnviando(''); setError('No se subió la nota de voz. Revisa tu internet e intenta de nuevo.'); return }
    }

    setEnviando('Guardando…')
    const kmNum = parseInt(borrador.current.km || km, 10) || null
    const { data: guardada, error } = await supabase.from('revisiones_unidad').insert({
      fecha: hoy, momento, operador_id: sesion.id, unidad_id: grupo.unidadId, asignacion_id: grupo.asigs[0]?.id || null,
      fotos: rutas,
      aceite: esSalida ? niveles.aceite : null, anticongelante: esSalida ? niveles.anticongelante : null, gasolina: esSalida ? niveles.gasolina : null,
      kilometraje: kmNum, todo_bien: todoBien, audio: rutaAudio, nota: nota || null,
    }).select('id').single()
    if (error) { setEnviando(''); setError('No se pudo guardar. Revisa tu internet e intenta de nuevo.'); return }
    // Si hay algo que atender, la oficina recibe aviso en su celular
    if (guardada?.id) fetch('/api/avisos/revision', { method: 'POST', body: JSON.stringify({ id: guardada.id }) }).catch(() => {})
    if (kmNum) {
      await supabase.from('kilometraje_unidades').insert({
        unidad_id: grupo.unidadId, kilometraje: kmNum, fecha: hoy, notas: `Revisión de ${momento} · ${sesion.nombre}`,
      })
    }
    borrarLocal(claveBorrador)
    setEnviando(''); setHecho(true)
    setTimeout(onTerminar, 1800)
  }

  if (hecho) return (
    <Pantalla>
      <div className="text-center mt-20">
        <span className="w-16 h-16 rounded-full bg-[#E7F5EC] text-[#1B7A43] inline-flex items-center justify-center">
          <Icono n="palomita" className="w-8 h-8" grosor={2.5} />
        </span>
        <p className="text-2xl font-bold mt-4">Revisión enviada</p>
        <p className="text-[#6B7A90] mt-1">{esSalida ? 'Ya puedes ver tu sobre.' : 'Unidad entregada. Gracias.'}</p>
      </div>
    </Pantalla>
  )

  const actual = pasos[paso]
  const titulos: Record<string, string> = { fotos: 'Fotos de la unidad', aceite: 'Nivel de aceite', anticongelante: 'Nivel de anticongelante', gasolina: 'Nivel de gasolina', km: 'Kilometraje', todo_bien: 'Estado de la unidad' }

  return (
    <Pantalla barra={<span className="text-sm text-[#6B7A90]">{esSalida ? 'Salida' : 'Regreso'} · {grupo.unidad}</span>}>
      {/* Encabezado del paso */}
      <div className="flex items-center gap-3 mb-1">
        <button onClick={atras} aria-label="Atrás" className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-[#1F3F66] active:bg-[#E8EEF6]">
          <Icono n="flecha" className="w-6 h-6" />
        </button>
        <div className="flex-1">
          <p className="text-xs text-[#6B7A90]">Paso {paso + 1} de {pasos.length}</p>
          <p className="text-lg font-bold leading-tight">{titulos[actual]}</p>
        </div>
      </div>
      <div className="h-1.5 rounded-full bg-[#E3E8EF] overflow-hidden mb-5">
        <div className="h-full bg-[#1F3F66] transition-all duration-300" style={{ width: `${((paso + 1) / pasos.length) * 100}%` }} />
      </div>

      {actual === 'fotos' && (
        <Camara fotos={fotos} onFoto={nuevaFoto} onListo={siguiente} />
      )}

      {(actual === 'aceite' || actual === 'anticongelante' || actual === 'gasolina') && (
        <div key={actual}>
          {/* Mitad de arriba: foto de la bayoneta / depósito / tablero */}
          <FotoNivel
            titulo={actual === 'aceite' ? 'Foto de la bayoneta' : actual === 'anticongelante' ? 'Foto del depósito' : 'Foto del tablero'}
            ayuda={actual === 'aceite' ? 'Saca la bayoneta, límpiala, vuelve a meterla y tómale foto.' : actual === 'anticongelante' ? 'Con el motor frío, que se vean las marcas del depósito.' : 'Que se vea bien la aguja de la gasolina.'}
            foto={fotos[FOTO_NIVEL[actual]]}
            onFoto={b => nuevaFoto(FOTO_NIVEL[actual], b)}
          />
          {/* Mitad de abajo: nivel */}
          <Medidor
            opciones={actual === 'gasolina' ? GASOLINA : NIVELES}
            valor={niveles[actual]}
            compacto
            fotoLista={!!fotos[FOTO_NIVEL[actual]]}
            ayuda="Marca el nivel que ves."
            onCambio={v => { setNiveles(n => ({ ...n, [actual]: v })); guardarBorrador({ [actual]: v }) }}
            onContinuar={siguiente}
          />
        </div>
      )}

      {actual === 'km' && (
        <div>
          <p className="text-[#4A5A70] mb-4">{ultimoKm ? 'Aparece el último kilometraje registrado. Corrige solo lo que cambió.' : 'Escribe lo que marca el tablero.'}</p>
          <div className={`${TARJETA} px-4 py-3 flex items-baseline gap-2 focus-within:border-[#1F3F66]`}>
            <input inputMode="numeric" pattern="[0-9]*" value={km} aria-label="Kilometraje"
              onChange={e => { setKm(e.target.value.replace(/\D/g, '').slice(0, 7)); setAvisoKm('') }}
              className="flex-1 min-w-0 text-4xl font-bold tracking-wide outline-none bg-transparent" />
            <span className="text-[#6B7A90] font-medium">km</span>
          </div>
          {ultimoKm && <p className="text-sm text-[#6B7A90] mt-2">Último registro: {ultimoKm.toLocaleString('es-MX')} km</p>}
          {avisoKm && <p className="mt-4 rounded-xl bg-[#FFF7E6] border border-[#F5D9A3] text-[#7A5200] px-4 py-3 text-sm">{avisoKm}</p>}
          <button onClick={confirmarKm} className={`${BTN_PRI} mt-6`}>Continuar</button>
        </div>
      )}

      {actual === 'todo_bien' && !malo && !enviando && !error && (
        <div>
          <p className="text-xl font-bold">¿La unidad está bien?</p>
          <p className="text-[#4A5A70] mb-6">Golpes nuevos, ruidos, fallas, luces o testigos encendidos.</p>
          <button onClick={() => enviar(true)} className={`${BTN_PRI} flex items-center justify-center gap-2`}>
            <Icono n="palomita" grosor={2.4} /> Sí, todo está bien
          </button>
          <button onClick={() => setMalo(true)} className={`${BTN} mt-3 bg-white text-[#B3191F] border border-[#F1B9BB] flex items-center justify-center gap-2`}>
            <Icono n="alerta" /> No, quiero reportar algo
          </button>
        </div>
      )}
      {actual === 'todo_bien' && malo && !enviando && !error && (
        <NotaDeVoz onEnviar={(audio, nota) => enviar(false, audio, nota)} />
      )}

      {enviando && (
        <div className="text-center mt-14">
          <span className="inline-block w-10 h-10 rounded-full border-4 border-[#E3E8EF] border-t-[#1F3F66] animate-spin" />
          <p className="text-lg font-semibold mt-4">{enviando}</p>
          <p className="text-sm text-[#6B7A90] mt-1">No cierres la app.</p>
        </div>
      )}
      {error && !enviando && (
        <div className="mt-6 rounded-xl bg-[#FDECEC] border border-[#F1B9BB] p-4">
          <p className="text-[#8E1418]">{error}</p>
          <button onClick={() => setError('')} className={`${BTN_PRI} mt-3`}>Intentar de nuevo</button>
        </div>
      )}
    </Pantalla>
  )
}

// ------------------------------------------------------------
// CÁMARA: visor dentro de la app. Tomas la foto y pasa sola
// a la siguiente, sin "Aceptar" ni "Siguiente".
// ------------------------------------------------------------
function Camara({ fotos, onFoto, onListo }: { fotos: Record<string, EstadoFoto>; onFoto: (lado: string, b: Blob) => void; onListo: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const flujo = useRef<MediaStream | null>(null)
  const inputRespaldo = useRef<HTMLInputElement>(null)
  const primeraFaltante = () => FOTOS.findIndex(f => !fotos[f.clave])
  const [idx, setIdx] = useState(() => Math.max(0, primeraFaltante()))
  const [sinCamara, setSinCamara] = useState(false)
  const [lista, setLista] = useState(false)
  const [destello, setDestello] = useState(false)
  const tomando = useRef(false)
  const completas = FOTOS.every(f => fotos[f.clave])

  useEffect(() => {
    let cancelado = false
    ;(async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false,
        })
        if (cancelado) { s.getTracks().forEach(t => t.stop()); return }
        flujo.current = s
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}) }
        setLista(true)
      } catch { setSinCamara(true) }
    })()
    return () => { cancelado = true; flujo.current?.getTracks().forEach(t => t.stop()) }
  }, [])

  // Pasa sola a la siguiente foto que falte; con las 5, sigue al siguiente paso
  function avanzar(desde: number) {
    const falta = (f: { clave: string }, i: number) => i !== desde && !fotos[f.clave]
    const sig = FOTOS.findIndex((f, i) => i > desde && falta(f, i))
    if (sig >= 0) setIdx(sig)
    else {
      const otra = FOTOS.findIndex(falta)
      if (otra >= 0) setIdx(otra)
      else setTimeout(onListo, 500)   // ya están las 5: sigue solo
    }
  }

  // Toma la foto del visor y pasa de inmediato a la siguiente
  function tomar() {
    const v = video.current
    if (!v || !v.videoWidth || tomando.current) return
    tomando.current = true
    const escala = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(v.videoWidth * escala); c.height = Math.round(v.videoHeight * escala)
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height)
    const lado = FOTOS[idx].clave
    c.toBlob(blob => { if (blob) onFoto(lado, blob) }, 'image/jpeg', 0.72)
    setDestello(true); vibrar(25); setTimeout(() => setDestello(false), 160)
    avanzar(idx)
    setTimeout(() => { tomando.current = false }, 350)
  }

  async function alElegirArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    const blob = await comprimirFoto(archivo)
    onFoto(FOTOS[idx].clave, blob)
    avanzar(idx)
  }

  const info = FOTOS[idx]
  return (
    <div>
      <div className="relative rounded-2xl overflow-hidden bg-[#0E1A2B] aspect-[3/4]">
        {!sinCamara && <video ref={video} playsInline muted className="absolute inset-0 w-full h-full object-cover" />}
        {sinCamara && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white/80 p-6 text-center">
            <Icono n="camara" className="w-10 h-10 mb-3" />
            <p>No se pudo abrir la cámara aquí. Usa el botón de abajo para tomar la foto con la cámara del teléfono.</p>
          </div>
        )}
        {!lista && !sinCamara && <p className="absolute inset-0 flex items-center justify-center text-white/70">Abriendo cámara…</p>}
        {/* Indicación del lado */}
        <div key={idx} className="absolute top-0 inset-x-0 p-3 bg-gradient-to-b from-black/60 to-transparent text-white animate-[entra_.25s_ease-out]">
          <p className="text-xs text-white/75">Foto {idx + 1} de {FOTOS.length}</p>
          <p className="text-xl font-bold">{info.titulo.charAt(0) + info.titulo.slice(1).toLowerCase()}</p>
          <p className="text-sm text-white/85">{info.ayuda}</p>
        </div>
        <div className="absolute bottom-3 right-3 bg-white/90 rounded-xl p-1.5"><DibujoCamioneta lado={info.clave} /></div>
        {destello && <div className="absolute inset-0 bg-white/80" />}
      </div>

      {/* Disparador */}
      <div className="flex items-center justify-center mt-4">
        {!sinCamara ? (
          <button onClick={tomar} disabled={!lista} aria-label="Tomar foto"
            className="w-[72px] h-[72px] rounded-full border-4 border-[#1F3F66] p-1 active:scale-95 transition disabled:opacity-40">
            <span className="block w-full h-full rounded-full bg-[#1F3F66]" />
          </button>
        ) : (
          <>
            <input ref={inputRespaldo} type="file" accept="image/*" capture="environment" className="hidden" onChange={alElegirArchivo} />
            <button onClick={() => inputRespaldo.current?.click()} className={`${BTN_PRI} flex items-center justify-center gap-2`}>
              <Icono n="camara" /> Tomar foto
            </button>
          </>
        )}
      </div>

      {/* Miniaturas: toca una para repetirla */}
      <div className="grid grid-cols-5 gap-2 mt-4">
        {FOTOS.map((f, i) => {
          const ef = fotos[f.clave]
          return (
            <button key={f.clave} onClick={() => setIdx(i)} className="text-center">
              <span className={`relative block aspect-square rounded-lg overflow-hidden border-2 ${i === idx ? 'border-[#1F3F66]' : 'border-[#E3E8EF]'} bg-[#EEF1F5]`}>
                {ef?.vista && <img src={ef.vista} alt="" className="w-full h-full object-cover" />}
                {ef && !ef.vista && <span className="absolute inset-0 flex items-center justify-center text-[#1B7A43]"><Icono n="palomita" grosor={2.5} /></span>}
                {ef?.estado === 'error' && <span className="absolute inset-0 bg-[#D9272D]/70 flex items-center justify-center text-white"><Icono n="alerta" /></span>}
              </span>
              <span className={`block text-[11px] mt-1 leading-tight ${i === idx ? 'text-[#1F3F66] font-semibold' : 'text-[#6B7A90]'}`}>{f.clave === 'chofer' ? 'Chofer' : f.clave === 'copiloto' ? 'Copiloto' : f.titulo.charAt(0) + f.titulo.slice(1).toLowerCase()}</span>
            </button>
          )
        })}
      </div>
      {completas && (
        <button onClick={onListo} className={`${BTN_PRI} mt-5`}>Continuar</button>
      )}
      {!completas && <p className="text-xs text-[#6B7A90] text-center mt-3">Toca una miniatura si quieres repetir esa foto.</p>}
    </div>
  )
}


// ------------------------------------------------------------
// FOTO DEL NIVEL: visor chico arriba de la barra de nivel.
// Toma la foto, se queda la vista previa y puede repetirla.
// ------------------------------------------------------------
function FotoNivel({ titulo, ayuda, foto, onFoto }: { titulo: string; ayuda: string; foto?: EstadoFoto; onFoto: (b: Blob) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const flujo = useRef<MediaStream | null>(null)
  const inputRespaldo = useRef<HTMLInputElement>(null)
  const [repetir, setRepetir] = useState(false)
  const [lista, setLista] = useState(false)
  const [sinCamara, setSinCamara] = useState(false)
  const [destello, setDestello] = useState(false)
  const verVisor = !foto || repetir

  useEffect(() => {
    if (!verVisor) return
    let cancelado = false
    setLista(false)
    ;(async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false,
        })
        if (cancelado) { s.getTracks().forEach(t => t.stop()); return }
        flujo.current = s
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}) }
        setLista(true)
      } catch { setSinCamara(true) }
    })()
    return () => { cancelado = true; flujo.current?.getTracks().forEach(t => t.stop()); flujo.current = null }
  }, [verVisor])

  function tomar() {
    const v = video.current
    if (!v || !v.videoWidth) return
    const escala = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(v.videoWidth * escala); c.height = Math.round(v.videoHeight * escala)
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height)
    c.toBlob(b => { if (b) { onFoto(b); setRepetir(false) } }, 'image/jpeg', 0.75)
    setDestello(true); vibrar(25); setTimeout(() => setDestello(false), 160)
  }
  async function alElegirArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    onFoto(await comprimirFoto(archivo)); setRepetir(false)
  }

  return (
    <div>
      <div className="relative rounded-2xl overflow-hidden bg-[#0E1A2B] h-[34vh] min-h-[220px]">
        {verVisor && !sinCamara && <video ref={video} playsInline muted className="absolute inset-0 w-full h-full object-cover" />}
        {verVisor && !lista && !sinCamara && <p className="absolute inset-0 flex items-center justify-center text-white/70">Abriendo cámara…</p>}
        {verVisor && sinCamara && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white/80 p-5 text-center">
            <Icono n="camara" className="w-9 h-9 mb-2" />
            <p className="text-sm">No se pudo abrir la cámara aquí. Usa el botón para tomar la foto con la cámara del teléfono.</p>
          </div>
        )}
        {!verVisor && foto && (
          foto.vista
            ? <img src={foto.vista} alt="" className="absolute inset-0 w-full h-full object-cover" />
            : <div className="absolute inset-0 flex items-center justify-center text-white"><Icono n="palomita" className="w-10 h-10" grosor={2.5} /></div>
        )}
        <div className="absolute top-0 inset-x-0 p-3 bg-gradient-to-b from-black/60 to-transparent text-white">
          <p className="font-bold">{titulo}</p>
          {verVisor && <p className="text-sm text-white/85">{ayuda}</p>}
        </div>
        {destello && <div className="absolute inset-0 bg-white/80" />}
        {/* Botón dentro del visor */}
        <div className="absolute bottom-3 inset-x-0 flex justify-center">
          {verVisor && !sinCamara && (
            <button onClick={tomar} disabled={!lista} aria-label="Tomar foto"
              className="w-16 h-16 rounded-full border-4 border-white p-1 active:scale-95 transition disabled:opacity-40">
              <span className="block w-full h-full rounded-full bg-white" />
            </button>
          )}
          {verVisor && sinCamara && (
            <>
              <input ref={inputRespaldo} type="file" accept="image/*" capture="environment" className="hidden" onChange={alElegirArchivo} />
              <button onClick={() => inputRespaldo.current?.click()} className="px-5 h-11 rounded-xl bg-white text-[#1F3F66] font-semibold flex items-center gap-2">
                <Icono n="camara" /> Tomar foto
              </button>
            </>
          )}
          {!verVisor && (
            <button onClick={() => setRepetir(true)} className="px-4 h-10 rounded-xl bg-white/90 text-[#1F3F66] text-sm font-semibold flex items-center gap-2">
              <Icono n="camara" className="w-4 h-4" /> Repetir foto
            </button>
          )}
        </div>
        {foto?.estado === 'error' && !verVisor && (
          <span className="absolute top-3 right-3 bg-[#D9272D] text-white text-xs font-semibold px-2 py-1 rounded-md">No se subió, se reintenta al enviar</span>
        )}
      </div>
    </div>
  )
}

// Camioneta vista desde arriba, con el lado que toca marcado en rojo
function DibujoCamioneta({ lado }: { lado: string }) {
  const r = '#D9272D', n = '#1F3F66'
  return (
    <svg viewBox="0 0 60 90" className="w-10 h-14" aria-hidden>
      <rect x="14" y="8" width="32" height="74" rx="8" fill={lado === 'interior' ? '#FADADB' : '#fff'} stroke={n} strokeWidth="2.5" />
      <rect x="18" y="14" width="24" height="10" rx="2.5" fill={n} opacity=".25" />
      {lado === 'frente' && <line x1="17" y1="8" x2="43" y2="8" stroke={r} strokeWidth="5" strokeLinecap="round" />}
      {lado === 'trasera' && <line x1="17" y1="82" x2="43" y2="82" stroke={r} strokeWidth="5" strokeLinecap="round" />}
      {lado === 'chofer' && <line x1="14" y1="14" x2="14" y2="76" stroke={r} strokeWidth="5" strokeLinecap="round" />}
      {lado === 'copiloto' && <line x1="46" y1="14" x2="46" y2="76" stroke={r} strokeWidth="5" strokeLinecap="round" />}
      <text x="30" y="5" fontSize="5" textAnchor="middle" fill={n} fontWeight="700">FRENTE</text>
    </svg>
  )
}

// ------------------------------------------------------------
// MEDIDOR: barra vertical que se traba en cada marca
// (Lleno · 3/4 · 1/2 · 1/4 · Bajo). Se desliza con el dedo
// o se toca directo la marca.
// ------------------------------------------------------------
function Medidor({ opciones, valor, ayuda, onCambio, onContinuar, compacto, fotoLista = true }: {
  opciones: { valor: string; texto: string }[]; valor: string; ayuda: string
  onCambio: (v: string) => void; onContinuar: () => void; compacto?: boolean; fotoLista?: boolean
}) {
  const alto = compacto ? 'h-[190px]' : 'h-[300px]'
  const pista = useRef<HTMLDivElement>(null)
  const arrastrando = useRef(false)
  const n = opciones.length
  const idx = opciones.findIndex(o => o.valor === valor)   // 0 = arriba (lleno)
  const nivel = idx < 0 ? null : (n - 1 - idx) / (n - 1)    // 1 = lleno, 0 = bajo
  const color = idx === n - 1 ? '#D9272D' : idx === n - 2 ? '#E0A100' : '#1F3F66'

  function elegirPorY(clientY: number) {
    const r = pista.current!.getBoundingClientRect()
    const t = Math.min(1, Math.max(0, (clientY - r.top) / r.height))
    const i = Math.round(t * (n - 1))
    if (opciones[i].valor !== valor) { vibrar(15); onCambio(opciones[i].valor) }
  }

  return (
    <div>
      <p className={`text-[#4A5A70] ${compacto ? 'mb-3 mt-4 text-sm' : 'mb-5'}`}>{ayuda} Desliza la barra hasta el nivel.</p>
      <div className="flex items-stretch justify-center gap-5 select-none">
        {/* Barra */}
        <div ref={pista}
          className={`relative w-24 ${alto} rounded-2xl bg-[#EEF1F5] border border-[#D5DCE6] touch-none cursor-pointer`}
          onPointerDown={e => { arrastrando.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); elegirPorY(e.clientY) }}
          onPointerMove={e => { if (arrastrando.current) elegirPorY(e.clientY) }}
          onPointerUp={() => { arrastrando.current = false }}
          onPointerCancel={() => { arrastrando.current = false }}
          role="slider" aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={idx < 0 ? undefined : n - 1 - idx}
          aria-valuetext={idx < 0 ? 'Sin elegir' : opciones[idx].texto} tabIndex={0}
          onKeyDown={e => {
            const cur = idx < 0 ? Math.floor(n / 2) : idx
            if (e.key === 'ArrowUp') onCambio(opciones[Math.max(0, cur - 1)].valor)
            if (e.key === 'ArrowDown') onCambio(opciones[Math.min(n - 1, cur + 1)].valor)
          }}>
          {/* Relleno */}
          {nivel !== null && (
            <div className="absolute inset-x-0 bottom-0 rounded-2xl transition-all duration-150"
              style={{ height: `${Math.max(8, nivel * 100)}%`, background: color, opacity: .9 }} />
          )}
          {/* Marcas */}
          {opciones.map((_, i) => (
            <span key={i} className="absolute left-0 right-0 h-px bg-[#9AA7B8]/60" style={{ top: `${(i / (n - 1)) * 100}%` }} />
          ))}
          {/* Manija */}
          {idx >= 0 && (
            <span className="absolute left-[-6px] right-[-6px] h-4 -mt-2 rounded-md bg-white border-2 shadow transition-all duration-150"
              style={{ top: `${(idx / (n - 1)) * 100}%`, borderColor: color }} />
          )}
        </div>
        {/* Etiquetas */}
        <div className={`relative ${alto} w-28`}>
          {opciones.map((o, i) => (
            <button key={o.valor} onClick={() => { vibrar(15); onCambio(o.valor) }}
              className={`absolute left-0 -translate-y-1/2 px-3 py-1.5 rounded-lg text-[17px] transition ${o.valor === valor ? 'bg-[#1F3F66] text-white font-bold' : 'text-[#4A5A70] font-medium'}`}
              style={{ top: `${(i / (n - 1)) * 100}%` }}>
              {o.texto}
            </button>
          ))}
        </div>
      </div>
      <button onClick={onContinuar} disabled={idx < 0 || !fotoLista} className={`${BTN_PRI} ${compacto ? 'mt-5' : 'mt-8'}`}>
        {!fotoLista ? 'Falta la foto' : idx < 0 ? 'Elige el nivel' : `Confirmar: ${opciones[idx].texto}`}
      </button>
    </div>
  )
}

// ------------------------------------------------------------
// NOTA DE VOZ: toca para hablar, toca para terminar
// ------------------------------------------------------------
function NotaDeVoz({ onEnviar }: { onEnviar: (audio: Blob | null, nota?: string) => void }) {
  const [grabando, setGrabando] = useState(false)
  const [audio, setAudio] = useState<Blob | null>(null)
  const [url, setUrl] = useState('')
  const [segundos, setSegundos] = useState(0)
  const [escribir, setEscribir] = useState(false)
  const [texto, setTexto] = useState('')
  const rec = useRef<MediaRecorder | null>(null)
  const trozos = useRef<Blob[]>([])
  const reloj = useRef<any>(null)

  async function empezar() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const r = new MediaRecorder(stream)
      trozos.current = []
      r.ondataavailable = e => { if (e.data.size) trozos.current.push(e.data) }
      r.onstop = () => {
        stream.getTracks().forEach(t => t.stop())
        const b = new Blob(trozos.current, { type: r.mimeType || 'audio/webm' })
        setAudio(b); setUrl(URL.createObjectURL(b))
      }
      r.start(); rec.current = r
      setGrabando(true); setSegundos(0); setAudio(null)
      reloj.current = setInterval(() => setSegundos(s => {
        if (s >= 119) { terminar(); return s }
        return s + 1
      }), 1000)
    } catch { setEscribir(true) }
  }
  function terminar() {
    clearInterval(reloj.current)
    if (rec.current?.state === 'recording') rec.current.stop()
    setGrabando(false)
  }
  useEffect(() => () => clearInterval(reloj.current), [])

  if (escribir) return (
    <div>
      <p className="text-xl font-bold">¿Qué tiene la unidad?</p>
      <p className="text-[#4A5A70] mb-4">Descríbelo en pocas palabras.</p>
      <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={4}
        className={`${TARJETA} w-full p-4 text-[17px] outline-none focus:border-[#1F3F66]`} placeholder="Ej. golpe en la puerta trasera" />
      <button disabled={!texto.trim()} onClick={() => onEnviar(null, texto.trim())} className={`${BTN_PRI} mt-4`}>Enviar reporte</button>
      <button onClick={() => setEscribir(false)} className="w-full mt-2 py-2 text-sm text-[#6B7A90] underline underline-offset-2">Mejor grabar audio</button>
    </div>
  )

  return (
    <div>
      <p className="text-xl font-bold">Cuéntanos qué tiene</p>
      <p className="text-[#4A5A70] mb-6">{grabando ? 'Grabando… habla con normalidad.' : audio ? 'Escucha tu nota y envíala.' : 'Toca el micrófono, habla y vuelve a tocar para terminar.'}</p>
      {!audio && (
        <div className="flex flex-col items-center">
          <button onClick={grabando ? terminar : empezar} aria-label={grabando ? 'Terminar' : 'Grabar'}
            className={`w-24 h-24 rounded-full flex items-center justify-center text-white shadow-md active:scale-95 transition ${grabando ? 'bg-[#B3191F] animate-pulse' : 'bg-[#D9272D]'}`}>
            <Icono n={grabando ? 'alto' : 'micro'} className="w-10 h-10" />
          </button>
          <p className="mt-3 font-semibold text-[#14213D]">{grabando ? `Terminar · ${segundos}s` : 'Grabar nota de voz'}</p>
        </div>
      )}
      {audio && (
        <>
          <audio controls src={url} className="w-full" />
          <button onClick={() => onEnviar(audio)} className={`${BTN_PRI} mt-5`}>Enviar reporte</button>
          <button onClick={() => { setAudio(null); setUrl('') }} className={`${BTN_SEC} mt-3 flex items-center justify-center gap-2`}>
            <Icono n="repetir" className="w-4 h-4" /> Grabar otra vez
          </button>
        </>
      )}
      {!grabando && !audio && (
        <button onClick={() => setEscribir(true)} className="w-full mt-6 py-2 text-sm text-[#6B7A90] underline underline-offset-2">Prefiero escribirlo</button>
      )}
    </div>
  )
}
