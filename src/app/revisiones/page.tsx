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
import { FOTOS, textoNivel, alertaNivel, hoyLocal, huellaPin, urlArchivo } from '@/lib/revision'

const colorAlerta = { ok: 'bg-green-900/60 text-green-300', amarillo: 'bg-yellow-900/60 text-yellow-300', rojo: 'bg-red-900/60 text-red-300' }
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

  async function cargar() {
    setCargando(true); setError('')
    const [r, a, o] = await Promise.all([
      supabase.from('revisiones_unidad').select('*, operadores(nombre), unidades(nombre)').eq('fecha', fecha).order('created_at'),
      supabase.from('asignaciones').select('id, tipo, destino, operador_id, unidad_id, operadores(nombre), unidades(nombre)').eq('fecha', fecha),
      supabase.from('operadores').select('id, nombre, activo, pin_hash').eq('activo', true),
    ])
    if (r.error) setError(r.error.message.includes('revisiones_unidad')
      ? 'Falta correr el SQL de revisiones en Supabase (sql/2026-12-21_revisiones_operadores.sql).'
      : 'No se pudieron cargar las revisiones: ' + r.error.message)
    setRevs(r.data || []); setAsigs(a.data || []); setOps(ordenarOperadores(o.data || []))
    setAnteriores({})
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
  const estiloAlerta: Record<string, string> = { rojo: 'border-red-700 bg-red-950/50', amarillo: 'border-yellow-700 bg-yellow-950/40', gris: 'border-gray-700 bg-gray-900' }

  // Revisiones agrupadas por unidad
  const porUnidad: Record<string, any[]> = {}
  for (const r of revs) (porUnidad[r.unidades?.nombre || 'Sin unidad'] ||= []).push(r)

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="text-2xl font-semibold">Revisiones de unidades</h1>
            <p className="text-gray-400 text-sm">Fotos, niveles y kilometraje que mandan los operadores desde su app</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setFecha(sumarDias(fecha, -1))} className="bg-gray-800 hover:bg-gray-700 px-3 py-2 rounded-lg">‹</button>
            <input type="date" value={fecha} onChange={e => e.target.value && setFecha(e.target.value)}
              className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm" />
            <button onClick={() => setFecha(sumarDias(fecha, 1))} className="bg-gray-800 hover:bg-gray-700 px-3 py-2 rounded-lg">›</button>
            <button onClick={() => setFecha(hoyLocal())} className="bg-gray-800 hover:bg-gray-700 px-3 py-2 rounded-lg text-sm">Hoy</button>
          </div>
        </div>

        {error && <div className="bg-red-950 border border-red-800 text-red-200 rounded-xl p-4 mb-6">{error}</div>}
        {cargando && <p className="text-gray-400">Cargando…</p>}

        {!cargando && (
          <div className="mb-8">
            <h2 className="text-lg font-semibold mb-3">🚨 Alertas del día {alertas.length ? `(${alertas.length})` : ''}</h2>
            {!alertas.length && <p className="text-gray-500 text-sm">Sin alertas.</p>}
            <div className="space-y-2">
              {alertas.map((a, i) => <div key={i} className={`border rounded-lg px-4 py-2 text-sm ${estiloAlerta[a.tipo]}`}>{a.texto}</div>)}
            </div>
          </div>
        )}

        {!cargando && !revs.length && !error && <p className="text-gray-500 mb-8">Todavía no hay revisiones este día.</p>}

        {Object.entries(porUnidad).map(([unidad, lista]) => (
          <div key={unidad} className="mb-8">
            <h2 className="text-xl font-semibold mb-3">🚐 {unidad}</h2>
            <div className="space-y-4">
              {lista.map(r => {
                const ant = anteriores[r.id]
                return (
                  <div key={r.id} className="bg-gray-900 border border-gray-800 rounded-xl p-4">
                    <div className="flex flex-wrap items-center gap-2 text-sm mb-3">
                      <span className={`px-2 py-0.5 rounded-full font-semibold ${r.momento === 'salida' ? 'bg-green-900/60 text-green-300' : 'bg-blue-900/60 text-blue-300'}`}>
                        {r.momento === 'salida' ? 'Salida' : 'Regreso'}
                      </span>
                      <span className="font-semibold">{r.operadores?.nombre}</span>
                      <span className="text-gray-400">{hora(r.created_at)}</span>
                      {r.omitida && <span className="px-2 py-0.5 rounded-full bg-gray-700">Sin revisión · {r.motivo_omision}</span>}
                      {r.kilometraje && <span className="text-gray-300">🔢 {Number(r.kilometraje).toLocaleString('es-MX')} km</span>}
                      {r.aceite && <span className={`px-2 py-0.5 rounded-full ${colorNivel(r.aceite)}`}>🛢️ Aceite: {textoNivel(r.aceite)}</span>}
                      {r.anticongelante && <span className={`px-2 py-0.5 rounded-full ${colorNivel(r.anticongelante)}`}>💧 Anticongelante: {textoNivel(r.anticongelante)}</span>}
                      {r.gasolina && <span className={`px-2 py-0.5 rounded-full ${colorNivel(r.gasolina)}`}>⛽ Gasolina: {textoNivel(r.gasolina)}</span>}
                      {r.todo_bien === true && <span className="px-2 py-0.5 rounded-full bg-green-900/60 text-green-300">✅ Todo bien</span>}
                      {r.todo_bien === false && <span className="px-2 py-0.5 rounded-full bg-red-900/60 text-red-300">⚠️ Reportó algo</span>}
                    </div>

                    {(r.audio || r.nota) && (
                      <div className="mb-3 bg-gray-950 rounded-lg p-3">
                        {r.audio && <audio controls src={urlArchivo(supabase, r.audio)} className="w-full max-w-md" />}
                        {r.nota && <p className="text-sm mt-1">📝 {r.nota}</p>}
                      </div>
                    )}

                    {!r.omitida && <FilaFotos supabase={supabase} fotos={r.fotos} onAbrir={setFoto} />}

                    {!r.omitida && (
                      <button onClick={() => verAnterior(r)} className="mt-3 text-sm text-indigo-300 hover:text-indigo-200">
                        {ant ? 'Ocultar revisión anterior' : '↔ Comparar con la revisión anterior de esta unidad'}
                      </button>
                    )}
                    {ant === 'ninguna' && <p className="text-gray-500 text-sm mt-2">No hay revisión anterior de esta unidad.</p>}
                    {ant && ant !== 'ninguna' && (
                      <div className="mt-3 border-t border-gray-800 pt-3">
                        <p className="text-sm text-gray-400 mb-2">
                          Anterior: {ant.momento === 'salida' ? 'salida' : 'regreso'} de {ant.operadores?.nombre} · {new Date(ant.created_at).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          {ant.kilometraje ? ` · ${Number(ant.kilometraje).toLocaleString('es-MX')} km` : ''}
                        </p>
                        <FilaFotos supabase={supabase} fotos={ant.fotos} onAbrir={setFoto} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        ))}

        <Accesos supabase={supabase} ops={ops} onCambio={cargar} />
      </div>

      {foto && (
        <div className="fixed inset-0 bg-black/90 z-50 flex flex-col items-center justify-center p-4" onClick={() => setFoto(null)}>
          <p className="text-white mb-3">{foto.titulo}</p>
          <img src={foto.url} alt={foto.titulo} className="max-h-[85vh] max-w-full rounded-lg" />
          <p className="text-gray-400 text-sm mt-3">Toca para cerrar</p>
        </div>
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
                  className="w-full aspect-[4/3] object-cover rounded-lg cursor-zoom-in bg-gray-800" />
              : <div className="w-full aspect-[4/3] rounded-lg bg-gray-800 flex items-center justify-center text-gray-600 text-xs">Sin foto</div>}
            <p className="text-[11px] text-gray-400 mt-1 text-center">{f.titulo.charAt(0) + f.titulo.slice(1).toLowerCase()}</p>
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
    <div className="mt-12 bg-gray-900 border border-gray-800 rounded-xl p-5">
      <h2 className="text-lg font-semibold">🔑 Accesos de operadores</h2>
      <p className="text-gray-400 text-sm mb-3">
        Los operadores entran en <span className="text-white font-mono">{link}</span> tocando su nombre y poniendo su PIN.
        En Chrome de su celular: menú ⋮ → <b>Agregar a pantalla principal</b>.
      </p>
      <button onClick={async () => { try { await navigator.clipboard.writeText(link); setCopiado(true); setTimeout(() => setCopiado(false), 2000) } catch {} }}
        className="bg-gray-800 hover:bg-gray-700 px-3 py-1.5 rounded-lg text-sm mb-4">{copiado ? '✅ Copiado' : '📋 Copiar link'}</button>
      {aviso && <p className="text-sm bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 mb-3">{aviso}</p>}
      <div className="divide-y divide-gray-800">
        {ops.map(o => (
          <div key={o.id} className="flex flex-wrap items-center gap-3 py-2">
            <span className="w-28 font-medium">{o.nombre}</span>
            <span className={`text-xs px-2 py-0.5 rounded-full ${o.pin_hash ? 'bg-green-900/60 text-green-300' : 'bg-gray-800 text-gray-400'}`}>
              {o.pin_hash ? 'Con acceso' : 'Sin acceso'}
            </span>
            {editando === o.id ? (
              <>
                <input value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" placeholder="4 números"
                  className="w-28 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm font-mono" />
                <button onClick={pinAlAzar} className="text-sm text-gray-300 hover:text-white">🎲 Al azar</button>
                <button onClick={() => guardarPin(o)} className="bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 rounded-lg text-sm">Guardar</button>
                <button onClick={() => { setEditando(null); setPin('') }} className="text-sm text-gray-400">Cancelar</button>
              </>
            ) : (
              <>
                <button onClick={() => { setEditando(o.id); setPin(''); setAviso('') }} className="text-sm text-indigo-300 hover:text-indigo-200">
                  {o.pin_hash ? 'Cambiar PIN' : 'Dar acceso'}
                </button>
                {o.pin_hash && <button onClick={() => quitar(o)} className="text-sm text-gray-500 hover:text-red-300">Quitar acceso</button>}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
