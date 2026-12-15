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
