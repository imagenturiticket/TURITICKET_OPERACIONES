// Íconos de línea (24×24) para la app de Operaciones
const RUTAS: Record<string, string> = {
  asignaciones: 'M9 4h6v3H9z M7 5H5v16h14V5h-2 M8 11h8 M8 15h8 M8 19h5',
  historial: 'M4 6h16v15H4z M4 10h16 M8 3v5 M16 3v5',
  graficas: 'M4 20h16 M7 16v-5 M12 16V7 M17 16v-8',
  reportes: 'M12 4l9 16H3z M12 10v4 M12 17.5v.5',
  importar: 'M12 4v11 M7 10l5 5 5-5 M4 19h16',
  calculadora: 'M6 3h12v18H6z M9 7h6 M9 11h1 M12 11h1 M15 11h0 M9 15h1 M12 15h1 M15 15v3 M9 18h4',
  vacaciones: 'M12 3v2 M12 19v2 M3 12h2 M19 12h2 M5.6 5.6l1.4 1.4 M17 17l1.4 1.4 M5.6 18.4L7 17 M17 7l1.4-1.4 M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  bitacora: 'M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8V20h3.2l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.4 2.4-2.4-.6-.6-2.4z',
  pendientes: 'M9 4h6l-1 6 3 3H7l3-3z M12 13v7',
  manifiestos: 'M7 3h7l4 4v14H7z M14 3v4h4 M10 12h5 M10 16h5',
  revisiones: 'M4 8h3l2-3h6l2 3h3v11H4z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  salir: 'M15 4h4v16h-4 M10 8l-4 4 4 4 M6 12h10',
  entrar: 'M9 4H5v16h4 M14 8l4 4-4 4 M18 12H8',
  colapsar: 'M15 5l-7 7 7 7',
  expandir: 'M9 5l7 7-7 7',
  camioneta: 'M3 7h11l4 4h3v6H3z M7 19a1.8 1.8 0 1 0 0-3.6A1.8 1.8 0 0 0 7 19z M17 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z M14 7v4h4',
  reloj: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 2',
}
export default function Icono({ n, className = 'w-5 h-5', grosor = 1.8 }: { n: string; className?: string; grosor?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={grosor} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={RUTAS[n] || ''} />
    </svg>
  )
}
