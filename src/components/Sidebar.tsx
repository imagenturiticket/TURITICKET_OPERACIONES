'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, useEffect, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase'
import { esAdmin, esRutaDeTodos } from '@/lib/acceso'
import Icono from '@/components/Icono'
import LogoPin from '@/components/LogoPin'
import BotonAvisos from '@/components/BotonAvisos'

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
  { href: '/bitacora',    icon: 'bitacora',     label: 'Bitácora / Kilómetros' },
  { href: '/pendientes',  icon: 'pendientes',   label: 'Pendientes'     },
  { href: '/manifiestos', icon: 'manifiestos',  label: 'Manifiestos'    },
  { href: '/revisiones',  icon: 'revisiones',   label: 'Revisiones'     },
]

export default function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [collapsed, setCollapsed] = useState(false)
  const [cajon, setCajon] = useState(false)
  // Al cambiar de pantalla se cierra el menú del celular
  useEffect(() => { setCajon(false) }, [pathname])
  const [admin, setAdmin] = useState(false)
  const [usuario, setUsuario] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [avisoVisible, setAvisoVisible] = useState(false)
  const [segundosRestantes, setSegundosRestantes] = useState(SEGUNDOS_AVISO)

  // Se crea una sola vez, no en cada render
  const [supabase] = useState(() => createClient())

  // Permite reiniciar el contador desde el botón "Seguir conectado"
  const reiniciarRef = useRef<() => void>(() => {})

  // El menú vive en toda la app (también en /login), así que no basta con revisar
  // una vez al abrir: se actualiza solo cada que alguien entra o sale.
  useEffect(() => {
    let vigente = true
    const poner = (correo?: string | null) => {
      if (!vigente) return
      const email = correo?.toLowerCase() || ''
      setUsuario(email || null)
      setAdmin(esAdmin(email))
      setCargando(false)
    }
    let cambio = false
    const { data: { subscription } } = supabase.auth.onAuthStateChange((evento, sesion) => {
      if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT') {
        cambio = true
        poner(sesion?.user?.email)
      }
    })
    supabase.auth.getUser().then(({ data }) => { if (!cambio) poner(data?.user?.email) })
    return () => { vigente = false; subscription.unsubscribe() }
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

  // En el celular: barra arriba, botones principales abajo y el resto en "Más"
  const PRINCIPALES = ['/', '/historial', '/revisiones', '/manifiestos']
  const abajo = navVisible.filter(i => PRINCIPALES.includes(i.href)).slice(0, 4)
  const actual = nav.find(i => i.href === pathname)
  return (
    <>
      {/* ---------- Celular: barra de arriba ---------- */}
      <header className="md:hidden sticky top-0 z-40 bg-white border-b border-[#E3E8EF]">
        <div className="h-14 px-4 flex items-center gap-3">
          <LogoPin className="w-7 h-8 shrink-0" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="font-bold text-[#1F3F66] truncate">{actual?.label || 'Turiticket'}</p>
            <p className="text-[11px] text-[#6B7A90]">Turiticket Operaciones</p>
          </div>
          {!cargando && !usuario && (
            <Link href="/login" className="text-sm font-semibold text-[#1F3F66]">Iniciar sesión</Link>
          )}
        </div>
        <div className="h-[3px] bg-[#D9272D]" />
      </header>

      {/* ---------- Celular: botones de abajo ---------- */}
      {!cargando && usuario && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E3E8EF] pb-[env(safe-area-inset-bottom)]">
          <div className="grid grid-cols-5">
            {abajo.map(({ href, icon, label }) => {
              const activo = pathname === href
              return (
                <Link key={href} href={href} className={`flex flex-col items-center justify-center gap-0.5 h-16 text-[11px] ${activo ? 'text-[#1F3F66] font-semibold' : 'text-[#6B7A90]'}`}>
                  <span className={`px-3 py-1 rounded-full ${activo ? 'bg-[#E8EEF6]' : ''}`}><Icono n={icon} className="w-5 h-5" /></span>
                  {label}
                </Link>
              )
            })}
            <button onClick={() => setCajon(true)} className={`flex flex-col items-center justify-center gap-0.5 h-16 text-[11px] ${cajon ? 'text-[#1F3F66] font-semibold' : 'text-[#6B7A90]'}`}>
              <span className="px-3 py-1 rounded-full"><svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg></span>
              Más
            </button>
          </div>
        </nav>
      )}

      {/* ---------- Celular: cajón con todo el menú ---------- */}
      {cajon && (
        <div className="md:hidden fixed inset-0 z-50 bg-[#14213D]/40" onClick={() => setCajon(false)}>
          <div className="absolute bottom-0 inset-x-0 bg-white rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 rounded-full bg-[#D5DCE6] mx-auto mb-4" />
            <div className="grid grid-cols-3 gap-2">
              {navVisible.map(({ href, icon, label }) => {
                const activo = pathname === href
                return (
                  <Link key={href} href={href} className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs text-center ${activo ? 'border-[#1F3F66] bg-[#EEF3F9] text-[#1F3F66] font-semibold' : 'border-[#E3E8EF] text-[#4A5A70]'}`}>
                    <Icono n={icon} className="w-6 h-6" />{label}
                  </Link>
                )
              })}
            </div>
            {usuario && <div className="mt-4"><BotonAvisos usuario={usuario} /></div>}
            {usuario && (
              <div className="mt-4 pt-3 border-t border-[#E3E8EF] flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#E8EEF6] text-[#1F3F66] text-xs font-bold flex items-center justify-center shrink-0">{usuario.slice(0, 2).toUpperCase()}</span>
                <p className="text-xs text-[#6B7A90] truncate flex-1">{usuario}</p>
                <button onClick={() => void cerrarSesion()} className="text-sm font-medium text-[#B3191F] flex items-center gap-1.5">
                  <Icono n="salir" className="w-4 h-4" /> Cerrar sesión
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------- Computadora: menú lateral ---------- */}
      <aside className={`hidden md:flex flex-col bg-white border-r border-[#E3E8EF] transition-all duration-300 ${collapsed ? 'w-16' : 'w-56'} h-screen sticky top-0 shrink-0`}>
        <div className="flex items-center gap-2.5 px-3 h-16 border-b border-[#E3E8EF]">
          <LogoPin className="w-8 h-9 shrink-0" />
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
                <BotonAvisos usuario={usuario} compacto={collapsed} />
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
