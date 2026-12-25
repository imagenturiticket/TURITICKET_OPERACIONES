'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, useEffect, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase'
import { esAdmin, esRutaDeTodos } from '@/lib/acceso'
import Icono from '@/components/Icono'

// Minutos de inactividad antes de cerrar la sesión
const MINUTOS_INACTIVIDAD = 30
// Segundos de aviso previo antes del cierre
const SEGUNDOS_AVISO = 60

// Menú de operación. Las marcadas como paraTodos las ve cualquiera
// con sesión; las demás solo administración (Zeus, Ama, Lic. Juan).
const nav = [
  { href: '/',            icon: 'asignaciones', label: 'Asignaciones'   },
  { href: '/historial',   icon: 'historial',    label: 'Historial'      },
  { href: '/graficas',    icon: 'graficas',     label: 'Gráficas'       },
  { href: '/reportes',    icon: 'reportes',     label: 'Reportes'       },
  { href: '/importar',    icon: 'importar',     label: 'Importar datos' },
  { href: '/calculadora', icon: 'calculadora',  label: 'Calculadora'    },
  { href: '/vacaciones',  icon: 'vacaciones',   label: 'Vacaciones'     },
  { href: '/bitacora',    icon: 'bitacora',     label: 'Bitácora'       },
  { href: '/pendientes',  icon: 'pendientes',   label: 'Pendientes'     },
  { href: '/manifiestos', icon: 'manifiestos',  label: 'Manifiestos'    },
  { href: '/revisiones',  icon: 'revisiones',   label: 'Revisiones'     },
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
  // Solo corre si hay sesión iniciada.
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

  // La app de operadores va a pantalla completa, sin menú
  if (pathname?.startsWith('/operador')) return null

  // Solo se muestran los botones que esta persona realmente puede abrir
  const navVisible = admin ? nav : nav.filter((i) => esRutaDeTodos(i.href))

  return (
    <>
      <aside className={`flex flex-col bg-white border-r border-[#E3E8EF] transition-all duration-300 ${collapsed ? 'w-16' : 'w-56'} h-screen sticky top-0 shrink-0`}>
        <div className="flex items-center gap-2.5 px-3 h-16 border-b border-[#E3E8EF]">
          <span className="w-9 h-9 rounded-lg bg-[#1F3F66] text-white flex items-center justify-center shrink-0"><Icono n="camioneta" /></span>
          {!collapsed && (
            <div className="leading-tight min-w-0">
              <p className="font-bold text-[#1F3F66] tracking-tight">Turiticket</p>
              <p className="text-xs text-[#6B7A90]">Operaciones</p>
            </div>
          )}
          <button onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expandir menú' : 'Contraer menú'}
            className="ml-auto text-[#9AA7B8] hover:text-[#1F3F66] p-1 rounded-md hover:bg-[#EEF2F7]">
            <Icono n={collapsed ? 'expandir' : 'colapsar'} className="w-4 h-4" />
          </button>
        </div>
        <div className="h-[3px] bg-[#D9272D]" />

        <nav className="flex flex-col gap-0.5 p-2 flex-1 overflow-y-auto">
          {!collapsed && !cargando && usuario && <p className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[#9AA7B8]">Menú</p>}
          {/* Menú de operación: solo con sesión iniciada */}
          {!cargando && usuario && navVisible.map(({ href, icon, label }) => {
            const active = pathname === href
            return (
              <Link key={href} href={href} title={collapsed ? label : undefined}
                className={`relative flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${active ? 'bg-[#EEF3F9] text-[#1F3F66] font-semibold' : 'text-[#4A5A70] hover:text-[#1F3F66] hover:bg-[#F5F7FA]'}`}>
                {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#1F3F66]" />}
                <Icono n={icon} className="w-[18px] h-[18px] shrink-0" />
                {!collapsed && <span>{label}</span>}
              </Link>
            )
          })}
        </nav>

        {/* Cerrar sesión (con sesión) o Iniciar sesión (sin sesión) */}
        {!cargando && (
          <div className="p-2 border-t border-[#E3E8EF]">
            {usuario ? (
              <>
                {!collapsed && (
                  <div className="flex items-center gap-2 px-3 py-2">
                    <span className="w-8 h-8 rounded-full bg-[#E8EEF6] text-[#1F3F66] text-xs font-bold flex items-center justify-center shrink-0">{usuario.slice(0, 2).toUpperCase()}</span>
                    <p className="text-xs text-[#6B7A90] truncate" title={usuario}>{usuario}</p>
                  </div>
                )}
                <button onClick={() => void cerrarSesion()} title={collapsed ? 'Cerrar sesión' : undefined}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-[#6B7A90] hover:text-[#B3191F] hover:bg-red-50 transition-colors">
                  <Icono n="salir" className="w-[18px] h-[18px] shrink-0" />
                  {!collapsed && <span>Cerrar sesión</span>}
                </button>
              </>
            ) : (
              <Link href="/login" title={collapsed ? 'Iniciar sesión' : undefined}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-[#4A5A70] hover:text-[#1F3F66] hover:bg-[#F5F7FA] transition-colors">
                <Icono n="entrar" className="w-[18px] h-[18px] shrink-0" />
                {!collapsed && <span>Iniciar sesión</span>}
              </Link>
            )}
          </div>
        )}
      </aside>

      {avisoVisible && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-6 text-center">
            <div className="w-12 h-12 rounded-full bg-[#EEF3F9] text-[#1F3F66] flex items-center justify-center mx-auto mb-3"><Icono n="reloj" className="w-6 h-6" /></div>
            <h2 className="text-lg font-bold text-[#14213D] mb-2">
              Tu sesión está por cerrarse
            </h2>
            <p className="text-sm text-[#6B7A90] mb-5">
              Por seguridad cerraremos tu sesión por inactividad en{' '}
              <span className="font-bold text-[#D9272D]">{segundosRestantes}</span>{' '}
              segundos.
            </p>
            <div className="flex gap-2">
              <button
                onClick={seguirConectado}
                className="flex-1 bg-[#1F3F66] text-white font-medium py-2 rounded-lg"
              >
                Seguir conectado
              </button>
              <button
                onClick={() => void cerrarSesion()}
                className="flex-1 bg-[#F1F4F8] text-[#4A5A70] font-medium py-2 rounded-lg"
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
