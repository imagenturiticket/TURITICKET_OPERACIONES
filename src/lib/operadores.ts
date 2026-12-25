// Operadores de planta, en el orden en que se muestran en toda la app.
// Los demás (respaldo / externos: Jaime, Héctor, Miguel, Martín, Víctor...)
// van abajo, en orden alfabético.
export const FIJOS = ['Rafa', 'Chema', 'Hervert', 'Alfonso']

export function esFijo(nombre?: string | null) {
  return FIJOS.includes((nombre || '').trim())
}

export function ordenarOperadores<T extends { nombre?: string | null }>(lista: T[]): T[] {
  return [...lista].sort((a, b) => {
    const ia = FIJOS.indexOf((a.nombre || '').trim())
    const ib = FIJOS.indexOf((b.nombre || '').trim())
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
    return (a.nombre || '').localeCompare(b.nombre || '', 'es')
  })
}

// Grupo de WhatsApp de cada operador (enlace del grupo). Al copiar su
// mensaje de asignación, la app abre directo su grupo para pegarlo.
export const GRUPO_WHATSAPP: Record<string, string> = {
  Chema: 'https://chat.whatsapp.com/LvO1eohvzsBF7bNjkghM2v',
  Rafa: 'https://chat.whatsapp.com/J8TtwNk6TSFItl6SDG4b4k',
  Alfonso: 'https://chat.whatsapp.com/Hrs0f9K9mREG4KeXqvGeho',
  Hervert: 'https://chat.whatsapp.com/KEGUwhoIsOwIx4YcddWSkK',
}
export function grupoWhatsApp(nombre?: string | null) {
  if (!nombre) return ''
  const k = Object.keys(GRUPO_WHATSAPP).find(n => n.toLowerCase() === nombre.trim().toLowerCase())
  return k ? GRUPO_WHATSAPP[k] : ''
}
