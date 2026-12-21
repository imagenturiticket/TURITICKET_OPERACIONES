import type { Metadata, Viewport } from 'next'

export const metadata: Metadata = {
  title: 'Turiticket Operadores',
  description: 'Tu sobre del día y la revisión de tu unidad',
  manifest: '/operador.webmanifest',
  icons: { icon: '/iconos/icono-192.png', apple: '/iconos/apple-icon.png' },
  appleWebApp: { capable: true, title: 'Turiticket', statusBarStyle: 'black-translucent' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#0b1f3a',
}

export default function OperadorLayout({ children }: { children: React.ReactNode }) {
  return <div className="w-full min-h-screen bg-[#0b1f3a] text-white">{children}</div>
}
