// ============================================================
// MANIFIESTO DE PASAJEROS
// - Lee el PDF del manifiesto (el que tiene # / Nombre / Hotel /
//   Teléfono / Pickup / Pax / Saldo) sin IA: el PDF ya trae el texto.
// - Arma los mensajes de WhatsApp para el cliente.
// ============================================================

export type Pasajero = { nombre: string; hotel: string; telefono: string; pickup: string; pax: string; saldo: string }
export type Lectura = { tour: string; fecha: string | null; encabezado: string; operadorTexto: string; pasajeros: Pasajero[] }
type Item = { s: string; x: number; y: number; h: number }

// pdf.js se carga solo cuando se sube un manifiesto (no pesa en el resto de la app)
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs'
const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs'
let pdfjs: any = null
async function cargarPdfjs() {
  if (pdfjs) return pdfjs
  const importar = new Function('u', 'return import(u)') as (u: string) => Promise<any>
  pdfjs = await importar(PDFJS)
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER
  return pdfjs
}

const sinAcentos = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** Lee un PDF de manifiesto. Lanza un error con mensaje claro si no lo reconoce. */
export async function leerPdfManifiesto(archivo: File): Promise<Lectura> {
  const lib = await cargarPdfjs()
  const doc = await lib.getDocument({ data: await archivo.arrayBuffer() }).promise
  const items: Item[] = []
  // Las páginas se apilan hacia abajo para que una tabla larga siga en orden
  let desfase = 0
  for (let p = 1; p <= doc.numPages; p++) {
    const pag = await doc.getPage(p)
    const alto = pag.getViewport({ scale: 1 }).height
    const tc = await pag.getTextContent()
    for (const it of tc.items as any[]) {
      if (!it.str || !it.str.trim()) continue
      const [, , c, d, e, f] = it.transform
      items.push({ s: it.str, x: e, y: f - desfase, h: it.height || Math.hypot(c, d) })
    }
    desfase += alto
  }
  return leerItems(items)
}

export function leerItems(todos: Item[]): Lectura {
  const items = todos.filter(i => i.s.trim())
  const titulo = (n: string) => items.find(i => sinAcentos(i.s) === n)
  const cab = ['#', 'nombre', 'hotel', 'telefono', 'pickup', 'pax', 'saldo'].map(titulo)
  if (cab.some(c => !c)) throw new Error('No reconozco este PDF: no encontré la tabla de pasajeros (Nombre, Hotel, Teléfono, Pickup, Pax, Saldo).')
  const yCab = cab[1]!.y
  const total = items.filter(i => sinAcentos(i.s) === 'total' && i.y < yCab).sort((a, b) => b.y - a.y)[0]
  const yFin = total ? total.y + 2 : -Infinity

  // Columnas: el límite entre dos columnas es el punto medio entre sus títulos
  const xs = cab.map(c => c!.x)
  const limites = xs.slice(1).map((x, k) => (xs[k] + x) / 2)
  const col = (x: number) => { let c = 0; while (c < limites.length && x >= limites[c]) c++; return c }

  const cuerpo = items.filter(i => i.y < yCab - 2 && i.y > yFin)
  const filas = cuerpo.filter(i => col(i.x) === 0 && /^\d+$/.test(i.s.trim()))
    .sort((a, b) => b.y - a.y)
    .map(a => ({ y: a.y, celdas: Array.from({ length: 7 }, () => [] as Item[]) }))
  if (!filas.length) throw new Error('El PDF no tiene pasajeros.')
  for (const it of cuerpo) {
    const c = col(it.x)
    if (c === 0) continue
    let mejor = filas[0], dist = Infinity
    for (const f of filas) { const d = Math.abs(f.y - it.y); if (d < dist) { dist = d; mejor = f } }
    mejor.celdas[c].push(it)
  }
  const unir = (arr: Item[]) => arr.sort((a, b) => (b.y - a.y) || (a.x - b.x)).map(i => i.s.trim()).join(' ').replace(/\s+/g, ' ').trim()
  const pasajeros = filas.map(f => ({
    nombre: unir(f.celdas[1]), hotel: unir(f.celdas[2]), telefono: unir(f.celdas[3]),
    pickup: unir(f.celdas[4]), pax: unir(f.celdas[5]), saldo: unir(f.celdas[6]),
  }))

  // Encabezado: nombre del tour, fecha, unidad y operador
  const arriba = items.filter(i => i.y > yCab + 2).sort((a, b) => (b.y - a.y) || (a.x - b.x))
  const encabezado = arriba.map(i => i.s.trim()).join(' ').replace(/\s+/g, ' ')
  let fecha: string | null = null
  const m = sinAcentos(encabezado).match(/(\d{1,2})\s+de\s+([a-z]+)\s+(?:de\s+)?(\d{4})/)
  if (m && MESES.includes(m[2])) fecha = `${m[3]}-${String(MESES.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`
  const ignorar = (t: string) => {
    const n = sinAcentos(t)
    return /^\d+$/.test(n) || /codigo|manifiesto|pax|lunes|martes|miercoles|jueves|viernes|sabado|domingo|diciembre|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|·/.test(n)
  }
  const candidatos = arriba.filter(i => !ignorar(i.s))
  const tour = candidatos.sort((a, b) => b.h - a.h)[0]?.s.trim() || ''
  const op = encabezado.match(/·\s*(?:👤)?\s*([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ ]{2,}?)\s*·/)
  return { tour, fecha, encabezado, operadorTexto: op ? op[1].trim() : '', pasajeros }
}

