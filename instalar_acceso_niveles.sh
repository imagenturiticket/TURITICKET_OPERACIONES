#!/bin/bash
# ============================================================
# Instalador: Acceso por niveles (oficina vs administración)
# Turiticket Operaciones
# ============================================================
# Reemplaza TRES archivos:
#   - src/lib/acceso.ts
#   - src/middleware.ts
#   - src/components/Sidebar.tsx
#
# QUÉ HACE:
#   Michell, Mari, Gaby, Osmar (y cualquier cuenta nueva) ven:
#     Asignaciones, Historial, Bitácora, Pendientes
#     y el botón verde de Solicitud de Permiso
#
#   Zeus, Ama y Lic. Juan ven TODO, incluida la sección 🔒
#
#   Lo que NO esté en la lista de "todos" nace protegido.
#
# CÓMO USARLO:
# 1. Mueve este archivo a la carpeta de tu proyecto
#    (la que contiene la carpeta "src").
# 2. En la terminal de VS Code, parado en esa carpeta:
#    bash instalar_acceso_niveles.sh
# ============================================================

set -e

if [ ! -d "src/lib" ] || [ ! -d "src/components" ]; then
  echo ""
  echo "ERROR: no encuentro src/lib o src/components aquí."
  echo "Asegúrate de que la terminal esté parada DENTRO de la"
  echo "carpeta de tu proyecto antes de correr este script."
  echo ""
  exit 1
fi

[ -f "src/lib/acceso.ts" ] && cp src/lib/acceso.ts src/lib/acceso.ts.bak && echo "✔ Respaldo: src/lib/acceso.ts.bak"
[ -f "src/middleware.ts" ] && cp src/middleware.ts src/middleware.ts.bak && echo "✔ Respaldo: src/middleware.ts.bak"
[ -f "src/components/Sidebar.tsx" ] && cp src/components/Sidebar.tsx src/components/Sidebar.tsx.bak && echo "✔ Respaldo: src/components/Sidebar.tsx.bak"

# ------------------------------------------------------------
# 1) LISTA COMPARTIDA DE ACCESO
# ------------------------------------------------------------
cat > src/lib/acceso.ts << 'EOF'
// ============================================================
// CONTROL DE ACCESO — ÚNICO LUGAR DONDE SE EDITA
// ============================================================
// Lo usan DOS cosas al mismo tiempo:
//   1. El menú lateral (Sidebar) — muestra u oculta botones
//   2. El middleware — bloquea el acceso por URL escrita a mano
//
// CÓMO FUNCIONA (importante):
//   La lógica está INVERTIDA a propósito. En vez de listar lo
//   prohibido, se lista lo que puede ver CUALQUIERA con sesión.
//   Todo lo que NO esté en RUTAS_TODOS queda automáticamente
//   restringido a los correos de ACCESO_ADMIN.
//   Así, si algún día se agrega una pantalla nueva, nace
//   protegida por default en vez de quedar abierta por olvido.
// ============================================================

// ------------------------------------------------------------
// CORREOS CON ACCESO TOTAL (administración)
// Para dar de alta a alguien: agrega su correo en minúsculas,
// entre comillas y con una coma al final.
// OJO: si una persona entra con dos correos distintos, hay que
// poner LOS DOS aquí.
// ------------------------------------------------------------
export const ACCESO_ADMIN = [
  // Zeus
  'zeus@turiticket.com',
  'imagen.turiticket@gmail.com',
  // Ama
  'ama@turiticket.com',
  'gerencia.turiticket@gmail.com',
  // Lic. Juan
  'juan@turiticket.com',
  'juan.hughes.mendoza@gmail.com',
]

// ------------------------------------------------------------
// RUTAS QUE VE CUALQUIERA CON SESIÓN INICIADA
// (Michell, Mari, Gaby, Osmar y cualquier cuenta nueva)
// ------------------------------------------------------------
export const RUTAS_TODOS = [
  '/',            // Asignaciones
  '/historial',   // Historial
  '/bitacora',    // Bitácora de unidades
  '/pendientes',  // Pendientes
]

