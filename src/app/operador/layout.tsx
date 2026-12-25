import type { Metadata, Viewport } from 'next'

export const metadata: Metadata = {
  title: 'Turiticket Operadores',
  description: 'Tu sobre del día y la revisión de tu unidad',
  manifest: '/operador.webmanifest',
  icons: { icon: '/iconos/icono-192.png', apple: '/iconos/apple-icon.png' },
  appleWebApp: { capable: true, title: 'Turiticket', statusBarStyle: 'default' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#ffffff',
}

export default function OperadorLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full min-h-screen bg-[#F5F7FA]">
      <style>{`@keyframes entra{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}`}</style>
      {children}
    </div>
  )
}
