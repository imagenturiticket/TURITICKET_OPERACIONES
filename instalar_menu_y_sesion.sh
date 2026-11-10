#!/bin/bash
# ============================================================
# Instalador: Menú por nivel de acceso + Cerrar sesión
# Turiticket Operaciones
# ============================================================
# Reemplaza DOS archivos:
#   - src/components/Sidebar.tsx
#   - src/app/login/page.tsx
#
# Guarda respaldo de ambos con extensión .backup
#
# CÓMO USARLO:
# 1. Mueve este archivo a la carpeta de tu proyecto
#    (la que contiene la carpeta "src").
# 2. En la terminal de VS Code, parado en esa carpeta:
#    bash instalar_menu_y_sesion.sh
# ============================================================

set -e

if [ ! -d "src/components" ] || [ ! -d "src/app/login" ]; then
  echo ""
  echo "ERROR: no encuentro src/components o src/app/login aquí."
  echo "Asegúrate de que la terminal esté parada DENTRO de la"
  echo "carpeta de tu proyecto antes de correr este script."
  echo ""
  exit 1
fi

[ -f "src/components/Sidebar.tsx" ] && cp src/components/Sidebar.tsx src/components/Sidebar.tsx.backup && echo "✔ Respaldo: src/components/Sidebar.tsx.backup"
[ -f "src/app/login/page.tsx" ] && cp src/app/login/page.tsx src/app/login/page.tsx.backup && echo "✔ Respaldo: src/app/login/page.tsx.backup"

# ------------------------------------------------------------
# 1) SIDEBAR
# ------------------------------------------------------------
cat > src/components/Sidebar.tsx << 'EOF'
'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, useEffect, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase'

// Correos con acceso a la sección restringida (Bitácora de Personal y
// Solicitudes de Permiso). Se aceptan tanto las cuentas @turiticket.com
// como los correos personales de Gmail.
const ACCESO_PERSONAL = [
  'zeus@turiticket.com',
  'juan@turiticket.com',
  'ama@turiticket.com',
  'imagen.turiticket@gmail.com',
  'gerencia.turiticket@gmail.com',
  'juan.hughes.mendoza@gmail.com',
]

// Minutos de inactividad antes de cerrar la sesión
const MINUTOS_INACTIVIDAD = 30
// Segundos de aviso previo antes del cierre
const SEGUNDOS_AVISO = 60

const nav = [
  { href: '/',            icon: '📋', label: 'Asignaciones'   },
  { href: '/historial',   icon: '📅', label: 'Historial'      },
  { href: '/graficas',    icon: '📊', label: 'Gráficas'       },
  { href: '/reportes',    icon: '🚨', label: 'Reportes'       },
  { href: '/importar',    icon: '📥', label: 'Importar datos' },
  { href: '/calculadora', icon: '💰', label: 'Calculadora'    },
  { href: '/vacaciones',  icon: '🏖️', label: 'Vacaciones'    },
  { href: '/bitacora',    icon: '🔧', label: 'Bitácora'       },
  { href: '/pendientes',  icon: '📌', label: 'Pendientes'     },
]

const navRestringido = [
  { href: '/personal',    icon: '🗂️', label: 'Bitácora de Personal' },
  { href: '/solicitudes', icon: '📝', label: 'Solicitudes de Permiso' },
]

