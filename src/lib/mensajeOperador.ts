// Arma el mensaje individual que se le manda a cada operador por WhatsApp
// la noche anterior. Lo que va entre asteriscos es lo que antes se cambiaba
// a mano: saludo, nombre, servicio, horarios, lugar y unidad.

const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']
const DIAS = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado']

// Solo estos tours se le dicen al operador; los demás van como "TOUR".
const TOURS_CON_NOMBRE: Record<string, string> = {
  TAJIN: 'TAJÍN',
  ROCA: 'ROCA PARTIDA',
  'ROCA PARTIDA': 'ROCA PARTIDA',
  JALCOMULCO: 'JALCOMULCO',
  RAFTING: 'JALCOMULCO',
}

const CIERRE =
  'Favor de confirmar el servicio, horario, lugar de presentación, unidad y notas recibidas.\n\n' +
  'Le recordamos que no es suficiente responder “enterado”: confirme brevemente los datos principales de su asignación para asegurarnos de que la información quedó clara.'

// Convierte lo que se haya escrito ("7:50", "07:50", "7:50 pm", "19:30",
// "5 am") a minutos desde medianoche. Regresa null si no se entiende.
export function aMinutos(hora?: string | null): number | null {
  if (!hora) return null
  const t = hora.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim()
  const m = t.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a m|p m|hrs|hr|h)?/)
  if (!m) return null
  let h = parseInt(m[1], 10)
  const min = m[2] ? parseInt(m[2], 10) : 0
  const suf = (m[3] || '').replace(' ', '')
  if (suf === 'pm' && h < 12) h += 12
  if (suf === 'am' && h === 12) h = 0
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

// 410 -> "6:50 a. m."  (formato de los mensajes de Turiticket)
export function formatoHora(min: number): string {
  const m = ((min % 1440) + 1440) % 1440
  const h24 = Math.floor(m / 60)
  const mm = String(m % 60).padStart(2, '0')
  const sufijo = h24 < 12 ? 'a. m.' : 'p. m.'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}:${mm} ${sufijo}`
}

function saludo(ahora: Date) {
  const h = ahora.getHours()
  if (h >= 19 || h < 4) return 'Buenas noches'
  if (h >= 12) return 'Buenas tardes'
  return 'Buenos días'
}

function hoyISO(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// "El día de mañana", "El día de hoy" o "El jueves 20 de noviembre"
function cuando(fecha: string, ahora: Date) {
  const hoy = hoyISO(ahora)
  const man = new Date(ahora); man.setDate(man.getDate() + 1)
  if (fecha === hoy) return 'El día de hoy'
  if (fecha === hoyISO(man)) return 'El día de mañana'
  const [y, mo, d] = fecha.split('-').map(Number)
  const dt = new Date(y, mo - 1, d)
  return `El ${DIAS[dt.getDay()]} ${d} de ${MESES[mo - 1]}`
}

export function nombreServicioTour(destino?: string | null) {
  const d = (destino || '').toUpperCase().trim()
  return TOURS_CON_NOMBRE[d] ? `TOUR A ${TOURS_CON_NOMBRE[d]}` : 'TOUR'
}

export interface DatosMensaje {
  tipo: string
  fecha: string
  destino?: string | null
  hora_inicio?: string | null
  hora_fin?: string | null
  lugar_inicio?: string | null
  cliente?: string | null
  operador: string
  unidad: string
}

// Regresa el texto, o un aviso de lo que falta capturar.
export function mensajeOperador(a: DatosMensaje, ahora = new Date()): { texto?: string; falta?: string } {
  const nombre = (a.operador || '').trim()
  const unidad = (a.unidad || '').trim().toUpperCase()
  if (!nombre) return { falta: 'Falta el operador' }
  if (!unidad) return { falta: 'Falta la unidad' }

  const encabezado = `${saludo(ahora)}, *${nombre}*`
  const revisar = 'Favor de revisar su unidad antes de encenderla e iniciar su recorrido.'
  const dia = cuando(a.fecha, ahora)

  if (a.tipo === 'local' || a.tipo === 'oficina') {
    const servicio = a.tipo === 'local' ? 'LOCALES Y OFICINA' : 'APOYO A OFICINA'
    const ini = aMinutos(a.hora_inicio)
    const hora = ini !== null ? formatoHora(ini) : '9:00 a. m.'
    return {
      texto: [
        encabezado, '',
        `${dia} nos apoyará con *${servicio}*. ${revisar}`, '',
        `Lo esperamos a las *${hora}* en *Oficina* para empezar actividades.`, '',
        `Unidad asignada es la *${unidad}*.`, '',
        CIERRE,
      ].join('\n'),
    }
  }

  // Tour, transfer y renta: se presenta en oficina 1 hora antes para
  // recoger su sobre y revisar la camioneta.
  const ini = aMinutos(a.hora_inicio)
  if (ini === null) return { falta: 'Falta la hora de recolección' }
  if (!a.lugar_inicio?.trim()) return { falta: 'Falta el hotel / lugar de recolección' }

  const servicio =
    a.tipo === 'tour' ? nombreServicioTour(a.destino) :
    a.tipo === 'transfer' ? 'TRANSFER' :
    a.tipo === 'renta' ? 'SERVICIO DE RENTA' : a.tipo.toUpperCase()

  const lineas = [
    encabezado, '',
    `${dia} nos apoyará en *${servicio}*. ${revisar}`, '',
    `Lo esperamos a las *${formatoHora(ini - 60)}* en la *oficina* para iniciar el servicio a las *${formatoHora(ini)}* en *${a.lugar_inicio.trim().toUpperCase()}*`, '',
  ]
  if (a.tipo === 'renta') {
    const fin = aMinutos(a.hora_fin)
    if (fin !== null) lineas.push(`Hora estimada de término: *${formatoHora(fin)}*`, '')
  }
  lineas.push(`La unidad asignada es la *${unidad}*.`, '', CIERRE)
  return { texto: lineas.join('\n') }
}