// ------------------------------------------------------------
// Teléfono para WhatsApp: 10 dígitos = México (+52)
// ------------------------------------------------------------
export function telefonoWhatsApp(t: string) {
  const d = (t || '').replace(/\D/g, '')
  if (d.length === 10) return '52' + d
  return d
}
export function telefonoLlamada(t: string) {
  const d = (t || '').replace(/\D/g, '')
  if (!d) return ''
  if (d.length === 10) return d
  return '+' + d
}

/** "2A 1N" -> 3 */
export function totalPax(pax: string) {
  const n = (pax || '').match(/\d+/g)
  return n ? n.reduce((a, b) => a + parseInt(b, 10), 0) : 0
}
export function estaPagado(saldo: string) {
  return /pagad/i.test(saldo || '') || /^\$?\s*0+(\.0+)?$/.test((saldo || '').trim())
}

const titulo = (t: string) => (t || '').toLowerCase().replace(/(^|\s)(\S)/g, (_, e, l) => e + l.toUpperCase())
const primerNombre = (t: string) => titulo((t || '').trim().split(/\s+/)[0] || '')

/** Qué es el lugar de recolección: hotel, domicilio u otra dirección */
function tipoLugar(lugar: string): 'hotel' | 'domicilio' | 'direccion' {
  const n = sinAcentos(lugar)
  if (/domicilio|casa/.test(n)) return 'domicilio'
  if (/\d|calle|av\.|avenida|col\.|colonia|esq|blvd|boulevard|terminal|aeropuerto|plaza/.test(n)) return 'direccion'
  return 'hotel'
}
function aUnosMinutos(lugar: string) {
  const tipo = tipoLugar(lugar)
  if (tipo === 'domicilio') return 'su *domicilio*'
  if (tipo === 'direccion') return `*${titulo(lugar)}*`
  return `su *hotel ${titulo(lugar.replace(/^hotel\s+/i, ''))}*`
}
function dondeEsperar(lugar: string) {
  const tipo = tipoLugar(lugar)
  return tipo === 'hotel' ? 'el *lobby*' : tipo === 'domicilio' ? 'la *entrada*' : 'el *punto acordado*'
}
function afueraDe(lugar: string) {
  const tipo = tipoLugar(lugar)
  if (tipo === 'domicilio') return 'afuera de su domicilio'
  if (tipo === 'direccion') return `en ${titulo(lugar)}`
  return `afuera de su hotel ${titulo(lugar.replace(/^hotel\s+/i, ''))}`
}

export function modeloUnidad(unidad: string) {
  const n = sinAcentos(unidad)
  if (n.includes('urvan')) return 'Nissan Urvan'
  if (n.includes('sprinter')) return 'Mercedes-Benz Sprinter'
  if (n.includes('avanza')) return 'Toyota Avanza'
  if (n.includes('hiace')) return 'Toyota Hiace'
  return ''
}

function saludo() {
  const h = new Date().getHours()
  return h < 12 ? 'Muy buenos días ☀️' : h < 19 ? 'Muy buenas tardes 🌤️' : 'Muy buenas noches 🌙'
}

/** Mensaje 1: "Voy llegando" */
export function mensajeVoyLlegando(p: Pasajero, o: { operador: string; tour: string }) {
  const tour = o.tour || 'tour'
  const pax = totalPax(p.pax)
  return [
    `¡Hola, *${primerNombre(p.nombre)}*! 👋 ${saludo()}`,
    '',
    `Le saluda *${o.operador}*, su operador de *Turiticket.com* 🚐`,
    '',
    `Le confirmo que ya me encuentro a unos minutos de ${aUnosMinutos(p.hotel)} 📍 para su *${tour}* del día de hoy.`,
    '',
    p.pickup ? `🕐 Hora de recolección: *${p.pickup}*` : '',
    pax ? `👥 Pasajeros: *${pax}*` : '',
    '',
    `Le agradeceré estar listo(a) en ${dondeEsperar(p.hotel)} 🙌`,
    '',
    '¡Gracias por viajar con nosotros! 🌴✨',
    '*Turiticket.com · DMC y Tours Veracruz y Puebla*',
  ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n')
}

/** Mensaje 2: "Ya llegué" */
export function mensajeYaLlegue(p: Pasajero, o: { unidad: string }) {
  const modelo = modeloUnidad(o.unidad)
  return [
    `¡Hola de nuevo, *${primerNombre(p.nombre)}*! 👋`,
    '',
    `✅ Ya me encuentro *${afueraDe(p.hotel)}* esperándole${modelo ? ` en una camioneta *${modelo}*` : ''} 🚐`,
    '',
    '¡Aquí le espero! 😊',
    '*Turiticket.com*',
  ].join('\n')
}

export function linkWhatsApp(telefono: string, texto: string) {
  return `https://wa.me/${telefonoWhatsApp(telefono)}?text=${encodeURIComponent(texto)}`
}
