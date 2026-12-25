'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import Icono from '@/components/Icono'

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
    <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl p-8 w-full max-w-sm">
        <div className="text-center mb-8">
          <span className="w-12 h-12 rounded-xl bg-[#1F3F66] text-white inline-flex items-center justify-center"><Icono n="camioneta" className="w-6 h-6" /></span>
          <h1 className="text-2xl font-bold text-[#1F3F66] mt-3 tracking-tight">Turiticket</h1>
          <p className="text-[#6B7A90] text-sm mt-0.5">Operaciones</p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-[#6B7A90] text-sm block mb-1">Usuario o correo</label>
            <input
              type="text"
              value={usuario}
              onChange={e => setUsuario(e.target.value)}
              placeholder="usuario o correo@ejemplo.com"
              className="w-full bg-[#F1F4F8] border border-[#D5DCE6] text-[#14213D] px-4 py-3 rounded-lg focus:outline-none focus:border-[#1F3F66]"
              onKeyDown={e => e.key === 'Enter' && handleLogin()}
            />
          </div>

          <div>
            <label className="text-[#6B7A90] text-sm block mb-1">Contraseña</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-[#F1F4F8] border border-[#D5DCE6] text-[#14213D] px-4 py-3 rounded-lg focus:outline-none focus:border-[#1F3F66]"
              onKeyDown={e => e.key === 'Enter' && handleLogin()}
            />
          </div>

          {error && <p className="text-red-600 text-sm">{error}</p>}

          <button
            onClick={handleLogin}
            disabled={loading}
            className="w-full bg-[#1F3F66] hover:bg-[#183252] disabled:opacity-50 text-white font-medium py-3 rounded-lg transition"
          >
            {loading ? 'Entrando...' : 'Entrar'}
          </button>
        </div>
      </div>
    </div>
  )
}
