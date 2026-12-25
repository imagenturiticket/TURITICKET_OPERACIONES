'use client'
// Botón para activar las notificaciones de Operaciones en este celular o computadora.
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { VAPID_PUBLIC } from '@/lib/avisos'

type Estado = 'cargando' | 'no-soportado' | 'bloqueado' | 'inactivo' | 'activo' | 'trabajando'

function aBytes(b64: string) {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4))
  return Uint8Array.from(s, c => c.charCodeAt(0))
}

export default function BotonAvisos({ usuario, compacto }: { usuario: string | null; compacto?: boolean }) {
  const [supabase] = useState(() => createClient())
  const [estado, setEstado] = useState<Estado>('cargando')
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    (async () => {
      if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) { setEstado('no-soportado'); return }
      const reg = await navigator.serviceWorker.getRegistration('/')
      const sub = await reg?.pushManager.getSubscription()
      setEstado(sub ? 'activo' : Notification.permission === 'denied' ? 'bloqueado' : 'inactivo')
    })().catch(() => setEstado('no-soportado'))
  }, [])

  async function activar() {
    setEstado('trabajando'); setAviso('')
    try {
      const permiso = await Notification.requestPermission()
      if (permiso !== 'granted') { setEstado('bloqueado'); return }
      const reg = await navigator.serviceWorker.register('/sw-operaciones.js', { scope: '/' })
      await navigator.serviceWorker.ready
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(VAPID_PUBLIC) })
      const j: any = sub.toJSON()
      const { error } = await supabase.from('push_suscripciones').upsert({
        endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth,
        usuario, dispositivo: navigator.userAgent.slice(0, 200),
      }, { onConflict: 'endpoint' })
      if (error) throw new Error(error.message.includes('push_suscripciones') ? 'Falta correr el SQL de avisos en Supabase' : error.message)
      setEstado('activo')
      const r = await fetch('/api/avisos/prueba', { method: 'POST', body: JSON.stringify({ endpoint: j.endpoint }) })
      if (!r.ok) setAviso('Activado, pero la notificación de prueba falló: ' + ((await r.json().catch(() => ({}))).error || r.status))
    } catch (e: any) {
      setEstado('inactivo'); setAviso('No se pudo activar: ' + (e?.message || e))
    }
  }

  async function desactivar() {
    setEstado('trabajando')
    const reg = await navigator.serviceWorker.getRegistration('/')
    const sub = await reg?.pushManager.getSubscription()
    if (sub) { await supabase.from('push_suscripciones').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe() }
    setEstado('inactivo')
  }

  if (estado === 'cargando' || estado === 'no-soportado') return null
  const icono = <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z M10 20a2 2 0 0 0 4 0" /></svg>
  return (
    <div>
      {estado === 'activo' ? (
        <button onClick={desactivar} title="Avisos activados en este dispositivo (toca para desactivar)"
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-green-700 hover:bg-green-50">
          {icono}{!compacto && <span>Avisos activados</span>}
        </button>
      ) : estado === 'bloqueado' ? (
        !compacto && <p className="px-3 py-2 text-xs text-amber-800">Avisos bloqueados: actívalos en los permisos del navegador para este sitio.</p>
      ) : (
        <button onClick={activar} disabled={estado === 'trabajando'}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-semibold text-white bg-[#1F3F66] hover:bg-[#183252] disabled:opacity-50">
          {icono}{!compacto && <span>{estado === 'trabajando' ? 'Activando…' : 'Activar avisos'}</span>}
        </button>
      )}
      {aviso && !compacto && <p className="px-3 pt-1 text-[11px] text-red-700">{aviso}</p>}
    </div>
  )
}
