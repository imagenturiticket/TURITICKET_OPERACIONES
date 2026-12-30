// ============================================================
// Revisión de la unidad (app de operadores)
// Lo usan /operador (los operadores) y /revisiones (administración)
// ============================================================

// El sobre se bloquea hasta hacer la revisión de salida del día.
// (Si algún día se quiere un periodo de práctica, poner aquí la fecha en que empieza el bloqueo.)
export const BLOQUEO_DESDE = '2026-12-25'

export const BUCKET = 'revisiones'

export const FOTOS = [
  { clave: 'frente',   titulo: 'FRENTE',             ayuda: 'Párate enfrente de la camioneta' },
  { clave: 'chofer',   titulo: 'LADO DEL CHOFER',    ayuda: 'Toma todo el costado izquierdo' },
  { clave: 'trasera',  titulo: 'PARTE DE ATRÁS',     ayuda: 'Párate atrás de la camioneta' },
  { clave: 'copiloto', titulo: 'LADO DEL COPILOTO',  ayuda: 'Toma todo el costado derecho' },
  { clave: 'interior', titulo: 'INTERIOR',           ayuda: 'Desde la puerta, que se vean los asientos' },
] as const
export type LadoFoto = typeof FOTOS[number]['clave']

// Foto de cada nivel (bayoneta, depósito y tablero), solo en la salida
export const FOTO_NIVEL: Record<string, string> = { aceite: 'nivel_aceite', anticongelante: 'nivel_anticongelante', gasolina: 'nivel_gasolina' }

// Escala de nivel (de arriba hacia abajo, como el medidor)
export const NIVELES = [
  { valor: 'lleno', texto: 'Lleno' },
  { valor: '3/4',   texto: '3/4' },
  { valor: '1/2',   texto: '1/2' },
  { valor: '1/4',   texto: '1/4' },
  { valor: 'bajo',  texto: 'Bajo' },
]
export const GASOLINA = [
  { valor: 'lleno',   texto: 'Lleno' },
  { valor: '3/4',     texto: '3/4' },
  { valor: '1/2',     texto: '1/2' },
  { valor: '1/4',     texto: '1/4' },
  { valor: 'reserva', texto: 'Reserva' },
]
/** 'rojo' | 'amarillo' | 'ok' según el nivel */
export function alertaNivel(v?: string | null): 'rojo' | 'amarillo' | 'ok' {
  if (v === 'bajo' || v === 'muy_bajo' || v === 'reserva') return 'rojo'
  if (v === '1/4') return 'amarillo'
  return 'ok'
}

export const MOTIVOS_OMISION = ['Se me hizo tarde', 'Mi celular falla', 'No tengo internet', 'Otro']

export function textoNivel(v?: string | null) {
  const viejos: Record<string, string> = { bien: 'Bien', muy_bajo: 'Muy bajo' }
  return [...NIVELES, ...GASOLINA].find(n => n.valor === v)?.texto || viejos[v || ''] || v || '—'
}

/** Fecha de hoy en hora de México (no UTC) como AAAA-MM-DD */
export function hoyLocal(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** El PIN nunca se guarda tal cual: se guarda su huella (SHA-256) */
export async function huellaPin(operadorId: string, pin: string) {
  const datos = new TextEncoder().encode(`turiticket:${operadorId}:${pin}`)
  const h = await crypto.subtle.digest('SHA-256', datos)
  return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('')
}

/** Achica la foto en el celular antes de subirla (~200–300 KB) */
export async function comprimirFoto(archivo: File, ladoMax = 1600, calidad = 0.72): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(archivo)
    const escala = Math.min(1, ladoMax / Math.max(bmp.width, bmp.height))
    const w = Math.round(bmp.width * escala), h = Math.round(bmp.height * escala)
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
    bmp.close?.()
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', calidad))
    return blob || archivo
  } catch {
    return archivo
  }
}

/** Sube un archivo a Storage con hasta 3 intentos. Regresa la ruta guardada. */
export async function subirArchivo(supabase: any, ruta: string, datos: Blob, tipo: string): Promise<string> {
  let ultimoError: any = null
  for (let intento = 0; intento < 3; intento++) {
    const { error } = await supabase.storage.from(BUCKET).upload(ruta, datos, { contentType: tipo, upsert: true })
    if (!error) return ruta
    ultimoError = error
    await new Promise(r => setTimeout(r, 1500 * (intento + 1)))
  }
  throw ultimoError
}

export function urlArchivo(supabase: any, ruta?: string | null) {
  if (!ruta) return ''
  return supabase.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl as string
}

/** Nombre seguro para carpetas: "Urvan 1" -> "urvan-1" */
export function slug(t: string) {
  return (t || 'sin-nombre').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}
