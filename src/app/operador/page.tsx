'use client'
// ============================================================
// APP DE OPERADORES
// Entran con su nombre + PIN (se queda guardado en el celular).
// Ven su servicio del día y, antes de abrir su sobre, hacen la
// revisión de la unidad: 5 fotos, niveles, gasolina y kilometraje.
// Al regresar: 5 fotos, kilometraje y "¿todo bien?".
// Pensada para usarse con un dedo, letra grande y pocos pasos.
// ============================================================
import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { ordenarOperadores } from '@/lib/operadores'
import {
  FOTOS, NIVELES, GASOLINA, MOTIVOS_OMISION, BLOQUEO_DESDE,
  hoyLocal, huellaPin, comprimirFoto, subirArchivo, slug, type LadoFoto,
} from '@/lib/revision'
import {
  mensajeVoyLlegando, mensajeYaLlegue, linkWhatsApp, telefonoLlamada, estaPagado, totalPax, type Pasajero,
} from '@/lib/manifiesto'

const CLAVE_SESION = 'tt-operador-sesion'
type Sesion = { id: string; nombre: string; huella: string }

function leerLocal(clave: string) { try { return JSON.parse(localStorage.getItem(clave) || 'null') } catch { return null } }
function guardarLocal(clave: string, v: any) { try { localStorage.setItem(clave, JSON.stringify(v)) } catch {} }
function borrarLocal(clave: string) { try { localStorage.removeItem(clave) } catch {} }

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

  if (!listo) return <Pantalla><p className="text-center text-xl text-blue-100 mt-32">Cargando…</p></Pantalla>
  if (!sesion) return <Entrar supabase={supabase} onEntrar={s => { guardarLocal(CLAVE_SESION, s); setSesion(s) }} />
  return <MiDia supabase={supabase} sesion={sesion} onSalir={() => { borrarLocal(CLAVE_SESION); setSesion(null) }} />
}

function Pantalla({ children }: { children: React.ReactNode }) {
  return <div className="max-w-md mx-auto min-h-screen px-4 pb-10 pt-5 select-none">{children}</div>
}

// ============================================================
// ENTRAR: toca tu nombre y pon tu PIN
// ============================================================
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
    setPin(nuevo); setError('')
    if (nuevo.length === 4) {
      const huella = await huellaPin(elegido.id, nuevo)
      if (huella === elegido.pin_hash) onEntrar({ id: elegido.id, nombre: elegido.nombre, huella })
      else { setError('PIN incorrecto, intenta otra vez'); setTimeout(() => setPin(''), 400) }
    }
  }

  return (
    <Pantalla>
      <div className="text-center mt-6 mb-8">
        <div className="text-6xl">🚐</div>
        <h1 className="text-3xl font-bold mt-2">Turiticket</h1>
        <p className="text-blue-200 text-lg">Operadores</p>
      </div>
      {!elegido ? (
        <>
          <p className="text-2xl font-semibold text-center mb-4">¿Quién eres?</p>
          {cargando && <p className="text-center text-blue-200">Cargando…</p>}
          {!cargando && !ops.length && <p className="text-center text-blue-200 text-lg">Aún no hay operadores con PIN. Pídele a oficina que te dé de alta.</p>}
          <div className="grid grid-cols-2 gap-3">
            {ops.map(o => (
              <button key={o.id} onClick={() => { setElegido(o); setPin('') }}
                className="bg-white text-[#0b1f3a] rounded-2xl py-6 text-2xl font-bold active:scale-95 transition">{o.nombre}</button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="text-2xl font-semibold text-center">Hola, {elegido.nombre} 👋</p>
          <p className="text-lg text-blue-200 text-center mb-5">Pon tu PIN</p>
          <div className="flex justify-center gap-4 mb-3">
            {[0, 1, 2, 3].map(i => <span key={i} className={`w-6 h-6 rounded-full border-2 border-white ${pin.length > i ? 'bg-white' : ''}`} />)}
          </div>
          <p className="text-center text-red-300 text-lg h-8">{error}</p>
          <div className="grid grid-cols-3 gap-3">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'borrar'].map((d, i) => d === '' ? <span key={i} /> : (
              <button key={i} onClick={() => teclear(d)}
                className={`rounded-2xl py-5 text-3xl font-bold active:scale-95 transition ${d === 'borrar' ? 'bg-white/10 text-xl' : 'bg-white/15'}`}>
                {d === 'borrar' ? '⌫ Borrar' : d}
              </button>
            ))}
          </div>
          <button onClick={() => setElegido(null)} className="w-full mt-6 py-4 text-lg text-blue-200">← No soy {elegido.nombre}</button>
        </>
      )}
    </Pantalla>
  )
}

