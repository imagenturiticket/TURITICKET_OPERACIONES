#!/bin/bash
# ============================================================
# Instalador: Pantalla de Contactos (correos del personal)
# Turiticket Operaciones
# ============================================================
# Hace DOS cosas:
#   1. Crea src/app/personal/contactos/page.tsx  (pantalla nueva)
#   2. Agrega el botón "📇 Contactos" dentro de Bitácora de Personal
#
# El paso 2 es defensivo: si no encuentra el lugar exacto donde
# insertar el botón, NO toca el archivo y te avisa. En ese caso
# la pantalla igual funciona entrando a /personal/contactos.
#
# CÓMO USARLO:
# 1. Mueve este archivo a la carpeta de tu proyecto
#    (la que contiene la carpeta "src").
# 2. En la terminal de VS Code, parado en esa carpeta:
#    bash instalar_contactos.sh
# ============================================================

set -e

if [ ! -d "src/app/personal" ]; then
  echo ""
  echo "ERROR: no encuentro src/app/personal aquí."
  echo "Asegúrate de que la terminal esté parada DENTRO de la"
  echo "carpeta de tu proyecto antes de correr este script."
  echo ""
  exit 1
fi

mkdir -p src/app/personal/contactos

# ------------------------------------------------------------
# 1) PANTALLA DE CONTACTOS
# ------------------------------------------------------------
cat > src/app/personal/contactos/page.tsx << 'ARCHIVO_EOF'
'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'
import { OFICINA_PERSONAS } from '@/lib/categoriasPersonal'

const supabase = createClient()

type Operador = { id: string; nombre: string; correo: string | null }

function correoValido(c: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)
}