export default function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [collapsed, setCollapsed] = useState(false)
  const [tieneAcceso, setTieneAcceso] = useState(false)
  const [usuario, setUsuario] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [avisoVisible, setAvisoVisible] = useState(false)
  const [segundosRestantes, setSegundosRestantes] = useState(SEGUNDOS_AVISO)

  // Se crea una sola vez, no en cada render
  const [supabase] = useState(() => createClient())

  // Permite reiniciar el contador desde el botón "Seguir conectado"
  const reiniciarRef = useRef<() => void>(() => {})

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const email = data?.user?.email?.toLowerCase() || ''
      setUsuario(email || null)
      setTieneAcceso(ACCESO_PERSONAL.includes(email))
      setCargando(false)
    })
  }, [supabase])

  const cerrarSesion = useCallback(async () => {
    setAvisoVisible(false)
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }, [supabase, router])

  // --- Cierre automático por inactividad ---
  // Solo corre si hay sesión iniciada. Los operadores que entran sin
  // cuenta (a firmar o a pedir permiso) nunca son afectados.
  useEffect(() => {
    if (!usuario) return

    let idAviso: ReturnType<typeof setTimeout>
    let idCierre: ReturnType<typeof setTimeout>

    const reiniciar = () => {
      clearTimeout(idAviso)
      clearTimeout(idCierre)
      setAvisoVisible(false)
      idAviso = setTimeout(() => {
        setSegundosRestantes(SEGUNDOS_AVISO)
        setAvisoVisible(true)
      }, (MINUTOS_INACTIVIDAD * 60 - SEGUNDOS_AVISO) * 1000)
      idCierre = setTimeout(() => {
        void cerrarSesion()
      }, MINUTOS_INACTIVIDAD * 60 * 1000)
    }

    reiniciarRef.current = reiniciar

    // Se limita a una vez por segundo para no recalcular en cada pixel
    let ultimoMovimiento = 0
    const alHaberActividad = () => {
      const ahora = Date.now()
      if (ahora - ultimoMovimiento < 1000) return
      ultimoMovimiento = ahora
      reiniciar()
    }

    const eventos = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click']
    eventos.forEach((e) =>
      window.addEventListener(e, alHaberActividad, { passive: true })
    )

    reiniciar()

    return () => {
      clearTimeout(idAviso)
      clearTimeout(idCierre)
      eventos.forEach((e) => window.removeEventListener(e, alHaberActividad))
    }
  }, [usuario, cerrarSesion])

  // Cuenta regresiva visible durante el aviso
  useEffect(() => {
    if (!avisoVisible) return
    const id = setInterval(() => {
      setSegundosRestantes((s) => (s > 0 ? s - 1 : 0))
    }, 1000)
    return () => clearInterval(id)
  }, [avisoVisible])

  const seguirConectado = () => {
    setAvisoVisible(false)
    reiniciarRef.current()
  }

  const solicitudActiva = pathname === '/solicitud-permiso'

  return (
    <>
      <aside className={`flex flex-col bg-gray-900 border-r border-gray-800 transition-all duration-300 ${collapsed ? 'w-16' : 'w-52'} min-h-screen sticky top-0`}>
        <div className="flex items-center justify-between px-3 py-4 border-b border-gray-800">
          {!collapsed && (
            <div>
              <p className="text-sm font-bold text-white leading-tight">Turiticket</p>
              <p className="text-xs text-gray-500">Operaciones</p>
            </div>
          )}
          <button onClick={() => setCollapsed(!collapsed)} className="text-gray-400 hover:text-white text-lg p-1 rounded hover:bg-gray-800 ml-auto">
            {collapsed ? '→' : '←'}
          </button>
        </div>

        <nav className="flex flex-col gap-1 p-2 flex-1">
          {/* Menú de Operaciones: solo con sesión iniciada */}
          {!cargando && usuario && nav.map(({ href, icon, label }) => {
            const active = pathname === href
            return (
              <Link key={href} href={href} className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${active ? 'bg-indigo-600 text-white font-medium' : 'text-gray-400 hover:text-white hover:bg-gray-800'}`} title={collapsed ? label : undefined}>
                <span className="text-base shrink-0">{icon}</span>
                {!collapsed && <span>{label}</span>}
              </Link>
            )
          })}

          {/* Solicitud de Permiso: visible para TODOS, con o sin sesión */}
          {!cargando && (
            <>
              {usuario && (
                <div className={`my-1 border-t border-gray-800 ${collapsed ? 'mx-1' : 'mx-2'}`} />
              )}
              <Link
                href="/solicitud-permiso"
                title={collapsed ? 'Solicitud de Permiso' : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors border ${
                  solicitudActiva
                    ? 'bg-emerald-600 text-white font-medium border-emerald-500'
                    : 'bg-emerald-950/30 text-emerald-200 border-emerald-800/50 hover:bg-emerald-900/40 hover:text-emerald-100'
                }`}
              >
                <span className="text-base shrink-0">📝</span>
                {!collapsed && <span>Solicitud de Permiso</span>}
              </Link>
            </>
          )}

          {/* Sección restringida: solo los correos autorizados */}
          {!cargando && tieneAcceso && (
            <>
              <div className={`my-1 border-t border-amber-900/40 ${collapsed ? 'mx-1' : 'mx-2'}`} />
              {navRestringido.map(({ href, icon, label }) => (
                <Link
                  key={href}
                  href={href}
                  title={collapsed ? label : undefined}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors border ${
                    pathname === href
                      ? 'bg-amber-600 text-white font-medium border-amber-500'
                      : 'bg-amber-950/30 text-amber-200 border-amber-800/50 hover:bg-amber-900/40 hover:text-amber-100'
                  }`}
                >
                  <span className="text-base shrink-0">{icon}</span>
                  {!collapsed && (
                    <span className="flex items-center gap-1">
                      {label}
                      <span className="text-[10px]" title="Acceso restringido">🔒</span>
                    </span>
                  )}
                </Link>
              ))}
            </>
          )}
        </nav>

        {/* Cerrar sesión (con sesión) o Iniciar sesión (sin sesión) */}
        {!cargando && (
          <div className="p-2 border-t border-gray-800">
            {usuario ? (
              <>
                <button
                  onClick={() => void cerrarSesion()}
                  title={collapsed ? 'Cerrar sesión' : undefined}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-red-900/40 transition-colors"
                >
                  <span className="text-base shrink-0">🚪</span>
                  {!collapsed && <span>Cerrar sesión</span>}
                </button>
                {!collapsed && (
                  <p className="px-3 pt-1 text-[10px] text-gray-600 truncate" title={usuario}>
                    {usuario}
                  </p>
                )}
              </>
            ) : (
              <Link
                href="/login"
                title={collapsed ? 'Iniciar sesión' : undefined}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-gray-500 hover:text-white hover:bg-gray-800 transition-colors"
              >
                <span className="text-base shrink-0">🔑</span>
                {!collapsed && <span>Iniciar sesión</span>}
              </Link>
            )}
          </div>
        )}

        {!collapsed && <div className="px-4 py-3 border-t border-gray-800"><p className="text-xs text-gray-600">© 2026 Turiticket</p></div>}
      </aside>

      {avisoVisible && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-6 text-center">
            <div className="text-4xl mb-3">⏰</div>
            <h2 className="text-lg font-bold text-gray-800 mb-2">
              Tu sesión está por cerrarse
            </h2>
            <p className="text-sm text-gray-600 mb-5">
              Por seguridad cerraremos tu sesión por inactividad en{' '}
              <span className="font-bold text-[#D9272D]">{segundosRestantes}</span>{' '}
              segundos.
            </p>
            <div className="flex gap-2">
              <button
                onClick={seguirConectado}
                className="flex-1 bg-[#284D71] text-white font-medium py-2 rounded-lg"
              >
                Seguir conectado
              </button>
              <button
                onClick={() => void cerrarSesion()}
                className="flex-1 bg-gray-100 text-gray-600 font-medium py-2 rounded-lg"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
EOF

echo "✔ Reemplazado src/components/Sidebar.tsx"

# ------------------------------------------------------------
# 2) LOGIN
# ------------------------------------------------------------
cat > src/app/login/page.tsx << 'EOF'
'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'

export default function Login() {
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  async function handleLogin() {
    setLoading(true)
    setError('')
    const entrada = usuario.trim().toLowerCase()
    // Si ya escribió un correo completo, se usa tal cual.
    // Si solo escribió el nombre de usuario, se le agrega @turiticket.com
    const email = entrada.includes('@') ? entrada : `${entrada}@turiticket.com`
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setError('Usuario o contraseña incorrectos')
    } else {
      router.push('/')
      router.refresh()
    }
    setLoading(false)
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="bg-gray-900 rounded-2xl p-8 w-full max-w-sm">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-white">Turiticket</h1>
          <p className="text-gray-400 text-sm mt-1">Operaciones</p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-gray-400 text-sm block mb-1">Usuario o correo</label>
            <input
              type="text"
              value={usuario}
              onChange={e => setUsuario(e.target.value)}
              placeholder="usuario o correo@ejemplo.com"
              className="w-full bg-gray-800 border border-gray-700 text-white px-4 py-3 rounded-lg focus:outline-none focus:border-indigo-500"
              onKeyDown={e => e.key === 'Enter' && handleLogin()}
            />
          </div>

          <div>
            <label className="text-gray-400 text-sm block mb-1">Contraseña</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-gray-800 border border-gray-700 text-white px-4 py-3 rounded-lg focus:outline-none focus:border-indigo-500"
              onKeyDown={e => e.key === 'Enter' && handleLogin()}
            />
          </div>

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <button
            onClick={handleLogin}
            disabled={loading}
            className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-medium py-3 rounded-lg transition"
          >
            {loading ? 'Entrando...' : 'Entrar'}
          </button>
        </div>
      </div>
    </div>
  )
}
EOF

echo "✔ Reemplazado src/app/login/page.tsx"

echo ""
echo "=========================================="
echo " Listo. Se actualizaron los 2 archivos."
echo "=========================================="
echo ""
echo "Siguiente paso: corre estos comandos DE UNO EN UNO"
echo ""
echo "  git add src/components/Sidebar.tsx src/app/login/page.tsx"
echo "  git commit -m \"Menu por nivel de acceso, cerrar sesion e inactividad de 30 min\""
echo "  git push"
echo ""