// ============================================================
// MI DÍA: servicios de hoy, revisión y sobre
// ============================================================
function etiquetaServicio(a: any) {
  const t = (a.tipo || '').toLowerCase()
  if (t === 'tour') return `Tour ${a.destino || ''}`.trim()
  if (t === 'renta') return 'Renta'
  if (t === 'local') return 'Locales'
  if (t === 'oficina') return 'Oficina'
  return a.destino || a.tipo || 'Servicio'
}
function clienteDeNota(nota?: string) {
  const m = (nota || '').match(/Cliente:([^|]*)/i)
  return m ? m[1].trim() : ''
}
function notaLimpia(nota?: string) {
  return (nota || '').split('|').filter(x => !/^\s*Cliente:/i.test(x)).join(' · ').trim()
}

function MiDia({ supabase, sesion, onSalir }: { supabase: any; sesion: Sesion; onSalir: () => void }) {
  const hoy = hoyLocal()
  const [asigs, setAsigs] = useState<any[]>([])
  const [revs, setRevs] = useState<any[]>([])
  const [mans, setMans] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorCarga, setErrorCarga] = useState(false)
  const [revision, setRevision] = useState<null | { momento: 'salida' | 'regreso'; grupo: any }>(null)
  const [omitir, setOmitir] = useState<null | { momento: 'salida' | 'regreso'; grupo: any }>(null)

  async function cargar() {
    setCargando(true); setErrorCarga(false)
    const [a, r] = await Promise.all([
      supabase.from('asignaciones').select('*, unidades(nombre)').eq('fecha', hoy).eq('operador_id', sesion.id).order('hora_inicio'),
      supabase.from('revisiones_unidad').select('*').eq('fecha', hoy).eq('operador_id', sesion.id),
    ])
    if (a.error) setErrorCarga(true)
    setAsigs(a.data || []); setRevs(r.data || [])
    const ids = (a.data || []).map((x: any) => x.id)
    if (ids.length) {
      const m = await supabase.from('manifiestos').select('*').in('asignacion_id', ids)
      setMans(m.data || [])
    }
    setCargando(false)
  }
  useEffect(() => { cargar() }, []) // eslint-disable-line react-hooks/exhaustive-deps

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
  const saludo = new Date().getHours() < 12 ? 'Buenos días' : new Date().getHours() < 19 ? 'Buenas tardes' : 'Buenas noches'

  if (revision) return (
    <Revision supabase={supabase} sesion={sesion} momento={revision.momento} grupo={revision.grupo} hoy={hoy}
      onCancelar={() => setRevision(null)} onTerminar={() => { setRevision(null); cargar() }} />
  )

  return (
    <Pantalla>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-2xl font-bold">{saludo}, {sesion.nombre} 👋</p>
          <p className="text-blue-200 text-lg">{fechaBonita}</p>
        </div>
        <button onClick={onSalir} className="text-blue-300 text-sm py-2 px-2">Salir</button>
      </div>

      {cargando && <p className="text-center text-xl text-blue-200 mt-16">Cargando tu día…</p>}
      {!cargando && errorCarga && (
        <div className="mt-10 text-center">
          <p className="text-xl">No se pudo cargar. Revisa tu internet.</p>
          <button onClick={cargar} className="mt-4 bg-white text-[#0b1f3a] rounded-2xl px-8 py-4 text-xl font-bold">Reintentar</button>
        </div>
      )}
      {!cargando && !errorCarga && !grupos.length && (
        <div className="mt-16 text-center">
          <div className="text-6xl">😊</div>
          <p className="text-2xl mt-3">Hoy no tienes servicios asignados</p>
          <button onClick={cargar} className="mt-6 text-blue-200 text-lg underline">Actualizar</button>
        </div>
      )}

      {grupos.map(g => {
        const salida = revs.find(r => r.momento === 'salida' && r.unidad_id === g.unidadId)
        const regreso = revs.find(r => r.momento === 'regreso' && r.unidad_id === g.unidadId)
        const practica = hoy < BLOQUEO_DESDE
        const sobreAbierto = !!salida || practica
        return (
          <div key={g.clave} className="mt-6">
            <div className="bg-white text-[#0b1f3a] rounded-3xl p-5">
              <p className="text-sm font-semibold text-gray-500">HOY</p>
              <p className="text-2xl font-bold leading-tight">{g.asigs.map(etiquetaServicio).join(' + ')}</p>
              <p className="text-xl mt-1">🚐 {g.unidad || 'Unidad por confirmar'}</p>

              {!salida && (
                <>
                  <button onClick={() => setRevision({ momento: 'salida', grupo: g })} disabled={!g.unidadId}
                    className="w-full mt-5 bg-green-600 text-white rounded-2xl py-6 text-2xl font-bold active:scale-95 transition disabled:opacity-40">
                    📸 EMPEZAR REVISIÓN
                  </button>
                  <button onClick={() => setOmitir({ momento: 'salida', grupo: g })} className="w-full mt-3 py-2 text-gray-500 underline">
                    No pude hacer la revisión
                  </button>
                </>
              )}
              {salida && !regreso && (
                <p className="mt-4 text-green-700 font-semibold text-lg">✅ Revisión de salida hecha {salida.omitida ? '(sin fotos)' : ''}</p>
              )}
              {regreso && <p className="mt-4 text-green-700 font-semibold text-lg">✅ Unidad entregada. ¡Gracias!</p>}
            </div>

            {!sobreAbierto && (
              <div className="mt-3 rounded-3xl border-2 border-dashed border-white/30 p-6 text-center">
                <div className="text-4xl">🔒</div>
                <p className="text-xl mt-2">Tu sobre se abre al terminar la revisión</p>
              </div>
            )}

            {sobreAbierto && (
              <>
                {!salida && practica && (
                  <p className="mt-3 bg-yellow-400 text-[#0b1f3a] rounded-2xl px-4 py-3 font-semibold">
                    Semana de práctica: a partir del {new Date(BLOQUEO_DESDE + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })} el sobre se abre solo con la revisión.
                  </p>
                )}
                {g.asigs.map((a: any) => <Sobre key={a.id} a={a} manifiesto={mans.find(m => m.asignacion_id === a.id)} operador={sesion.nombre} unidad={g.unidad} />)}
                {salida && !regreso && (
                  <>
                    <button onClick={() => setRevision({ momento: 'regreso', grupo: g })}
                      className="w-full mt-4 bg-blue-500 text-white rounded-2xl py-6 text-2xl font-bold active:scale-95 transition">
                      🏁 YA REGRESÉ · ENTREGAR UNIDAD
                    </button>
                    <button onClick={() => setOmitir({ momento: 'regreso', grupo: g })} className="w-full mt-2 py-2 text-blue-200 underline">
                      No pude hacer la revisión de regreso
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        )
      })}

      {omitir && <Omitir supabase={supabase} sesion={sesion} hoy={hoy} {...omitir}
        onCerrar={() => setOmitir(null)} onListo={() => { setOmitir(null); cargar() }} />}
    </Pantalla>
  )
}

function Sobre({ a, manifiesto, operador, unidad }: { a: any; manifiesto?: any; operador: string; unidad: string }) {
  const cliente = clienteDeNota(a.nota)
  const nota = notaLimpia(a.nota)
  const pasajeros: Pasajero[] = [...(manifiesto?.pasajeros || [])].sort((x, y) => (x.pickup || '').localeCompare(y.pickup || ''))
  const tour = manifiesto?.tour || etiquetaServicio(a)
  if (pasajeros.length) return (
    <div className="mt-3 bg-white/10 rounded-3xl p-4">
      <p className="text-sm font-semibold text-blue-200">✉️ TU SOBRE</p>
      <p className="text-2xl font-bold leading-tight">{tour}</p>
      <p className="text-blue-100 text-lg">👥 {pasajeros.reduce((t, p) => t + totalPax(p.pax), 0)} pasajeros · {pasajeros.length} recolecciones</p>
      {nota && <p className="mt-2 text-lg">📝 {nota}</p>}
      <div className="space-y-3 mt-4">
        {pasajeros.map((p, i) => {
          const pagado = estaPagado(p.saldo)
          const tel = telefonoLlamada(p.telefono)
          return (
            <div key={i} className="bg-white text-[#0b1f3a] rounded-2xl p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-3xl font-bold text-blue-700 leading-none">{p.pickup || '—'}</p>
                  <p className="text-xl font-bold mt-2 leading-tight">{p.nombre}</p>
                  <p className="text-lg">📍 {p.hotel}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-lg font-semibold">👥 {totalPax(p.pax) || p.pax}</p>
                  <p className={`mt-1 text-sm font-bold px-2 py-1 rounded-lg ${pagado ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {pagado ? 'PAGADO' : `COBRAR ${p.saldo}`}
                  </p>
                </div>
              </div>
              {p.telefono && <p className="text-gray-500 mt-1">{p.telefono}</p>}
              {p.telefono && (
                <div className="grid grid-cols-3 gap-2 mt-3">
                  <a href={`tel:${tel}`} className="bg-gray-200 rounded-xl py-3 text-center font-bold active:scale-95 transition">📞<span className="block text-sm">Llamar</span></a>
                  <a href={linkWhatsApp(p.telefono, mensajeVoyLlegando(p, { operador, tour }))} target="_blank" rel="noreferrer"
                    className="bg-green-600 text-white rounded-xl py-3 text-center font-bold active:scale-95 transition">💬<span className="block text-sm">Voy llegando</span></a>
                  <a href={linkWhatsApp(p.telefono, mensajeYaLlegue(p, { unidad }))} target="_blank" rel="noreferrer"
                    className="bg-blue-600 text-white rounded-xl py-3 text-center font-bold active:scale-95 transition">✅<span className="block text-sm">Ya llegué</span></a>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
  return (
    <div className="mt-3 bg-white/10 rounded-3xl p-5 space-y-3">
      <p className="text-sm font-semibold text-blue-200">✉️ TU SOBRE · {etiquetaServicio(a).toUpperCase()}</p>
      {cliente && <Dato icono="👤" titulo="Cliente" valor={cliente} />}
      {a.hora_inicio && <Dato icono="🕐" titulo="Hora de recolección" valor={a.hora_inicio} grande />}
      {a.lugar_inicio && <Dato icono="📍" titulo="Dónde" valor={a.lugar_inicio} />}
      {a.hora_fin && <Dato icono="🏁" titulo="Termina" valor={a.hora_fin} />}
      {!!a.pax && <Dato icono="👥" titulo="Pasajeros" valor={String(a.pax)} />}
      {nota && <Dato icono="📝" titulo="Notas" valor={nota} />}
    </div>
  )
}
function Dato({ icono, titulo, valor, grande }: { icono: string; titulo: string; valor: string; grande?: boolean }) {
  return (
    <div className="flex gap-3 items-start">
      <span className="text-2xl">{icono}</span>
      <div>
        <p className="text-sm text-blue-200">{titulo}</p>
        <p className={`${grande ? 'text-3xl' : 'text-xl'} font-semibold leading-tight`}>{valor}</p>
      </div>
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
    const { error } = await supabase.from('revisiones_unidad').insert({
      fecha: hoy, momento, operador_id: sesion.id, unidad_id: grupo.unidadId,
      asignacion_id: grupo.asigs[0]?.id || null, omitida: true, motivo_omision: motivo,
    })
    setGuardando(false)
    if (error) { setError('No se pudo guardar. Revisa tu internet e intenta otra vez.'); return }
    onListo()
  }
  return (
    <div className="fixed inset-0 bg-black/70 flex items-end z-50" onClick={onCerrar}>
      <div className="bg-white text-[#0b1f3a] w-full max-w-md mx-auto rounded-t-3xl p-5 pb-8" onClick={e => e.stopPropagation()}>
        <p className="text-2xl font-bold mb-1">¿Qué pasó?</p>
        <p className="text-gray-500 mb-4">Toca una opción</p>
        <div className="space-y-3">
          {MOTIVOS_OMISION.map(m => (
            <button key={m} disabled={guardando} onClick={() => elegir(m)}
              className="w-full bg-gray-100 rounded-2xl py-5 text-xl font-semibold active:scale-95 transition disabled:opacity-50">{m}</button>
          ))}
        </div>
        {error && <p className="text-red-600 mt-3">{error}</p>}
        <button onClick={onCerrar} className="w-full mt-4 py-3 text-lg text-gray-500">Cancelar</button>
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
  const pasos: string[] = [...FOTOS.map(f => 'foto:' + f.clave), ...(esSalida ? ['aceite', 'anticongelante', 'gasolina'] : []), 'km', 'todo_bien']
  const claveBorrador = `tt-revision-${hoy}-${grupo.unidadId}-${momento}`
  const borrador = useRef<any>(leerLocal(claveBorrador) || {})

  const [paso, setPaso] = useState(0)
  const [fotos, setFotos] = useState<Record<string, EstadoFoto>>(() => {
    const f: Record<string, EstadoFoto> = {}
    for (const [lado, ruta] of Object.entries(borrador.current.fotos || {})) f[lado] = { vista: '', ruta: ruta as string, estado: 'ok' }
    return f
  })
  const [aceite, setAceite] = useState<string>(borrador.current.aceite || '')
  const [anticongelante, setAnticongelante] = useState<string>(borrador.current.anticongelante || '')
  const [gasolina, setGasolina] = useState<string>(borrador.current.gasolina || '')
  const [km, setKm] = useState<string>(borrador.current.km || '')
  const [ultimoKm, setUltimoKm] = useState<number | null>(null)
  const [avisoKm, setAvisoKm] = useState('')
  const [malo, setMalo] = useState(false)
  const [enviando, setEnviando] = useState('')
  const [error, setError] = useState('')
  const [hecho, setHecho] = useState(false)
  const subidas = useRef<Record<string, Promise<void>>>({})
  const inputFoto = useRef<HTMLInputElement>(null)

  // Si cerró la app a la mitad, retoma en el primer paso que falte
  useEffect(() => {
    const b = borrador.current
    const i = pasos.findIndex(p => {
      if (p.startsWith('foto:')) return !b.fotos?.[p.slice(5)]
      if (p === 'km') return !b.km
      if (p === 'todo_bien') return true
      return !b[p]
    })
    if (i > 0) setPaso(i)
    // Último kilometraje conocido de la unidad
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

  async function alTomarFoto(e: React.ChangeEvent<HTMLInputElement>, lado: string) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    const blob = await comprimirFoto(archivo)
    const vista = URL.createObjectURL(blob)
    setFotos(f => ({ ...f, [lado]: { vista, blob, estado: 'subiendo' } }))
    subirFoto(lado, blob)
    setPaso(p => p + 1)  // pasa sola a la siguiente
  }

  function siguiente() { setAvisoKm(''); setPaso(p => p + 1) }
  function atras() { setAvisoKm(''); setMalo(false); if (paso === 0) onCancelar(); else setPaso(p => p - 1) }

  function confirmarKm() {
    const n = parseInt(km.replace(/\D/g, ''), 10)
    if (!n) { setAvisoKm('Escribe el kilometraje'); return }
    if (!avisoKm && ultimoKm) {
      if (n < ultimoKm) { setAvisoKm(`Es menos que el último registrado (${ultimoKm.toLocaleString('es-MX')}). Revisa el número. Si está bien, toca SIGUIENTE otra vez.`); return }
      if (n - ultimoKm > 1500) { setAvisoKm(`Son ${(n - ultimoKm).toLocaleString('es-MX')} km más que el último registro. Revisa el número. Si está bien, toca SIGUIENTE otra vez.`); return }
    }
    guardarBorrador({ km: String(n) })
    siguiente()
  }

  async function enviar(todoBien: boolean, audio?: Blob | null, nota?: string) {
    setError('')
    // 1) Esperar las fotos; reintentar las que fallaron
    setEnviando('Subiendo fotos…')
    for (const f of FOTOS) {
      await subidas.current[f.clave]?.catch(() => {})
    }
    let fallidas = 0
    for (const f of FOTOS) {
      if (borrador.current.fotos?.[f.clave]) continue   // ya subida
      const ef = fotos[f.clave]
      if (ef?.blob) {
        subirFoto(f.clave, ef.blob)
        await subidas.current[f.clave]?.catch(() => {})
      }
    }
    const rutas: Record<string, string> = { ...(borrador.current.fotos || {}) }
    for (const f of FOTOS) if (!rutas[f.clave]) fallidas++
    if (fallidas) { setEnviando(''); setError(`No se subieron ${fallidas} foto(s). Revisa tu internet y toca "Intentar de nuevo".`); return }

    // 2) Audio, si hay
    let rutaAudio: string | null = null
    if (audio) {
      setEnviando('Subiendo tu audio…')
      const ext = audio.type.includes('mp4') ? 'm4a' : audio.type.includes('ogg') ? 'ogg' : 'webm'
      try {
        rutaAudio = await subirArchivo(supabase, `${hoy}/${slug(grupo.unidad)}/${momento}-${Date.now()}-${slug(sesion.nombre)}-audio.${ext}`, audio, audio.type || 'audio/webm')
      } catch { setEnviando(''); setError('No se subió el audio. Revisa tu internet e intenta de nuevo.'); return }
    }

    // 3) Guardar la revisión
    setEnviando('Guardando…')
    const kmNum = parseInt(borrador.current.km || km, 10) || null
    const { error } = await supabase.from('revisiones_unidad').insert({
      fecha: hoy, momento, operador_id: sesion.id, unidad_id: grupo.unidadId, asignacion_id: grupo.asigs[0]?.id || null,
      fotos: rutas, aceite: esSalida ? aceite : null, anticongelante: esSalida ? anticongelante : null,
      gasolina: esSalida ? gasolina : null, kilometraje: kmNum, todo_bien: todoBien,
      audio: rutaAudio, nota: nota || null,
    })
    if (error) { setEnviando(''); setError('No se pudo guardar. Revisa tu internet e intenta de nuevo.'); return }
    if (kmNum) {
      await supabase.from('kilometraje_unidades').insert({
        unidad_id: grupo.unidadId, kilometraje: kmNum, fecha: hoy,
        notas: `Revisión de ${momento} · ${sesion.nombre}`,
      })
    }
    borrarLocal(claveBorrador)
    setEnviando(''); setHecho(true)
    setTimeout(onTerminar, 2200)
  }

  if (hecho) return (
    <Pantalla>
      <div className="text-center mt-32">
        <div className="text-8xl">✅</div>
        <p className="text-3xl font-bold mt-4">¡Listo, gracias!</p>
        <p className="text-xl text-blue-200 mt-2">{esSalida ? 'Ya puedes ver tu sobre' : 'Unidad entregada'}</p>
      </div>
    </Pantalla>
  )

  const actual = pasos[paso]
  const total = pasos.length

  return (
    <Pantalla>
      {/* Encabezado: atrás + avance */}
      <div className="flex items-center justify-between mb-3">
        <button onClick={atras} className="bg-white/15 rounded-2xl px-5 py-3 text-lg font-semibold">← Atrás</button>
        <p className="text-blue-200 text-lg">{esSalida ? 'Salida' : 'Regreso'} · {grupo.unidad}</p>
      </div>
      <div className="flex gap-1 mb-6">
        {pasos.map((_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i <= paso ? 'bg-green-500' : 'bg-white/20'}`} />)}
      </div>

      {/* FOTOS */}
      {actual?.startsWith('foto:') && (() => {
        const lado = actual.slice(5) as LadoFoto
        const info = FOTOS.find(f => f.clave === lado)!
        const n = FOTOS.findIndex(f => f.clave === lado) + 1
        const ya = fotos[lado]
        return (
          <div className="text-center">
            <p className="text-xl text-blue-200">Foto {n} de {FOTOS.length}</p>
            <p className="text-3xl font-bold mt-1">{info.titulo}</p>
            <DibujoCamioneta lado={lado} />
            <p className="text-lg text-blue-100 mb-5">{info.ayuda}</p>
            {ya?.vista && <img src={ya.vista} alt="" className="w-full rounded-2xl mb-4 max-h-56 object-cover" />}
            {ya && !ya.vista && <p className="text-green-300 text-lg mb-4">✅ Esta foto ya está guardada</p>}
            <input ref={inputFoto} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => alTomarFoto(e, lado)} />
            <button onClick={() => inputFoto.current?.click()}
              className="w-full bg-green-600 rounded-2xl py-7 text-3xl font-bold active:scale-95 transition">
              📷 {ya ? 'TOMAR OTRA' : 'TOMAR FOTO'}
            </button>
            {ya && <button onClick={siguiente} className="w-full mt-3 bg-white/15 rounded-2xl py-5 text-xl font-semibold">Siguiente →</button>}
          </div>
        )
      })()}

      {/* NIVELES */}
      {(actual === 'aceite' || actual === 'anticongelante') && (
        <div className="text-center">
          <div className="text-6xl">{actual === 'aceite' ? '🛢️' : '💧'}</div>
          <p className="text-3xl font-bold mt-2">{actual === 'aceite' ? 'Aceite' : 'Anticongelante'}</p>
          <p className="text-lg text-blue-100 mb-6">{actual === 'aceite' ? 'Revisa la bayoneta' : 'Revisa el depósito'}. ¿Cómo está?</p>
          <div className="space-y-4">
            {NIVELES.map(nv => {
              const sel = (actual === 'aceite' ? aceite : anticongelante) === nv.valor
              return (
                <button key={nv.valor} onClick={() => {
                  if (actual === 'aceite') setAceite(nv.valor); else setAnticongelante(nv.valor)
                  guardarBorrador({ [actual]: nv.valor }); siguiente()
                }} className={`w-full ${nv.color} rounded-2xl py-6 text-3xl font-bold active:scale-95 transition ${sel ? 'ring-4 ring-white' : ''}`}>
                  {nv.texto}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* GASOLINA */}
      {actual === 'gasolina' && (
        <div className="text-center">
          <div className="text-6xl">⛽</div>
          <p className="text-3xl font-bold mt-2">Gasolina</p>
          <p className="text-lg text-blue-100 mb-6">¿Cuánto marca?</p>
          <div className="grid grid-cols-2 gap-4">
            {GASOLINA.map((g, i) => (
              <button key={g} onClick={() => { setGasolina(g); guardarBorrador({ gasolina: g }); siguiente() }}
                className={`rounded-2xl py-6 font-bold active:scale-95 transition ${['bg-red-600', 'bg-yellow-500', 'bg-lime-600', 'bg-green-600'][i]} ${gasolina === g ? 'ring-4 ring-white' : ''}`}>
                <span className="block text-3xl">{g === 'lleno' ? 'Lleno' : g}</span>
                <span className="flex justify-center gap-1 mt-2">{[0, 1, 2, 3].map(k => <span key={k} className={`w-4 h-6 rounded ${k <= i ? 'bg-white' : 'bg-white/30'}`} />)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* KILOMETRAJE */}
      {actual === 'km' && (
        <div className="text-center">
          <div className="text-6xl">🔢</div>
          <p className="text-3xl font-bold mt-2">Kilometraje</p>
          <p className="text-lg text-blue-100 mb-5">{ultimoKm ? 'Ya está el último registrado: corrige solo lo que cambió' : 'Escribe lo que marca el tablero'}</p>
          <input inputMode="numeric" pattern="[0-9]*" value={km}
            onChange={e => { setKm(e.target.value.replace(/\D/g, '').slice(0, 7)); setAvisoKm('') }}
            className="w-full bg-white text-[#0b1f3a] rounded-2xl py-5 text-5xl font-bold text-center tracking-wider" />
          <p className="text-blue-200 mt-2">kilómetros</p>
          {avisoKm && <p className="mt-4 bg-yellow-400 text-[#0b1f3a] rounded-2xl p-4 text-lg font-semibold">{avisoKm}</p>}
          <button onClick={confirmarKm} className="w-full mt-6 bg-green-600 rounded-2xl py-6 text-2xl font-bold active:scale-95 transition">SIGUIENTE →</button>
        </div>
      )}

      {/* ¿TODO BIEN? */}
      {actual === 'todo_bien' && !malo && !enviando && (
        <div className="text-center">
          <p className="text-3xl font-bold mt-4">¿Todo bien con la camioneta?</p>
          <p className="text-lg text-blue-100 mb-8">Golpes nuevos, ruidos, fallas, luces…</p>
          <button onClick={() => enviar(true)} className="w-full bg-green-600 rounded-2xl py-8 text-4xl font-bold active:scale-95 transition">✅ Sí</button>
          <button onClick={() => setMalo(true)} className="w-full mt-4 bg-yellow-500 text-[#0b1f3a] rounded-2xl py-8 text-4xl font-bold active:scale-95 transition">⚠️ No</button>
        </div>
      )}
      {actual === 'todo_bien' && malo && !enviando && (
        <NotaDeVoz onEnviar={(audio, nota) => enviar(false, audio, nota)} />
      )}

      {enviando && (
        <div className="text-center mt-20">
          <div className="text-6xl animate-pulse">⏳</div>
          <p className="text-2xl mt-4">{enviando}</p>
          <p className="text-blue-200 mt-2">No cierres la app</p>
        </div>
      )}
      {error && !enviando && (
        <div className="mt-6 bg-red-600 rounded-2xl p-5 text-center">
          <p className="text-xl">{error}</p>
          <button onClick={() => { setError(''); setMalo(false) }} className="mt-3 bg-white text-red-700 rounded-xl px-6 py-3 text-lg font-bold">Intentar de nuevo</button>
        </div>
      )}
    </Pantalla>
  )
}

// Dibujo de la camioneta vista desde arriba, con el lado que toca en amarillo
function DibujoCamioneta({ lado }: { lado: string }) {
  const am = '#facc15', bl = 'rgba(255,255,255,.85)'
  return (
    <svg viewBox="0 0 160 200" className="w-40 h-48 mx-auto my-4" aria-hidden>
      <text x="80" y="12" textAnchor="middle" fill="#bfdbfe" fontSize="11" fontWeight="700">FRENTE</text>
      <rect x="45" y="22" width="70" height="156" rx="16" fill={lado === 'interior' ? am : 'none'} fillOpacity={lado === 'interior' ? .35 : 0} stroke={bl} strokeWidth="4" />
      <rect x="53" y="34" width="54" height="22" rx="5" fill={bl} opacity=".5" />
      {[70, 100, 130].map(y => <rect key={y} x="55" y={y} width="50" height="16" rx="4" fill={bl} opacity=".35" />)}
      {lado === 'frente' && <line x1="50" y1="22" x2="110" y2="22" stroke={am} strokeWidth="9" strokeLinecap="round" />}
      {lado === 'trasera' && <line x1="50" y1="178" x2="110" y2="178" stroke={am} strokeWidth="9" strokeLinecap="round" />}
      {lado === 'chofer' && <line x1="45" y1="34" x2="45" y2="166" stroke={am} strokeWidth="9" strokeLinecap="round" />}
      {lado === 'copiloto' && <line x1="115" y1="34" x2="115" y2="166" stroke={am} strokeWidth="9" strokeLinecap="round" />}
      <text fontSize="24" textAnchor="middle"
        x={lado === 'chofer' ? 18 : lado === 'copiloto' ? 142 : 80}
        y={lado === 'frente' ? 44 : lado === 'trasera' ? 198 : lado === 'interior' ? 110 : 110}>📷</text>
    </svg>
  )
}

// Nota de voz: toca para hablar, toca para terminar
function NotaDeVoz({ onEnviar }: { onEnviar: (audio: Blob | null, nota?: string) => void }) {
  const [grabando, setGrabando] = useState(false)
  const [audio, setAudio] = useState<Blob | null>(null)
  const [segundos, setSegundos] = useState(0)
  const [sinMicro, setSinMicro] = useState(false)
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
        setAudio(new Blob(trozos.current, { type: r.mimeType || 'audio/webm' }))
      }
      r.start(); rec.current = r
      setGrabando(true); setSegundos(0); setAudio(null)
      reloj.current = setInterval(() => setSegundos(s => {
        if (s >= 119) { terminar(); return s }   // máximo 2 minutos
        return s + 1
      }), 1000)
    } catch {
      setSinMicro(true)
    }
  }
  function terminar() {
    clearInterval(reloj.current)
    rec.current?.state === 'recording' && rec.current.stop()
    setGrabando(false)
  }
  useEffect(() => () => clearInterval(reloj.current), [])

  if (sinMicro) return (
    <div className="text-center">
      <p className="text-2xl font-bold mt-4">Escribe qué tiene la camioneta</p>
      <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={4}
        className="w-full mt-4 bg-white text-[#0b1f3a] rounded-2xl p-4 text-xl" placeholder="Ej. golpe en la puerta de atrás" />
      <button disabled={!texto.trim()} onClick={() => onEnviar(null, texto.trim())}
        className="w-full mt-4 bg-green-600 rounded-2xl py-6 text-2xl font-bold disabled:opacity-40">ENVIAR</button>
    </div>
  )

  return (
    <div className="text-center">
      <p className="text-3xl font-bold mt-2">Dinos qué tiene</p>
      <p className="text-lg text-blue-100 mb-6">{grabando ? 'Te estamos escuchando…' : audio ? 'Escúchalo y envíalo' : 'Toca el micrófono y habla'}</p>
      {!audio && (
        <button onClick={grabando ? terminar : empezar}
          className={`w-48 h-48 rounded-full mx-auto flex flex-col items-center justify-center text-white font-bold active:scale-95 transition ${grabando ? 'bg-red-600 animate-pulse' : 'bg-red-500'}`}>
          <span className="text-7xl">{grabando ? '⏹️' : '🎤'}</span>
          <span className="text-xl mt-2">{grabando ? `Terminar · ${segundos}s` : 'Toca para hablar'}</span>
        </button>
      )}
      {audio && (
        <>
          <audio controls src={URL.createObjectURL(audio)} className="w-full mt-2" />
          <button onClick={() => onEnviar(audio)} className="w-full mt-6 bg-green-600 rounded-2xl py-6 text-2xl font-bold active:scale-95 transition">ENVIAR</button>
          <button onClick={() => setAudio(null)} className="w-full mt-3 bg-white/15 rounded-2xl py-4 text-lg">🎤 Grabar otra vez</button>
        </>
      )}
      <button onClick={() => setSinMicro(true)} className="w-full mt-6 py-2 text-blue-200 underline">Prefiero escribirlo</button>
    </div>
  )
}