// ------------------------------------------------------------
// RUTAS PÚBLICAS (sin necesidad de cuenta)
// Aquí entran los operadores desde su celular.
// ------------------------------------------------------------
export const RUTAS_PUBLICAS = [
  '/login',
  '/firmar',
  '/solicitud-permiso',
]

/** true si el correo tiene acceso total (administración). */
export function esAdmin(email?: string | null): boolean {
  if (!email) return false
  return ACCESO_ADMIN.includes(email.trim().toLowerCase())
}

/** true si la ruta no necesita cuenta para abrirse. */
export function esRutaPublica(pathname: string): boolean {
  return RUTAS_PUBLICAS.some(
    (r) => pathname === r || pathname.startsWith(r + '/')
  )
}

/** true si la ruta la puede ver cualquiera con sesión iniciada. */
export function esRutaDeTodos(pathname: string): boolean {
  return RUTAS_TODOS.some(
    (r) => pathname === r || (r !== '/' && pathname.startsWith(r + '/'))
  )
}

/**
 * true si esta persona puede abrir esta ruta.
 * Los admin pueden todo. Los demás, solo las rutas públicas
 * y las de RUTAS_TODOS.
 */
export function puedeVerRuta(pathname: string, email?: string | null): boolean {
  if (esRutaPublica(pathname)) return true
  if (esAdmin(email)) return true
  return esRutaDeTodos(pathname)
}
EOF

echo "✔ Reemplazado src/lib/acceso.ts"

# ------------------------------------------------------------
# 2) MIDDLEWARE
# ------------------------------------------------------------
cat > src/middleware.ts << 'EOF'
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { esRutaPublica, puedeVerRuta } from '@/lib/acceso'

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options)
          })
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  const pathname = request.nextUrl.pathname
  const isLoginPage = pathname === '/login'

  // Sin sesión: solo puede ver las rutas públicas
  if (!user && !esRutaPublica(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  // Ya con sesión: no tiene caso quedarse en el login
  if (user && isLoginPage) {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    return NextResponse.redirect(url)
  }

  // Con sesión pero sin permiso para esta pantalla:
  // se le regresa a Asignaciones, aunque haya escrito la
  // dirección a mano en el navegador.
  if (user && !puedeVerRuta(pathname, user.email)) {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    url.search = ''
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api).*)'],
}
EOF

echo "✔ Reemplazado src/middleware.ts"

# ------------------------------------------------------------
# 3) SIDEBAR
# ------------------------------------------------------------
cat > src/components/Sidebar.tsx << 'EOF'
'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, useEffect, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase'
import { esAdmin, esRutaDeTodos } from '@/lib/acceso'

// Minutos de inactividad antes de cerrar la sesión
const MINUTOS_INACTIVIDAD = 30
// Segundos de aviso previo antes del cierre
const SEGUNDOS_AVISO = 60

// Menú de operación. Las marcadas como paraTodos las ve cualquiera
// con sesión; las demás solo administración (Zeus, Ama, Lic. Juan).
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
  const [admin, setAdmin] = useState(false)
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
      setAdmin(esAdmin(email))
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

  // Solo se muestran los botones que esta persona realmente puede abrir
  const navVisible = admin ? nav : nav.filter((i) => esRutaDeTodos(i.href))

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
          {/* Menú de operación: solo con sesión iniciada */}
          {!cargando && usuario && navVisible.map(({ href, icon, label }) => {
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

          {/* Sección restringida: solo administración */}
          {!cargando && admin && (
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

echo ""
echo "=========================================="
echo " Listo. Se actualizaron los 3 archivos."
echo "=========================================="
echo ""
echo "Siguiente paso: corre estos comandos DE UNO EN UNO"
echo ""
echo "  git add src/lib/acceso.ts src/middleware.ts src/components/Sidebar.tsx"
echo "  git commit -m \"Acceso por niveles: oficina ve Asignaciones, Historial, Bitacora y Pendientes\""
echo "  git push"
echo ""