export default function Contactos() {
  const [operadores, setOperadores] = useState<Operador[]>([])
  const [oficina, setOficina] = useState<Record<string, string>>({})
  const [borradorOp, setBorradorOp] = useState<Record<string, string>>({})
  const [borradorOf, setBorradorOf] = useState<Record<string, string>>({})
  const [guardando, setGuardando] = useState<string>('')
  const [guardado, setGuardado] = useState<string>('')
  const [error, setError] = useState<string>('')
  const [cargando, setCargando] = useState(true)

  useEffect(() => { cargar() }, [])

  async function cargar() {
    setCargando(true)
    const [{ data: ops }, { data: correos }] = await Promise.all([
      supabase.from('operadores').select('id, nombre, correo').eq('activo', true).order('nombre'),
      supabase.from('personal_oficina_correos').select('persona, correo'),
    ])

    const listaOps = (ops || []) as Operador[]
    setOperadores(listaOps)
    setBorradorOp(Object.fromEntries(listaOps.map((o) => [o.id, o.correo || ''])))

    const mapa: Record<string, string> = {}
    ;(correos || []).forEach((c: { persona: string; correo: string | null }) => {
      mapa[c.persona] = c.correo || ''
    })
    setOficina(mapa)

    // Se juntan las personas de la lista fija con cualquier otra
    // que ya exista guardada en la tabla, para no perder ninguna.
    const todas = Array.from(new Set([...OFICINA_PERSONAS, ...Object.keys(mapa)]))
    setBorradorOf(Object.fromEntries(todas.map((p) => [p, mapa[p] || ''])))

    setCargando(false)
  }

  function avisoGuardado(clave: string) {
    setGuardado(clave)
    setTimeout(() => setGuardado(''), 2500)
  }

  async function guardarOperador(op: Operador) {
    const correo = (borradorOp[op.id] || '').trim()
    if (correo && !correoValido(correo)) {
      setError(`El correo de ${op.nombre} no parece válido.`)
      setTimeout(() => setError(''), 4000)
      return
    }
    setError('')
    setGuardando(op.id)
    const { error: err } = await supabase
      .from('operadores')
      .update({ correo: correo || null })
      .eq('id', op.id)
    setGuardando('')
    if (err) {
      setError(`No se pudo guardar el correo de ${op.nombre}.`)
      setTimeout(() => setError(''), 4000)
      return
    }
    setOperadores((prev) =>
      prev.map((o) => (o.id === op.id ? { ...o, correo: correo || null } : o))
    )
    avisoGuardado(op.id)
  }

  async function guardarOficina(persona: string) {
    const correo = (borradorOf[persona] || '').trim()
    if (correo && !correoValido(correo)) {
      setError(`El correo de ${persona} no parece válido.`)
      setTimeout(() => setError(''), 4000)
      return
    }
    setError('')
    setGuardando(persona)
    const { error: err } = await supabase
      .from('personal_oficina_correos')
      .upsert({ persona, correo: correo || null })
    setGuardando('')
    if (err) {
      setError(`No se pudo guardar el correo de ${persona}.`)
      setTimeout(() => setError(''), 4000)
      return
    }
    setOficina((prev) => ({ ...prev, [persona]: correo }))
    avisoGuardado(persona)
  }

  const personasOficina = Object.keys(borradorOf).sort()

  const totalPersonas = operadores.length + personasOficina.length
  const conCorreo =
    operadores.filter((o) => o.correo).length +
    personasOficina.filter((p) => oficina[p]).length
  const sinCorreo = totalPersonas - conCorreo

  return (
    <div className="min-h-screen bg-gray-950 text-white p-4">
      <div className="max-w-3xl mx-auto">

        <div className="mb-6">
          <a href="/personal" className="text-xs text-gray-500 hover:text-indigo-400">
            ← Volver a Bitácora de Personal
          </a>
          <h1 className="text-2xl font-semibold mt-2">📇 Contactos</h1>
          <p className="text-gray-400 text-sm">
            Correos para las notificaciones de firmas y permisos
          </p>
        </div>

        {!cargando && (
          <div className="grid grid-cols-3 gap-3 mb-6">
            <div className="bg-gray-900 rounded-lg p-3 text-center">
              <p className="text-2xl font-bold text-white">{totalPersonas}</p>
              <p className="text-[11px] text-gray-400">Personas</p>
            </div>
            <div className="bg-gray-900 rounded-lg p-3 text-center">
              <p className="text-2xl font-bold text-green-400">{conCorreo}</p>
              <p className="text-[11px] text-gray-400">Con correo</p>
            </div>
            <div className="bg-gray-900 rounded-lg p-3 text-center">
              <p className="text-2xl font-bold text-yellow-500">{sinCorreo}</p>
              <p className="text-[11px] text-gray-400">Sin correo</p>
            </div>
          </div>
        )}

        {error && (
          <p className="text-sm text-red-400 bg-red-950/40 border border-red-900 rounded-lg px-3 py-2 mb-4">
            {error}
          </p>
        )}

        {cargando ? (
          <p className="text-gray-400">Cargando...</p>
        ) : (
          <>
            {/* ---------- OFICINA ---------- */}
            <div className="bg-gray-900 rounded-xl p-4 mb-5">
              <h2 className="text-sm font-semibold text-gray-300 mb-3">
                Oficina <span className="text-gray-600 font-normal">({personasOficina.length})</span>
              </h2>
              <div className="space-y-2">
                {personasOficina.map((persona) => (
                  <div key={persona} className="flex flex-wrap gap-2 items-center">
                    <span className="w-28 shrink-0 text-sm text-gray-200">{persona}</span>
                    <input
                      type="email"
                      placeholder="correo@ejemplo.com"
                      value={borradorOf[persona] || ''}
                      onChange={(e) =>
                        setBorradorOf({ ...borradorOf, [persona]: e.target.value })
                      }
                      onKeyDown={(e) => { if (e.key === 'Enter') guardarOficina(persona) }}
                      className="flex-1 min-w-[180px] bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-white"
                    />
                    <button
                      onClick={() => guardarOficina(persona)}
                      disabled={guardando === persona}
                      className="bg-gray-700 hover:bg-gray-600 disabled:opacity-50 px-3 py-1.5 rounded-lg text-xs shrink-0 w-20"
                    >
                      {guardando === persona
                        ? '...'
                        : guardado === persona
                        ? '✓ Listo'
                        : 'Guardar'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* ---------- OPERADORES ---------- */}
            <div className="bg-gray-900 rounded-xl p-4">
              <h2 className="text-sm font-semibold text-gray-300 mb-3">
                Operadores <span className="text-gray-600 font-normal">({operadores.length})</span>
              </h2>
              {operadores.length === 0 ? (
                <p className="text-gray-500 text-sm py-4">No hay operadores activos</p>
              ) : (
                <div className="space-y-2">
                  {operadores.map((op) => (
                    <div key={op.id} className="flex flex-wrap gap-2 items-center">
                      <span className="w-28 shrink-0 text-sm text-gray-200">{op.nombre}</span>
                      <input
                        type="email"
                        placeholder="correo@ejemplo.com"
                        value={borradorOp[op.id] || ''}
                        onChange={(e) =>
                          setBorradorOp({ ...borradorOp, [op.id]: e.target.value })
                        }
                        onKeyDown={(e) => { if (e.key === 'Enter') guardarOperador(op) }}
                        className="flex-1 min-w-[180px] bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-white"
                      />
                      <button
                        onClick={() => guardarOperador(op)}
                        disabled={guardando === op.id}
                        className="bg-gray-700 hover:bg-gray-600 disabled:opacity-50 px-3 py-1.5 rounded-lg text-xs shrink-0 w-20"
                      >
                        {guardando === op.id
                          ? '...'
                          : guardado === op.id
                          ? '✓ Listo'
                          : 'Guardar'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <p className="text-[11px] text-gray-600 mt-4">
              Quien no tenga correo guardado no recibirá avisos de firma ni de permisos.
              Puedes dejar un campo vacío para borrar un correo.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
ARCHIVO_EOF

echo "✔ Creado src/app/personal/contactos/page.tsx"

# ------------------------------------------------------------
# 2) BOTÓN EN BITÁCORA DE PERSONAL (parche defensivo)
# ------------------------------------------------------------
cat > .patch_contactos.cjs << 'PATCH_EOF'
const fs = require('fs')
const ruta = 'src/app/personal/page.tsx'

if (!fs.existsSync(ruta)) {
  console.log('   AVISO: no encontre ' + ruta + ' — el boton no se agrego.')
  process.exit(0)
}

let s = fs.readFileSync(ruta, 'utf8')

if (s.indexOf('personal/contactos') !== -1) {
  console.log('   (el boton ya estaba, no se toco nada)')
  process.exit(0)
}

const ancla = '          <button onClick={() => setModal(true)}\n' +
  '            className="bg-indigo-600 hover:bg-indigo-700 px-4 py-2 rounded-lg text-sm font-medium">\n' +
  '            + Nuevo registro\n' +
  '          </button>'

const partes = s.split(ancla)
if (partes.length !== 2) {
  console.log('   AVISO: no pude ubicar el lugar exacto del boton.')
  console.log('   El archivo NO se modifico (esta intacto).')
  console.log('   La pantalla igual funciona entrando a /personal/contactos')
  process.exit(0)
}

const nuevo = '          <div className="flex gap-2">\n' +
  '            <a href="/personal/contactos"\n' +
  '              className="bg-gray-800 hover:bg-gray-700 border border-gray-700 px-4 py-2 rounded-lg text-sm font-medium">\n' +
  '              📇 Contactos\n' +
  '            </a>\n' +
  '            <button onClick={() => setModal(true)}\n' +
  '              className="bg-indigo-600 hover:bg-indigo-700 px-4 py-2 rounded-lg text-sm font-medium">\n' +
  '              + Nuevo registro\n' +
  '            </button>\n' +
  '          </div>'

fs.copyFileSync(ruta, ruta + '.bak')
fs.writeFileSync(ruta, partes[0] + nuevo + partes[1], 'utf8')
console.log('   Respaldo: ' + ruta + '.bak')
console.log('   Boton "Contactos" agregado')
PATCH_EOF

echo "→ Agregando el botón en Bitácora de Personal..."
node .patch_contactos.cjs || true
rm -f .patch_contactos.cjs

echo ""
echo "=========================================="
echo " Listo."
echo "=========================================="
echo ""
echo "Siguiente paso: corre estos comandos DE UNO EN UNO"
echo ""
echo "  git add src/app/personal/contactos/page.tsx src/app/personal/page.tsx"
echo "  git commit -m \"Agregar pantalla de Contactos para capturar correos\""
echo "  git push"
echo ""
