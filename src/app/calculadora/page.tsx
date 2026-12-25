'use client'
import { useState, useEffect, useRef } from 'react'
import { createClient } from '@supabase/supabase-js'
import { ordenarOperadores, esFijo } from '@/lib/operadores'
import { calcularDescansos, fechaCorta, DESCANSOS_DESDE } from '@/lib/descansos'

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

const TOURS_FORANEOS = ['catemaco','tajin','tajín','orizaba','xalapa','jalapa','cempoala','dunas','chachalacas','rafting','jalcomulco','cafe','tour del cafe','tlacotalpan','puebla','veracruz','roca','alvarado']
const LOCALES = ['san juan','mandinga','local','ulua']
const TIPOS_SERVICIO = ['tour_foraneo','servicio_local','renta','transfer','transfer_especial','tour_transfer','jornada_8h','descanso','descanso_puebla','vacaciones','permiso_excepcional','permiso','falta','oficina','otro']
const LABEL_TIPO: any = { tour_foraneo:'Tour foráneo', servicio_local:'Servicio local', renta:'Renta', transfer:'Transfer sencillo', transfer_especial:'Transfer especial', tour_transfer:'Tour + Transfer', jornada_8h:'Jornada 8H', descanso:'Descanso', descanso_puebla:'Descanso en Puebla', vacaciones:'Vacaciones', permiso_excepcional:'Permiso excepcional (LUTO)', permiso:'Permiso', permiso_muerte:'Permiso excepcional (LUTO)', permiso_accidente:'Permiso excepcional (LUTO)', permiso_direccion:'Permiso excepcional (LUTO)', falta:'Falta', oficina:'Oficina', otro:'Otro' }
// Permisos excepcionales: se pagan como día normal (sueldo del periodo),
// sin viáticos, sin bono y sin descuento.
// (las tres claves viejas se conservan solo por si quedó algo guardado con ellas)
const PERMISOS = ['permiso_excepcional','permiso_muerte','permiso_accidente','permiso_direccion']
const VIATICOS: any = { permiso:0, permiso_excepcional:0, permiso_muerte:0, permiso_accidente:0, permiso_direccion:0, tour_foraneo:250, servicio_local:150, renta:450, transfer:0, transfer_especial:0, tour_transfer:450, jornada_8h:0, descanso:0, descanso_puebla:250, vacaciones:0, falta:0, oficina:0, otro:0 }
const BONO_DERECHO: any = { permiso:false, permiso_excepcional:false, permiso_muerte:false, permiso_accidente:false, permiso_direccion:false, tour_foraneo:true, servicio_local:false, renta:true, transfer:false, transfer_especial:false, tour_transfer:true, jornada_8h:false, descanso:false, descanso_puebla:false, vacaciones:false, falta:false, oficina:false, otro:false }

// Tarifas especiales por destino específico (tienen prioridad sobre el viático plano por categoría)
const VIATICOS_DESTINO: any = { 'PUEBLA': 450, 'DUERME EN PUEBLA': 250, 'DESCANSO EN PUEBLA': 250 }

// ------------------------------------------------------------
// Colores identificadores por tipo de servicio.
// PUEBLA y DUERME EN PUEBLA mandan por DESTINO, aunque el tipo
// sea "tour", porque son casos especiales con tarifa propia.
// ------------------------------------------------------------
const COLORES_SERVICIO: any = {
  tour:    { rgb:[37,99,235],   hex:'#2563eb', label:'Tour' },
  local:   { rgb:[22,163,74],   hex:'#16a34a', label:'Locales' },
  oficina: { rgb:[120,120,130], hex:'#787882', label:'Apoyo Oficina' },
  renta:   { rgb:[234,88,12],   hex:'#ea580c', label:'Renta' },
  puebla:  { rgb:[126,34,206],  hex:'#7e22ce', label:'Puebla' },
  duerme:  { rgb:[234,179,8],   hex:'#eab308', label:'Duerme en Puebla' },
  descpue: { rgb:[167,139,250],  hex:'#a78bfa', label:'Descanso en Puebla' },
  permiso: { rgb:[13,148,136],  hex:'#0d9488', label:'Permiso excepcional (LUTO)' },
  permisonp: { rgb:[219,39,119], hex:'#db2777', label:'Permiso' },
}

function claveColor(f: any): string | null {
  const d = (f?.destino || '').toUpperCase().trim()
  if (d === 'DESCANSO EN PUEBLA') return 'descpue'
  if (d === 'DUERME EN PUEBLA') return 'duerme'
  if (d === 'PUEBLA') return 'puebla'
  const t = f?.tipo_servicio
  if (t === 'descanso_puebla') return 'descpue'
  if (PERMISOS.includes(t)) return 'permiso'
  if (t === 'permiso') return 'permisonp'
  if (t === 'tour_foraneo' || t === 'tour_transfer') return 'tour'
  if (t === 'servicio_local') return 'local'
  if (t === 'oficina' || t === 'jornada_8h') return 'oficina'
  if (t === 'renta') return 'renta'
  return null
}

function colorDe(f: any) {
  const k = claveColor(f)
  return k ? COLORES_SERVICIO[k] : null
}

const DIAS_ES = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado']
const MESES_ES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']

function formatFechaES(fecha: string): string {
  const [y, m, d] = fecha.split('-').map(Number)
  const date = new Date(y, m-1, d)
  return `${DIAS_ES[date.getDay()]} ${d} de ${MESES_ES[m-1]}`
}

function obtenerPagoBase(tipoServicio: string, destino: string) {
  const key = (destino || '').toUpperCase().trim()
  if (VIATICOS_DESTINO[key] !== undefined) return VIATICOS_DESTINO[key]
  return VIATICOS[tipoServicio] || 0
}

function clasificarTipo(tipo: string, destino: string, nota: string): string {
  const t = tipo?.toLowerCase().trim() || ''
  const d = destino?.toLowerCase().trim() || ''
  const n = nota?.toLowerCase().trim() || ''
  if (d.includes('vacacion')) return 'vacaciones'
  if (d.includes('falta')) return 'falta'
  if (d.includes('permiso excepcional')) return 'permiso_excepcional'
  // Permiso normal (y "Pidió día" del Historial): ese día no se paga
  if (d === 'permiso' || d.includes('pidio dia') || d.includes('pidió día')) return 'permiso'
  if (d.includes('tour + transfer') || n.includes('tour + transfer')) return 'tour_transfer'
  if (t === 'renta' && !d.includes('tour')) return 'renta'
  if (t === 'oficina' || d.includes('oficina') || d.includes('a. oficina')) return 'oficina'
  if (d.includes('descanso en puebla') || n.includes('descanso en puebla')) return 'descanso_puebla'
  if (d.includes('descanso') || n.includes('descanso')) return 'descanso'
  if (t === 'transfer' || d === 'transfer') return 'transfer'
  if (t === 'local' || t === 'servicio_local') return 'servicio_local'
  if (n.includes('jornada') || d.includes('jornada') || d.includes('a. gaby') || d.includes('apoyo')) return 'jornada_8h'
  if (t === 'tour' || t === 'renta') {
    if (TOURS_FORANEOS.some(f => d.includes(f)) || d === '') return 'tour_foraneo'
    if (LOCALES.some(l => d.includes(l))) return 'servicio_local'
    return 'tour_foraneo'
  }
  return 'otro'
}

const INACTIVOS = ['descanso','vacaciones','falta','oficina','jornada_8h', ...PERMISOS]

export default function Calculadora() {
  const [operadores, setOperadores] = useState<any[]>([])
  const [tarifas, setTarifas] = useState<any[]>([])
  const [operadorId, setOperadorId] = useState('')
  const [fechaInicio, setFechaInicio] = useState('')
  const [fechaFin, setFechaFin] = useState('')
  const [filas, setFilas] = useState<any[]>([])
  const [descuentosEsp, setDescuentosEsp] = useState<any[]>([])
  const [extrasEsp, setExtrasEsp] = useState<any[]>([])
  const [sueldoBase, setSueldoBase] = useState(315)
  const [diasPeriodo, setDiasPeriodo] = useState(15)
  const [pagoTransferencia, setPagoTransferencia] = useState(0)
  const [pagoEfectivo, setPagoEfectivo] = useState(0)
  const [notaPago, setNotaPago] = useState('')
  const [estado, setEstado] = useState('pendiente')
  const [loading, setLoading] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [pagosGuardados, setPagosGuardados] = useState<any[]>([])
  const [vistaTab, setVistaTab] = useState<'calc'|'historial'|'tarifas'>('calc')
  const [editandoTarifas, setEditandoTarifas] = useState(false)
  // Pago guardado que se abrió para revisarlo o corregirlo (al guardar se actualiza ese mismo)
  const [pagoEditandoId, setPagoEditandoId] = useState<string | null>(null)
  const [pagoEditandoTxt, setPagoEditandoTxt] = useState('')
  // Captura sin guardar que quedó en este navegador (por si se cerró la pestaña o se bloqueó la pantalla)
  const [borrador, setBorrador] = useState<any>(null)
  const montado = useRef(false)

  useEffect(() => { cargarDatos() }, [])

  // ---------- Borrador automático ----------
  const CLAVE_BORRADOR = 'tt-calculadora-borrador'
  function capturaActual() {
    return { operadorId, fechaInicio, fechaFin, filas, extrasEsp, descuentosEsp, sueldoBase, diasPeriodo,
      pagoTransferencia, pagoEfectivo, notaPago, estado, pagoEditandoId, pagoEditandoTxt }
  }
  function aplicarCaptura(c: any) {
    setOperadorId(c.operadorId || ''); setFechaInicio(c.fechaInicio || ''); setFechaFin(c.fechaFin || '')
    setFilas(c.filas || []); setExtrasEsp(c.extrasEsp || []); setDescuentosEsp(c.descuentosEsp || [])
    setSueldoBase(c.sueldoBase ?? 315); setDiasPeriodo(c.diasPeriodo ?? 15)
    setPagoTransferencia(c.pagoTransferencia || 0); setPagoEfectivo(c.pagoEfectivo || 0)
    setNotaPago(c.notaPago || ''); setEstado(c.estado || 'pendiente')
    setPagoEditandoId(c.pagoEditandoId || null); setPagoEditandoTxt(c.pagoEditandoTxt || '')
  }
  function borrarBorrador() { try { localStorage.removeItem(CLAVE_BORRADOR) } catch {} }
  // Al abrir la página, si quedó algo sin guardar se ofrece recuperarlo
  useEffect(() => {
    try {
      const b = JSON.parse(localStorage.getItem(CLAVE_BORRADOR) || 'null')
      if (b && (b.filas?.length || b.extrasEsp?.length || b.descuentosEsp?.length)) setBorrador(b)
    } catch {}
  }, [])
  // Cada cambio se guarda en el navegador
  useEffect(() => {
    if (borrador) return // no pisar el borrador mientras se decide si se recupera
    if (!filas.length && !extrasEsp.length && !descuentosEsp.length) {
      if (montado.current) borrarBorrador() // se limpió la calculadora a propósito
      montado.current = true
      return
    }
    montado.current = true
    try { localStorage.setItem(CLAVE_BORRADOR, JSON.stringify({ ...capturaActual(), guardadoEn: Date.now() })) } catch {}
  }, [operadorId, fechaInicio, fechaFin, filas, extrasEsp, descuentosEsp, sueldoBase, diasPeriodo, pagoTransferencia, pagoEfectivo, notaPago, estado, pagoEditandoId, borrador])

  // ---------- Abrir un pago guardado ----------
  async function abrirPago(p: any) {
    if ((filas.length || extrasEsp.length || descuentosEsp.length) &&
        !confirm('Se va a reemplazar lo que tienes en la calculadora por este pago guardado. ¿Continuar?')) return
    const nombre = p.operadores?.nombre || ''
    const txt = `${nombre} · ${p.fecha_inicio} al ${p.fecha_fin}`
    if (p.captura) {
      aplicarCaptura({ ...p.captura, pagoEditandoId: p.id, pagoEditandoTxt: txt })
    } else {
      // Pagos guardados antes de esta versión: se arman con su detalle
      const { data: det, error } = await supabase.from('detalles_pago').select('*').eq('pago_id', p.id).order('fecha')
      if (error) { avisar('❌ No se pudo abrir el detalle de este pago. Intenta de nuevo.'); return }
      const leerLista = (txtLista: string) => txtLista.split(';').map(x => x.trim()).filter(Boolean).map((x, k) => {
        const m = x.match(/^(.*)\s\$(-?[\d.]+)$/)
        return { id: 'r-' + Date.now() + '-' + k, concepto: m ? m[1] : x, monto: m ? parseFloat(m[2]) : 0 }
      })
      let extras: any[] = [], descs: any[] = []
      const otrasNotas: string[] = []
      for (const seg of (p.notas || '').split(' | ').filter(Boolean)) {
        if (seg.startsWith('Extras: ')) extras = leerLista(seg.slice(8))
        else if (seg.startsWith('Desc. especiales: ')) descs = leerLista(seg.slice(18))
        else otrasNotas.push(seg)
      }
      const filasRec = (det || []).map((d: any) => {
        const partes = (d.nota_pago || '').split(' | ').filter(Boolean)
        const ext = partes.find((x: string) => /^Extra \$/.test(x))
        return {
          _uid: 'det-' + d.id, asignacion_id: d.asignacion_id, fecha: d.fecha,
          unidad_nombre: d.unidad_nombre || '', destino: d.destino || '', tipo_servicio: d.tipo_servicio,
          pax: d.pax || 1, hora_inicio: '', hora_fin: '', nota_original: d.nota_original || '',
          nota_pago: partes.filter((x: string) => x !== ext).join(' | '),
          concepto_extra: ext ? ext.replace(/^Extra \$[^:]*:\s*/, '') : '',
          pago_base: d.pago_base || 0, bono: (d.bono_limpieza || 0) > 0,
          extra: d.extra || 0, festivo: 0, descuento: d.descuento || 0, origen: d.origen || 'historial',
        }
      })
      // El sueldo del periodo (transferencia) es lo que queda del total
      const transferencia = (p.total_a_pagar || 0) - (p.subtotal_servicios || 0) - (p.total_bonos || 0) - (p.total_extras || 0) + (p.total_descuentos || 0)
      let base = 315, nDias = 15
      if (transferencia > 0 && transferencia % 315 === 0) nDias = transferencia / 315
      else if (transferencia > 0) base = Math.round((transferencia / 15) * 100) / 100
      aplicarCaptura({
        operadorId: p.operador_id, fechaInicio: p.fecha_inicio, fechaFin: p.fecha_fin, filas: filasRec,
        extrasEsp: extras, descuentosEsp: descs, sueldoBase: base, diasPeriodo: nDias,
        pagoTransferencia: p.pago_transferencia || 0, pagoEfectivo: p.pago_efectivo || 0,
        notaPago: otrasNotas.join(' | '), estado: p.estado || 'pendiente',
        pagoEditandoId: p.id, pagoEditandoTxt: txt,
      })
    }
    setBorrador(null)
    setVistaTab('calc')
    avisar(`📂 Abriste el pago de ${txt}. Si haces cambios y das "Guardar pago", se actualiza ese mismo pago.`, 8000)
  }

  function nuevoCalculo() {
    if ((filas.length || extrasEsp.length || descuentosEsp.length) && !confirm('Se vacía la calculadora para empezar un pago nuevo. ¿Continuar?')) return
    aplicarCaptura({})
    borrarBorrador()
  }

  // Muestra un aviso; con ms > 0 se quita solo, pero únicamente si sigue
  // siendo el mismo aviso (así un aviso viejo no borra un error nuevo).
  function avisar(texto: string, ms = 0) {
    setMensaje(texto)
    if (ms > 0) setTimeout(() => setMensaje(m => m === texto ? '' : m), ms)
  }

  async function cargarDatos() {
    const { data: ops, error: errOps } = await supabase.from('operadores').select('*').eq('activo', true).order('nombre')
    const { data: tar, error: errTar } = await supabase.from('tarifas').select('*').order('tipo')
    const { data: pags, error: errPags } = await supabase.from('pagos_operador').select('*, operadores(nombre)').order('created_at', { ascending: false }).limit(30)
    if (ops) setOperadores(ordenarOperadores(ops))
    if (tar) setTarifas(tar)
    if (pags) setPagosGuardados(pags)
    if (errOps || errTar || errPags) {
      console.error('Error cargando calculadora:', errOps || errTar || errPags)
      setMensaje('❌ No se pudieron cargar operadores, tarifas o pagos. Recarga la página.')
    }
  }

  // Al cambiar de operador se vacía todo lo que es de un solo operador
  // (servicios, descuentos especiales y registro de pago), para no mezclar
  // datos de dos personas. El periodo y el sueldo base se conservan.
  function cambiarOperador(nuevoId: string) {
    if (nuevoId === operadorId) return
    const hayCaptura = filas.length > 0 || descuentosEsp.length > 0 || extrasEsp.length > 0 ||
      pagoTransferencia > 0 || pagoEfectivo > 0 || notaPago.trim() !== ''
    if (hayCaptura && !confirm('Al cambiar de operador se vacía la tabla de servicios, los extras, los descuentos especiales y el registro de pago. ¿Continuar?')) return
    setOperadorId(nuevoId)
    setPagoEditandoId(null); setPagoEditandoTxt('')
    setFilas([])
    setDescuentosEsp([])
    setExtrasEsp([])
    setPagoTransferencia(0)
    setPagoEfectivo(0)
    setNotaPago('')
    setEstado('pendiente')
    setMensaje('')
  }

  async function importarHistorial() {
    if (!operadorId || !fechaInicio || !fechaFin) {
      avisar('⚠️ Selecciona operador y periodo', 3000); return
    }
    setLoading(true)
    const { data: asig, error: errAsig } = await supabase.from('asignaciones')
      .select('*, unidades(nombre)')
      .eq('operador_id', operadorId)
      .gte('fecha', fechaInicio)
      .lte('fecha', fechaFin)
      .order('fecha')
    const { data: reportes, error: errRep } = await supabase.from('reportes_incidencia')
      .select('*').eq('operador_responsable_id', operadorId)
      .gte('fecha', fechaInicio).lte('fecha', fechaFin).eq('bono_descontado', true)
    // Sin esta revisión, un fallo se veía como "0 servicios" y todos los
    // días del periodo se agregaban como Descanso.
    if (errAsig || errRep) {
      console.error('Error importando historial:', errAsig || errRep)
      setLoading(false)
      setMensaje('❌ No se pudo leer el historial. No se agregó nada; intenta de nuevo.')
      return
    }

    const fechasSucio = new Set(reportes?.map((r: any) => r.fecha) || [])

    // Rentas de varios días seguidos con el mismo cliente y la misma unidad
    // son un solo servicio: la lavada (bono de puntualidad y limpieza) se
    // paga una sola vez, el último día, cuando se entrega la unidad.
    // Se revisa el día siguiente aunque caiga fuera del periodo y aunque
    // lo haya manejado otro operador.
    const clienteDeNota = (n: string) => n?.startsWith('Cliente:') ? n.split('|')[0].replace('Cliente:', '').trim().toLowerCase() : ''
    const diaSig = (f: string) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + 1); return d.toISOString().split('T')[0] }
    const { data: rentasCerca } = await supabase.from('asignaciones')
      .select('fecha, unidad_id, nota').eq('tipo', 'renta')
      .gte('fecha', fechaInicio).lte('fecha', diaSig(fechaFin))
    const rentaSigue = (a: any) => {
      const cli = clienteDeNota(a.nota || '')
      if (a.tipo !== 'renta' || !cli) return null
      const sig = diaSig(a.fecha)
      return (rentasCerca || []).some((r: any) => r.fecha === sig && r.unidad_id === a.unidad_id && clienteDeNota(r.nota || '') === cli) ? sig : null
    }
    let nuevos = 0, duplicados = 0

    if (asig) {
      const nuevasFilas: any[] = []
      for (const a of asig) {
        const uid = `${a.fecha}-${a.operador_id}-${a.unidad_id}-${a.destino}-${a.tipo}`
        if (filas.some(f => f._uid === uid)) { duplicados++; continue }
        const tipoServicio = clasificarTipo(a.tipo, a.destino || '', a.nota || '')
        const pagoBase = obtenerPagoBase(tipoServicio, a.destino || '')
        const derecho = BONO_DERECHO[tipoServicio] || false
        const sucio = fechasSucio.has(a.fecha)
        const continua = rentaSigue(a)

        // Si es servicio local sin destino, mostrar LOCALES
        let destinoMostrar = a.destino || ''
        if (tipoServicio === 'servicio_local' && !destinoMostrar) {
          destinoMostrar = 'LOCALES'
        }
        // Si es descanso sin destino, mostrar DESCANSO
        if (tipoServicio === 'descanso' && !destinoMostrar) {
          destinoMostrar = 'DESCANSO'
        }
        // Si es oficina sin destino, mostrar OFICINA
        if (tipoServicio === 'oficina' && !destinoMostrar) {
          destinoMostrar = 'OFICINA'
        }

        nuevasFilas.push({
          _uid: uid, asignacion_id: a.id, fecha: a.fecha,
          unidad_nombre: a.unidades?.nombre || '',
          destino: destinoMostrar, tipo_servicio: tipoServicio,
          pax: a.pax || 1, hora_inicio: a.hora_inicio || '', hora_fin: a.hora_fin || '',
          nota_original: a.nota || '',
          nota_pago: continua ? 'Renta continúa al día siguiente: la lavada se paga solo el último día' : '',
          pago_base: pagoBase,
          bono: derecho && !sucio && !continua,
          // Permiso normal: el día no se paga
          extra: 0, festivo: 0, descuento: tipoServicio === 'permiso' ? sueldoBase : 0, origen: 'historial'
        })
        nuevos++
      }
      // Agregar días sin asignación como Descanso.
      // Un día se considera ocupado si tiene asignación en la base (aunque ya
      // se hubiera importado antes) o si ya hay cualquier fila en la tabla;
      // así, al importar dos veces, no se agregan descansos falsos.
      const fechasConAsignacion = new Set<string>([
        ...asig.map((a: { fecha: string }) => a.fecha),
        ...filas.map((f: { fecha: string }) => f.fecha),
      ])
      const inicio = new Date(fechaInicio + 'T12:00:00')
      const fin = new Date(fechaFin + 'T12:00:00')
      for (let d = new Date(inicio); d <= fin; d.setDate(d.getDate() + 1)) {
        const fechaStr = d.toISOString().split('T')[0]
        if (!fechasConAsignacion.has(fechaStr) && !filas.some(f => f.fecha === fechaStr && f.tipo_servicio === 'descanso')) {
          nuevasFilas.push({
            _uid: 'descanso-' + fechaStr, asignacion_id: null, fecha: fechaStr,
            unidad_nombre: '', destino: 'DESCANSO', tipo_servicio: 'descanso',
            pax: 1, hora_inicio: '', hora_fin: '', nota_original: '', nota_pago: '',
            pago_base: 0, bono: false, extra: 0, festivo: 0, descuento: 0, origen: 'auto'
          })
        }
      }
      // Ordenar por fecha
      nuevasFilas.sort((a: any, b: any) => a.fecha.localeCompare(b.fecha))

      setFilas(prev => [...prev, ...nuevasFilas])
    }
    setLoading(false)
    avisar(`✅ ${nuevos} servicios importados${duplicados > 0 ? `. ${duplicados} ya existían.` : '.'}`, 5000)
  }

  function actualizarFila(idx: number, campo: string, valor: any) {
    setFilas(prev => prev.map((f, i) => {
      if (i !== idx) return f
      const updated = { ...f, [campo]: valor }
      if (campo === 'tipo_servicio') {
        // Al marcar Descanso en Puebla, se ajusta el destino para que
        // el recibo diga claramente dónde pasó el descanso.
        const dAct = (updated.destino || '').toUpperCase().trim()
        if (valor === 'descanso_puebla' && (dAct === '' || dAct === 'DESCANSO')) {
          updated.destino = 'DESCANSO EN PUEBLA'
        }
        if (valor === 'descanso' && dAct === 'DESCANSO EN PUEBLA') {
          updated.destino = 'DESCANSO'
        }
        if (valor === 'permiso') {
          // Permiso normal: el día no se paga, se descuenta un día de sueldo
          updated.destino = 'PERMISO'
          updated.extra = 0
          updated.descuento = sueldoBase
        } else if (f.tipo_servicio === 'permiso' && (updated.descuento || 0) === sueldoBase) {
          updated.descuento = 0
        }
        if (PERMISOS.includes(valor)) {
          updated.destino = 'PERMISO EXCEPCIONAL (LUTO)'
          updated.extra = 0
          updated.descuento = 0
        } else if (valor !== 'permiso' && (dAct.startsWith('PERMISO EXCEPCIONAL') || dAct === 'PERMISO')) {
          updated.destino = valor === 'descanso' ? 'DESCANSO' : ''
        }
        updated.pago_base = obtenerPagoBase(valor, updated.destino)
        if (!BONO_DERECHO[valor]) updated.bono = false
      }
      if (campo === 'destino') {
        const key = (valor || '').toUpperCase().trim()
        if (VIATICOS_DESTINO[key] !== undefined) updated.pago_base = VIATICOS_DESTINO[key]
      }
      return updated
    }))
  }

  function eliminarFila(idx: number) { setFilas(prev => prev.filter((_, i) => i !== idx)) }

  function agregarManual() {
    setFilas(prev => [...prev, {
      _uid: 'manual-' + Date.now(), asignacion_id: null,
      fecha: fechaInicio || new Date().toISOString().split('T')[0],
      unidad_nombre: '', destino: '', tipo_servicio: 'tour_foraneo',
      pax: 1, hora_inicio: '', hora_fin: '', nota_original: '', nota_pago: '',
      pago_base: 250, bono: true, extra: 0, festivo: 0, descuento: 0, origen: 'manual'
    }])
  }

  // ---------- Extras (se suman al total) ----------
  function agregarExtraEsp() {
    setExtrasEsp(prev => [...prev, { id: 'ex-' + Date.now() + '-' + prev.length, concepto: '', monto: 0 }])
  }
  function actualizarExtraEsp(id: string, campo: string, valor: any) {
    setExtrasEsp(prev => prev.map(d => d.id === id ? { ...d, [campo]: valor } : d))
  }
  function eliminarExtraEsp(id: string) {
    setExtrasEsp(prev => prev.filter(d => d.id !== id))
  }

  // ---------- Descuentos especiales ----------
  function agregarDescuentoEsp() {
    setDescuentosEsp(prev => [...prev, { id: 'de-' + Date.now() + '-' + prev.length, concepto: '', monto: 0 }])
  }
  function actualizarDescuentoEsp(id: string, campo: string, valor: any) {
    setDescuentosEsp(prev => prev.map(d => d.id === id ? { ...d, [campo]: valor } : d))
  }
  function eliminarDescuentoEsp(id: string) {
    setDescuentosEsp(prev => prev.filter(d => d.id !== id))
  }

  function totalFila(f: any) {
    if (INACTIVOS.includes(f.tipo_servicio)) return f.festivo || 0
    return (f.pago_base||0) + (f.bono?100:0) + (f.extra||0) + (f.festivo||0) - (f.descuento||0)
  }

  // ---------- Agrupar por día ----------
  // Un día con dos actividades se muestra en UN SOLO renglón,
  // más alto, con las dos actividades adentro y los montos sumados.
  function agruparPorDia(lista: any[]) {
    const mapa = new Map<string, any[]>()
    for (const f of lista) {
      if (!mapa.has(f.fecha)) mapa.set(f.fecha, [])
      mapa.get(f.fecha)!.push(f)
    }
    return Array.from(mapa.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([fecha, items]) => ({ fecha, items }))
  }

  const subtotalServicios = filas.reduce((s,f) => s+(f.pago_base||0), 0)
  const totalBonos = filas.reduce((s,f) => s+(f.bono?100:0), 0)
  const totalExtras = filas.reduce((s,f) => s+(f.extra||0), 0)
  const totalFestivos = filas.reduce((s,f) => s+(f.festivo||0), 0)
  const totalDescuentos = filas.reduce((s,f) => s+(f.descuento||0), 0)
  const totalDescEsp = descuentosEsp.reduce((s,d) => s+(parseFloat(d.monto)||0), 0)
  const totalExtrasEsp = extrasEsp.reduce((s,d) => s+(parseFloat(d.monto)||0), 0)
  const sueldoTotal = sueldoBase * diasPeriodo
  const totalPagar = subtotalServicios + totalBonos + totalExtras + totalExtrasEsp + totalFestivos - totalDescuentos - totalDescEsp + sueldoTotal
  const totalPagado = pagoTransferencia + pagoEfectivo
  const saldoPendiente = totalPagar - totalPagado

  const descEspValidos = descuentosEsp.filter(d => (parseFloat(d.monto)||0) > 0)
  const extrasEspValidos = extrasEsp.filter(d => (parseFloat(d.monto)||0) > 0)

  async function guardarPago() {
    if (!operadorId || !fechaInicio || !fechaFin || filas.length === 0) {
      avisar('⚠️ Completa operador, periodo y servicios', 3000); return
    }
    setGuardando(true)

    // Los conceptos de los descuentos especiales se guardan dentro de
    // las notas, porque la tabla no tiene una columna propia para ellos.
    const resumenDescEsp = descEspValidos.length
      ? 'Desc. especiales: ' + descEspValidos.map(d => `${d.concepto || 'sin concepto'} $${parseFloat(d.monto)||0}`).join('; ')
      : ''
    const resumenExtrasEsp = extrasEspValidos.length
      ? 'Extras: ' + extrasEspValidos.map(d => `${d.concepto || 'sin concepto'} $${parseFloat(d.monto)||0}`).join('; ')
      : ''
    const notasFinales = [notaPago, resumenExtrasEsp, resumenDescEsp].filter(Boolean).join(' | ')

    const datosPago: any = {
      operador_id: operadorId, fecha_inicio: fechaInicio, fecha_fin: fechaFin,
      subtotal_servicios: subtotalServicios, total_viaticos: 0,
      total_bonos: totalBonos, total_extras: totalExtras + totalFestivos + totalExtrasEsp,
      total_descuentos: totalDescuentos + totalDescEsp,
      total_a_pagar: totalPagar, pago_transferencia: pagoTransferencia,
      pago_efectivo: pagoEfectivo, total_pagado: totalPagado,
      saldo_pendiente: saldoPendiente, estado, notas: notasFinales,
      // Toda la captura, para poder volver a abrir el pago tal cual
      captura: { ...capturaActual(), pagoEditandoId: null, pagoEditandoTxt: '' },
    }
    const escribir = (datos: any) => pagoEditandoId
      ? supabase.from('pagos_operador').update({ ...datos, updated_at: new Date().toISOString() }).eq('id', pagoEditandoId).select().single()
      : supabase.from('pagos_operador').insert(datos).select().single()
    let { data: pago, error } = await escribir(datosPago)
    if (error && String(error.message || '').includes('captura')) {
      // Mientras no exista la columna "captura" en Supabase, se guarda sin ella
      const { captura, ...sinCaptura } = datosPago
      ;({ data: pago, error } = await escribir(sinCaptura))
    }
    if (error || !pago) { setMensaje('❌ No se guardó el pago: ' + (error?.message || 'error desconocido')); setGuardando(false); return }
    // Al actualizar, el detalle viejo se borra solo después de guardar el nuevo
    let idsViejos: string[] = []
    if (pagoEditandoId) {
      const { data: viejos } = await supabase.from('detalles_pago').select('id').eq('pago_id', pago.id)
      idsViejos = (viejos || []).map((v: any) => v.id)
    }
    // Todos los renglones van en una sola petición. Si fallan, se borra el
    // pago recién creado para no dejar un pago con totales pero sin detalle.
    const { error: errDet } = await supabase.from('detalles_pago').insert(filas.map(f => ({
      pago_id: pago.id, asignacion_id: f.asignacion_id, fecha: f.fecha,
      operador_id: operadorId, unidad_nombre: f.unidad_nombre, destino: f.destino,
      tipo_servicio: f.tipo_servicio, pax: f.pax,
      nota_original: f.nota_original,
      nota_pago: [f.nota_pago, (f.extra||0) !== 0 && f.concepto_extra ? `Extra $${f.extra}: ${f.concepto_extra}` : ''].filter(Boolean).join(' | '),
      pago_base: f.pago_base, bono_limpieza: f.bono?100:0, bono_puntualidad: 0,
      viaticos: 0, extra: (f.extra||0)+(f.festivo||0), descuento: f.descuento,
      total_dia: totalFila(f), origen: f.origen
    })))
    if (errDet && pagoEditandoId) {
      console.error('Error guardando detalle del pago:', errDet)
      setGuardando(false)
      setMensaje('❌ Se actualizaron los totales pero no el detalle por día. Intenta guardar de nuevo.')
      return
    }
    if (errDet) {
      console.error('Error guardando detalle del pago:', errDet)
      const { error: errBorrar } = await supabase.from('pagos_operador').delete().eq('id', pago.id)
      setGuardando(false)
      setMensaje(errBorrar
        ? '❌ El pago se guardó sin su detalle y no se pudo deshacer. Revisa el Historial de pagos y elimínalo a mano.'
        : '❌ No se guardó el pago (falló el detalle de servicios). Intenta de nuevo.')
      cargarDatos()
      return
    }
    if (idsViejos.length) {
      const { error: errViejos } = await supabase.from('detalles_pago').delete().in('id', idsViejos)
      if (errViejos) console.error('No se borró el detalle anterior del pago:', errViejos)
    }
    avisar(pagoEditandoId ? '✅ Pago actualizado correctamente' : '✅ Pago guardado correctamente', 4000)
    setPagoEditandoId(pago.id)
    setPagoEditandoTxt(`${operadores.find(o => o.id === operadorId)?.nombre || ''} · ${fechaInicio} al ${fechaFin}`)
    borrarBorrador()
    setGuardando(false)
    cargarDatos()
  }

  async function generarPDF() {
    if (filas.length === 0) { avisar('⚠️ No hay servicios', 3000); return }
    const op = operadores.find(o => o.id === operadorId)

    // Saldo de descansos del operador (solo operadores de planta)
    let saldoDesc: ReturnType<typeof calcularDescansos> | null = null
    const hoyStr = new Date().toISOString().split('T')[0]
    const hastaDesc = fechaFin < hoyStr ? fechaFin : hoyStr
    if (esFijo(op?.nombre) && hastaDesc >= DESCANSOS_DESDE) {
      const { data: regs, error: errRegs } = await supabase.from('asignaciones')
        .select('fecha, tipo, destino').eq('operador_id', operadorId)
        .gte('fecha', DESCANSOS_DESDE).lte('fecha', hastaDesc)
      if (errRegs) console.error('Error leyendo descansos para el PDF:', errRegs)
      else saldoDesc = calcularDescansos(regs || [], DESCANSOS_DESDE, hastaDesc)
    }

    const { jsPDF } = await import('jspdf')
    const autoTable = (await import('jspdf-autotable')).default
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' })

    const grupos = agruparPorDia(filas)
    // Cuántos renglones de texto tendrá la tabla en total
    // (un día con dos actividades cuenta como dos)
    const totalLineas = grupos.reduce((s: number, g: any) => s + g.items.length, 0)

    // El tamaño de la tabla se ajusta solo para que TODO quepa
    // en una sola hoja, sin importar cuántos días traiga el periodo.
    let fs = 7.5, pad = 1.5
    if (totalLineas > 16) { fs = 6.8; pad = 1.1 }
    if (totalLineas > 24) { fs = 6.0; pad = 0.8 }
    if (totalLineas > 32) { fs = 5.3; pad = 0.6 }
    if (totalLineas > 36) { fs = 5.0; pad = 0.5 }

    // Colores de marca: azul marino, rojo y verde (mismo estilo que el comparativo de fotos)
    const NAVY: [number,number,number] = [28,53,87]
    const ROJO: [number,number,number] = [225,39,45]
    const VERDE: [number,number,number] = [30,150,70]
    const GRIS: [number,number,number] = [244,246,249]

    // Banda superior
    doc.setFillColor(...NAVY)
    doc.rect(0, 0, 216, 22, 'F')
    doc.setTextColor(255,255,255)
    doc.setFontSize(15); doc.setFont('helvetica','bold')
    doc.text('RECIBO DE PAGO', 15, 11)
    doc.setFontSize(8.5); doc.setFont('helvetica','normal')
    doc.setTextColor(215,225,238)
    doc.text('Turiticket.com · DMC y Tours Veracruz y Puebla', 15, 17)
    // Estado en etiqueta redondeada (verde si ya se pagó, rojo si no)
    const etiquetaEstado = estado.toUpperCase()
    doc.setFontSize(9); doc.setFont('helvetica','bold')
    const anchoEstado = doc.getTextWidth(etiquetaEstado) + 10
    const colorEstado: [number,number,number] = estado === 'pagado' ? VERDE : estado === 'parcial' ? [210,150,20] : ROJO
    doc.setFillColor(...colorEstado)
    doc.roundedRect(201 - anchoEstado, 7, anchoEstado, 8, 3, 3, 'F')
    doc.setTextColor(255,255,255)
    doc.text(etiquetaEstado, 201 - anchoEstado/2, 12.4, { align: 'center' })

    // Tarjetas de operador y periodo
    const [yi,mi,di] = fechaInicio.split('-').map(Number)
    const [yf,mf,df] = fechaFin.split('-').map(Number)
    const tarjeta = (x: number, w: number, titulo: string, valor: string) => {
      doc.setFillColor(...GRIS)
      doc.roundedRect(x, 26, w, 12, 2.5, 2.5, 'F')
      doc.setFillColor(...ROJO)
      doc.rect(x, 26, 1.4, 12, 'F')
      doc.setTextColor(120,128,140); doc.setFontSize(6.5); doc.setFont('helvetica','bold')
      doc.text(titulo, x + 5, 30.3)
      doc.setTextColor(...NAVY); doc.setFontSize(10); doc.setFont('helvetica','bold')
      doc.text(valor, x + 5, 35.6)
    }
    tarjeta(15, 70, 'OPERADOR', op?.nombre?.toUpperCase() || '')
    tarjeta(89, 112, 'PERIODO', `${di} de ${MESES_ES[mi-1]} al ${df} de ${MESES_ES[mf-1]} de ${yf}`)
    doc.setTextColor(0,0,0)

    const esTrabajado = (f: any) => !['descanso','vacaciones','falta','permiso', ...PERMISOS].includes(f.tipo_servicio)

    autoTable(doc, {
      startY: 42,
      margin: { left: 15, right: 15 },
      head: [['Fecha','Unidad','Destino','Tipo','Viát.','Bono','Fest.','Extra','Desc.','Total']],
      body: grupos.map(g => {
        const items = g.items
        const sumViat = items.reduce((s: number, f: any) => s + (esTrabajado(f) ? (f.pago_base||0) : 0), 0)
        const sumBono = items.reduce((s: number, f: any) => s + (f.bono ? 100 : 0), 0)
        const sumFest = items.reduce((s: number, f: any) => s + (f.festivo||0), 0)
        const sumExtra = items.reduce((s: number, f: any) => s + (f.extra||0), 0)
        const sumDesc = items.reduce((s: number, f: any) => s + (f.descuento||0), 0)
        const sumTotal = items.reduce((s: number, f: any) => s + totalFila(f), 0)
        const hayTrabajado = items.some((f: any) => esTrabajado(f))
        const conDerechoBono = items.some((f: any) => BONO_DERECHO[f.tipo_servicio])
        return [
          formatFechaES(g.fecha),
          items.map((f: any) => f.unidad_nombre || '—').join('\n'),
          items.map((f: any) => f.destino || '—').join('\n'),
          items.map((f: any) => LABEL_TIPO[f.tipo_servicio] || f.tipo_servicio).join('\n'),
          hayTrabajado && sumViat > 0 ? `$${sumViat}` : '—',
          conDerechoBono ? (sumBono > 0 ? `$${sumBono}` : '—') : '—',
          sumFest > 0 ? `$${sumFest}` : '—',
          sumExtra > 0
            ? [`$${sumExtra}`, ...items.filter((f: any) => (f.extra || 0) !== 0 && f.concepto_extra).map((f: any) => f.concepto_extra)].join('\n')
            : '—',
          sumDesc > 0 ? `-$${sumDesc}` : '—',
          hayTrabajado || sumFest > 0 || sumDesc > 0 ? (sumTotal < 0 ? `-$${-sumTotal}` : `$${sumTotal}`) : '—',
        ]
      }),
      styles: { fontSize: fs, cellPadding: pad, valign: 'middle' },
      headStyles: { fillColor: NAVY, textColor:255, fontStyle:'bold', fontSize: fs + 0.3 },
      alternateRowStyles: { fillColor: [248,249,252] },
      tableLineColor: [225,229,236], tableLineWidth: 0.1,
      columnStyles: {
        0:{cellWidth:34}, 1:{cellWidth:17}, 2:{cellWidth:22},
        3:{cellWidth:25, cellPadding:{ top:pad, bottom:pad, left:5.2, right:pad }},
        4:{cellWidth:12,halign:'center'}, 5:{cellWidth:12,halign:'center'},
        6:{cellWidth:12,halign:'center'}, 7:{cellWidth:26,halign:'center'},
        8:{cellWidth:12,halign:'center'}, 9:{cellWidth:14,halign:'right'},
      },
      didParseCell: (data: any) => {
        const g = grupos[data.row.index]
        if (!g || data.section !== 'body') return
        const items = g.items
        // El sombreado especial solo aplica cuando el día tiene una
        // sola actividad; un día con dos siempre es día trabajado.
        if (items.length === 1) {
          const row = items[0]
          if (row.tipo_servicio === 'permiso') {
            // Permiso normal (no se paga) en rosa
            data.cell.styles.fillColor = [252,228,238]; data.cell.styles.textColor = [157,23,77]
          } else if (PERMISOS.includes(row.tipo_servicio)) {
            // Permiso excepcional en verde azulado: día pagado, sin descuento
            data.cell.styles.fillColor = [204,240,236]; data.cell.styles.textColor = [15,110,100]
          } else if (row.tipo_servicio === 'vacaciones') {
            // Vacaciones en verde para distinguirlas de los descansos (gris)
            data.cell.styles.fillColor = [212,240,220]; data.cell.styles.textColor = [25,110,55]
          } else if (row.tipo_servicio === 'descanso') {
            data.cell.styles.fillColor = [210,210,220]; data.cell.styles.textColor = [100,100,115]
          } else if (row.tipo_servicio === 'falta') {
            data.cell.styles.fillColor = [80,20,20]; data.cell.styles.textColor = [255,150,150]
          }
          if (data.column.index === 5) {
            if (data.cell.text[0]==='$100') { data.cell.styles.textColor = VERDE; data.cell.styles.fontStyle = 'bold' }
            // Renta de varios días: la lavada va en el último día, no es un bono perdido
            const rentaContinua = (row.nota_pago || '').startsWith('Renta continúa')
            if (data.cell.text[0]==='—' && BONO_DERECHO[row.tipo_servicio]) data.cell.styles.textColor = rentaContinua ? [150,155,165] : [220,80,80]
          }
        } else {
          // Día con dos o más actividades: se marca en azul muy claro
          data.cell.styles.fillColor = [232,238,246]
        }
      },
      didDrawCell: (data: any) => {
        if (data.section !== 'body' || data.column.index !== 3) return
        const g = grupos[data.row.index]
        if (!g) return
        const items = g.items
        const alto = data.cell.height / items.length
        const lado = Math.max(1.6, Math.min(2.5, alto - 1))
        items.forEach((f: any, i: number) => {
          const c = colorDe(f)
          if (!c) return
          doc.setFillColor(c.rgb[0], c.rgb[1], c.rgb[2])
          doc.rect(data.cell.x + 1.5, data.cell.y + alto*i + alto/2 - lado/2, lado, lado, 'F')
        })
      }
    })

    // ---------- Leyenda de colores ----------
    let y = (doc as any).lastAutoTable.finalY + 3
    doc.setFontSize(6.5); doc.setFont('helvetica','normal')
    let xl = 15
    const itemsLeyenda: [string, number[]][] = [
      ...['tour','local','oficina','renta','puebla','duerme','descpue'].map(k => [COLORES_SERVICIO[k].label, COLORES_SERVICIO[k].rgb] as [string, number[]]),
      ['Descanso', [210,210,220]], ['Vacaciones', [212,240,220]], ['Permiso excepcional (LUTO)', [204,240,236]], ['Permiso', [252,228,238]],
    ]
    for (const [label, rgb] of itemsLeyenda) {
      // Si ya no cabe en el renglón, pasa al siguiente
      if (xl + 3.6 + doc.getTextWidth(label) > 201) { xl = 15; y += 4 }
      doc.setFillColor(rgb[0], rgb[1], rgb[2])
      doc.roundedRect(xl, y, 2.8, 2.8, 0.7, 0.7, 'F')
      doc.setTextColor(90,90,90)
      doc.text(label, xl + 3.6, y + 2.2)
      xl += doc.getTextWidth(label) + 10
    }
    doc.setTextColor(0,0,0)
    y += 6
    if (filas.some((f: any) => (f.nota_pago || '').startsWith('Renta continúa'))) {
      doc.setFontSize(6.5); doc.setTextColor(110,115,125)
      doc.text('Rentas de varios días con el mismo cliente: el bono de puntualidad y limpieza se paga una sola vez, el último día.', 15, y - 1)
      doc.setTextColor(0,0,0)
      y += 3
    }

    // ---------- Resumen ----------
    // Las líneas se acomodan una debajo de otra con un contador,
    // para que nunca se encimen entre sí.
    const lineas: any[] = []
    lineas.push({ etiqueta:'TRANSFERENCIA:', valor:`$${sueldoTotal.toLocaleString()}` })
    lineas.push({ etiqueta:'Subtotal viáticos:', valor:`$${subtotalServicios.toLocaleString()}` })
    lineas.push({ etiqueta:'Total bonos:', valor:`$${totalBonos.toLocaleString()}` })
    if (totalFestivos>0) lineas.push({ etiqueta:'Días festivos:', valor:`$${totalFestivos.toLocaleString()}`, color:[180,140,0] })
    if (totalExtras>0) lineas.push({ etiqueta:'Extras:', valor:`$${totalExtras.toLocaleString()}` })
    if (totalDescuentos>0) lineas.push({ etiqueta:'Descuentos por día:', valor:`-$${totalDescuentos.toLocaleString()}`, color:[200,50,50] })
    for (const d of extrasEspValidos) {
      const m = parseFloat(d.monto)||0
      lineas.push({ etiqueta:`Extra — ${d.concepto || 'sin concepto'}:`, valor:`$${m.toLocaleString()}`, color:[30,150,70] })
    }
    for (const d of descEspValidos) {
      const m = parseFloat(d.monto)||0
      lineas.push({ etiqueta:`Desc. especial — ${d.concepto || 'sin concepto'}:`, valor:`-$${m.toLocaleString()}`, color:[200,50,50] })
    }

    // El resumen también se aprieta si trae muchas líneas,
    // para no empujar las firmas fuera de la hoja.
    const espLinea = lineas.length > 8 ? 5.2 : lineas.length > 6 ? 5.8 : 6.5
    const fsResumen = lineas.length > 8 ? 7.5 : 8.5
    const altoCaja = Math.max(40, 14 + lineas.length * espLinea)
    doc.setFillColor(...GRIS)
    doc.roundedRect(15, y, 186, altoCaja, 3, 3, 'F')
    doc.setFillColor(...ROJO)
    doc.rect(20, y+3.2, 1.2, 4, 'F')
    doc.setFontSize(9); doc.setFont('helvetica','bold')
    doc.setTextColor(...NAVY)
    doc.text('RESUMEN DE PAGO', 23.5, y+6.5)
    doc.setTextColor(0,0,0); doc.setFont('helvetica','normal'); doc.setFontSize(fsResumen)

    const col1=20, col2=88, col3=138
    lineas.forEach((ln, i) => {
      const yy = y + 12.5 + i*espLinea
      if (ln.color) doc.setTextColor(ln.color[0], ln.color[1], ln.color[2])
      doc.setFont('helvetica','normal')
      doc.text(ln.etiqueta, col1, yy)
      doc.setFont('helvetica','bold')
      doc.text(ln.valor, col2, yy)
      doc.setFont('helvetica','normal')
      doc.setTextColor(0,0,0)
    })

    doc.setFillColor(...ROJO)
    doc.roundedRect(col3-3, y+4, 62, 14, 3, 3, 'F')
    doc.setTextColor(255,255,255)
    doc.setFontSize(7.5); doc.setFont('helvetica','bold')
    doc.text('TOTAL A PAGAR', col3, y+9)
    doc.setFontSize(13); doc.setFont('helvetica','bold')
    doc.text(`$${totalPagar.toLocaleString()}`, col3, y+15.5)
    doc.setTextColor(0,0,0); doc.setFont('helvetica','normal'); doc.setFontSize(8.5)
    doc.text(`Pago transferencia: $${pagoTransferencia.toLocaleString()}`, col3, y+23)
    doc.text(`Pago efectivo: $${pagoEfectivo.toLocaleString()}`, col3, y+29.5)
    const cs = saldoPendiente>0?ROJO:VERDE
    doc.setTextColor(cs[0],cs[1],cs[2]); doc.setFont('helvetica','bold')
    doc.text(`Saldo pendiente: $${saldoPendiente.toLocaleString()}`, col3, y+36)
    doc.setTextColor(0,0,0); doc.setFont('helvetica','normal')

    y += altoCaja + 4

    // ---------- Descansos ----------
    if (saldoDesc) {
      // Quincenas que caen dentro del periodo pagado
      const qs = saldoDesc.quincenas.filter(q => q.fin >= fechaInicio && q.inicio <= fechaFin)
      const saldoTxt = saldoDesc.debe.length
        ? `Se le ${saldoDesc.debe.length === 1 ? 'debe 1 descanso' : `deben ${saldoDesc.debe.length} descansos`} (quincena ${saldoDesc.debe.join(', ')})`
        : saldoDesc.deMas.length
          ? `Tiene ${saldoDesc.deMas.length} descanso${saldoDesc.deMas.length === 1 ? '' : 's'} de más (${saldoDesc.deMas.map(fechaCorta).join(', ')})`
          : 'Al corriente'
      const colorSaldo: [number,number,number] = saldoDesc.debe.length ? [190,120,10] : saldoDesc.deMas.length ? [30,100,180] : VERDE
      const lineasQ = qs.flatMap(q => [
        `Quincena ${q.etiqueta}${q.enCurso ? ' (en curso)' : ''}: ${q.descansos.length} de ${q.requeridos} descansos${q.descansos.length ? ' — ' + q.descansos.map(fechaCorta).join(', ') : ''}`,
        ...q.movimientos.map(m => `   • ${m}`),
      ])
      const altoDesc = 12 + lineasQ.length * 4
      doc.setFillColor(...GRIS)
      doc.roundedRect(15, y, 186, altoDesc, 3, 3, 'F')
      doc.setFillColor(...ROJO)
      doc.rect(20, y + 3.2, 1.2, 4, 'F')
      doc.setFontSize(9); doc.setFont('helvetica','bold'); doc.setTextColor(...NAVY)
      doc.text('DESCANSOS', 23.5, y + 6.5)
      doc.setFontSize(8); doc.setTextColor(...colorSaldo)
      doc.text(`Saldo: ${saldoTxt}`, 60, y + 6.5)
      doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.setTextColor(60,65,75)
      lineasQ.forEach((t, i) => doc.text(t, 20, y + 11.5 + i * 4))
      doc.setTextColor(0,0,0)
      y += altoDesc + 4
    }

    // ---------- Firmas ----------
    y += 1
    // Última defensa: si de plano no cabe, se baja lo más posible
    // en la misma hoja antes de partir a una segunda.
    const ALTO_FIRMAS = 30
    // Si ya no caben, las firmas pasan a una segunda hoja (nunca se enciman)
    if (y + ALTO_FIRMAS > 272) { doc.addPage(); y = 20 }
    doc.setDrawColor(220,225,233)
    doc.setLineWidth(0.3)
    doc.roundedRect(15, y, 186, ALTO_FIRMAS, 3, 3, 'S')
    doc.setFillColor(...ROJO)
    doc.rect(20, y+2.7, 1.2, 4, 'F')

    doc.setFontSize(9); doc.setFont('helvetica','bold')
    doc.setTextColor(...NAVY)
    doc.text('FIRMAS', 23.5, y+6)
    doc.setTextColor(0,0,0); doc.setFont('helvetica','normal')

    doc.setFontSize(7.5); doc.setTextColor(120,120,120)
    doc.text('Recibí de conformidad el pago descrito en este documento.', 20, y+11)
    doc.setTextColor(0,0,0)

    doc.setDrawColor(80,80,80)
    doc.setLineWidth(0.3)
    doc.line(22, y+21, 100, y+21)
    doc.line(116, y+21, 194, y+21)

    doc.setFontSize(8); doc.setFont('helvetica','bold')
    doc.text('Entregó', 22, y+25)
    doc.text('Recibió', 116, y+25)
    doc.setFont('helvetica','normal'); doc.setFontSize(7)
    doc.setTextColor(120,120,120)
    doc.text('Nombre y firma', 22, y+28.5)
    doc.text(`${op?.nombre?.toUpperCase() || 'Operador'} — Nombre y firma`, 116, y+28.5)
    doc.setTextColor(0,0,0)

    doc.setFontSize(7); doc.setTextColor(150,150,150)
    doc.text(`${new Date().toLocaleString('es-MX')}`, 108, 275, {align:'center'})

    doc.save(`Pago_${op?.nombre||'operador'}_${fechaInicio}_al_${fechaFin}.pdf`)
  }

  async function guardarTarifa(id: string, monto: number) {
    const { error } = await supabase.from('tarifas').update({ monto }).eq('id', id)
    if (error) {
      console.error('Error guardando tarifa:', error)
      setMensaje('❌ No se guardó la tarifa. Intenta de nuevo.')
    }
    cargarDatos()
  }

  // Cuenta cuántas actividades tiene cada fecha, para marcar los días dobles
  const conteoPorFecha: any = {}
  for (const f of filas) conteoPorFecha[f.fecha] = (conteoPorFecha[f.fecha] || 0) + 1

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#14213D] p-4 md:p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div><h1 className="text-2xl font-semibold">Calculadora de pagos</h1><p className="text-[#6B7A90] text-sm">Pago quincenal por operador</p></div>
          <div className="flex gap-2">
            {(['calc','historial','tarifas'] as const).map(t => (
              <button key={t} onClick={() => setVistaTab(t)} className={`px-3 py-2 rounded-lg text-sm font-medium ${vistaTab===t?'bg-[#1F3F66] text-white':'bg-[#F1F4F8] text-[#6B7A90] hover:text-[#1F3F66]'}`}>
                {t==='calc'?'🧮 Calculadora':t==='historial'?'📋 Historial pagos':'⚙️ Tarifas'}
              </button>
            ))}
          </div>
        </div>

        {mensaje && <div className={`mb-4 border px-4 py-3 rounded-lg text-sm ${mensaje.startsWith('❌') ? 'bg-red-50 border-red-200 text-red-800' : 'bg-white border-[#D5DCE6]'}`}>{mensaje}</div>}

        {vistaTab==='tarifas' && (
          <div className="bg-white rounded-xl p-5">
            <div className="flex justify-between mb-4">
              <h2 className="text-sm font-medium text-[#4A5A70]">Tarifas de viáticos</h2>
              <button onClick={() => setEditandoTarifas(!editandoTarifas)} className="text-sm text-[#1F3F66]">{editandoTarifas?'Cerrar':'Editar'}</button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {tarifas.map(t => (
                <div key={t.id} className="bg-[#F1F4F8] rounded-lg p-3">
                  <p className="text-xs text-[#6B7A90] mb-1">{t.descripcion}</p>
                  {editandoTarifas ? (
                    <div className="flex items-center gap-1"><span className="text-[#8592A6] text-sm">$</span>
                      <input type="number" defaultValue={t.monto} onBlur={e => guardarTarifa(t.id, parseFloat(e.target.value))}
                        className="bg-[#E3E8EF] border border-[#C9D3E0] rounded px-2 py-1 text-sm text-[#14213D] w-20" />
                    </div>
                  ) : <p className="text-lg font-bold text-green-600">${t.monto}</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        {vistaTab==='historial' && (
          <div className="bg-white rounded-xl overflow-hidden">
            {pagosGuardados.length===0 ? <div className="text-center text-[#8592A6] py-12">No hay pagos guardados</div> : (
              <table className="w-full text-sm">
                <thead><tr className="border-b border-[#E3E8EF]">
                  <th className="text-left px-4 py-3 text-[#6B7A90]">Operador</th>
                  <th className="text-left px-4 py-3 text-[#6B7A90]">Periodo</th>
                  <th className="text-right px-4 py-3 text-[#6B7A90]">Total</th>
                  <th className="text-right px-4 py-3 text-[#6B7A90]">Pagado</th>
                  <th className="text-right px-4 py-3 text-[#6B7A90]">Saldo</th>
                  <th className="px-4 py-3 text-[#6B7A90]">Estado</th>
                  <th className="px-4 py-3"></th>
                </tr></thead>
                <tbody>
                  {pagosGuardados.map((p,i) => (
                    <tr key={p.id} onClick={() => abrirPago(p)} title="Abrir este pago en la calculadora"
                      className={`border-b border-[#E3E8EF] cursor-pointer hover:bg-[#EEF3F9] ${i%2===0?'':'bg-[#F5F7FA]'}`}>
                      <td className="px-4 py-3 font-medium">{p.operadores?.nombre}</td>
                      <td className="px-4 py-3 text-[#6B7A90] text-xs">{p.fecha_inicio} — {p.fecha_fin}</td>
                      <td className="px-4 py-3 text-right font-bold">${p.total_a_pagar?.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right text-green-600">${p.total_pagado?.toLocaleString()}</td>
                      <td className={`px-4 py-3 text-right font-medium ${p.saldo_pendiente>0?'text-red-600':'text-green-600'}`}>${p.saldo_pendiente?.toLocaleString()}</td>
                      <td className="px-4 py-3"><span className={`text-xs px-2 py-1 rounded-full ${p.estado==='pagado'?'bg-green-100 text-green-800':p.estado==='parcial'?'bg-yellow-100 text-yellow-800':'bg-red-100 text-red-800'}`}>{p.estado}</span></td>
                      <td className="px-4 py-3 text-right text-[#1F3F66] text-xs whitespace-nowrap">Abrir ›</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {vistaTab==='calc' && (
          <>
            {borrador && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm text-amber-800">
                  📝 Quedó una captura sin guardar
                  {borrador.operadorId ? ` de ${operadores.find(o => o.id === borrador.operadorId)?.nombre || 'un operador'}` : ''}
                  {borrador.fechaInicio ? ` (${borrador.fechaInicio} al ${borrador.fechaFin})` : ''}
                  {borrador.guardadoEn ? ` · ${new Date(borrador.guardadoEn).toLocaleString('es-MX')}` : ''}
                </div>
                <div className="flex gap-2">
                  <button onClick={() => { aplicarCaptura(borrador); setBorrador(null) }}
                    className="bg-amber-600 hover:bg-amber-500 px-3 py-1.5 rounded-lg text-sm font-medium text-white">Recuperar</button>
                  <button onClick={() => { borrarBorrador(); setBorrador(null) }}
                    className="bg-[#F1F4F8] hover:bg-[#E3E8EF] px-3 py-1.5 rounded-lg text-sm text-[#4A5A70]">Descartar</button>
                </div>
              </div>
            )}
            {pagoEditandoId && (
              <div className="bg-[#EEF3F9] border border-[#9FB3CC] rounded-xl px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm text-[#14213D]">✏️ Pago guardado abierto: <span className="font-semibold">{pagoEditandoTxt}</span>. Al guardar se actualiza este mismo pago.</div>
                <button onClick={nuevoCalculo} className="bg-[#F1F4F8] hover:bg-[#E3E8EF] px-3 py-1.5 rounded-lg text-sm text-[#1E2B45]">+ Nuevo cálculo</button>
              </div>
            )}
            <div className="bg-white rounded-xl p-5 mb-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                <div>
                  <label className="text-xs text-[#6B7A90] block mb-1">Operador</label>
                  <select value={operadorId} onChange={e => cambiarOperador(e.target.value)} className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]">
                    <option value="">Seleccionar...</option>
                    {operadores.map(o => <option key={o.id} value={o.id}>{o.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-[#6B7A90] block mb-1">Fecha inicio</label>
                  <input type="date" value={fechaInicio} onChange={e => setFechaInicio(e.target.value)} className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
                </div>
                <div>
                  <label className="text-xs text-[#6B7A90] block mb-1">Fecha fin</label>
                  <input type="date" value={fechaFin} onChange={e => setFechaFin(e.target.value)} className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
                </div>
                <div>
                  <label className="text-xs text-[#6B7A90] block mb-1">Días del periodo</label>
                  <input type="number" value={diasPeriodo} onChange={e => setDiasPeriodo(parseInt(e.target.value)||15)} className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
                </div>
              </div>
              <div className="flex gap-2 flex-wrap">
                <button onClick={importarHistorial} disabled={loading} className="bg-[#1F3F66] hover:bg-[#183252] px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50 text-white">{loading?'Importando...':'📥 Importar desde historial'}</button>
                <button onClick={agregarManual} className="bg-[#E3E8EF] hover:bg-[#D5DCE6] px-4 py-2 rounded-lg text-sm font-medium">+ Agregar manual</button>
                <button onClick={() => setFilas([])} className="bg-[#F1F4F8] hover:bg-[#E3E8EF] px-4 py-2 rounded-lg text-sm text-[#6B7A90]">🗑 Limpiar</button>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 mb-4 flex gap-6 items-center">
              <div>
                <label className="text-xs text-[#6B7A90] block mb-1">Sueldo base diario</label>
                <div className="flex items-center gap-2"><span className="text-[#8592A6]">$</span>
                  <input type="number" value={sueldoBase} onChange={e => setSueldoBase(parseFloat(e.target.value)||0)} className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D] w-24" />
                </div>
              </div>
              <div className="text-sm text-[#6B7A90]">
                <span className="text-[#14213D] font-medium">{diasPeriodo} días</span> × <span className="text-[#14213D] font-medium">${sueldoBase}</span> = <span className="text-green-600 font-bold text-base">${sueldoTotal.toLocaleString()}</span>
              </div>
            </div>

            {filas.length > 0 && (
              <div className="bg-white rounded-xl overflow-hidden mb-4">
                <div className="flex flex-wrap gap-x-4 gap-y-1 px-4 pt-3 pb-2 text-[11px] text-[#8592A6]">
                  {['tour','local','oficina','renta','puebla','duerme','descpue','permiso','permisonp'].map(k => (
                    <span key={k} className="flex items-center gap-1.5">
                      <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: COLORES_SERVICIO[k].hex }} />
                      {COLORES_SERVICIO[k].label}
                    </span>
                  ))}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[#E3E8EF] text-[#6B7A90]">
                        <th className="px-3 py-3 text-left">Fecha</th>
                        <th className="px-3 py-3 text-left">Unidad</th>
                        <th className="px-3 py-3 text-left">Destino</th>
                        <th className="px-3 py-3 text-left">Tipo</th>
                        <th className="px-3 py-3 text-center">Viáticos</th>
                        <th className="px-3 py-3 text-center">✓ Bono</th>
                        <th className="px-3 py-3 text-center text-yellow-600">🎉 Festivo</th>
                        <th className="px-3 py-3 text-center">Extra</th>
                        <th className="px-3 py-3 text-center">Desc.</th>
                        <th className="px-3 py-3 text-center font-bold text-[#14213D]">Total</th>
                        <th className="px-3 py-3"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {filas.map((f, i) => {
                        const derecho = BONO_DERECHO[f.tipo_servicio]
                        const esInactivo = INACTIVOS.includes(f.tipo_servicio)
                        const color = colorDe(f)
                        const esDoble = conteoPorFecha[f.fecha] > 1
                        return (
                          <tr key={i} className={`border-b border-[#E3E8EF] ${
                            f.tipo_servicio==='descanso'?'bg-[#F1F4F8] opacity-60':
                            f.tipo_servicio==='vacaciones'?'bg-blue-50 opacity-70':
                            PERMISOS.includes(f.tipo_servicio)?'bg-teal-50':
                            f.tipo_servicio==='permiso'?'bg-pink-50':
                            f.tipo_servicio==='falta'?'bg-red-50':
                            esDoble?'bg-[#EEF3F9]':
                            i%2===0?'':'bg-[#F5F7FA]'
                          }`}>
                            <td className="px-3 py-2 text-[#4A5A70] text-xs">
                              {formatFechaES(f.fecha)}
                              {esDoble && <span className="ml-1 text-[10px] text-[#1F3F66]" title="Este día tiene más de una actividad">●●</span>}
                            </td>
                            <td className="px-3 py-2 text-[#6B7A90]">{f.unidad_nombre||'—'}</td>
                            <td className="px-3 py-2 text-[#6B7A90] max-w-20 truncate">{f.destino||'—'}</td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-1.5">
                                <span className="inline-block w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: color ? color.hex : 'transparent' }} />
                                <select value={f.tipo_servicio} onChange={e => actualizarFila(i,'tipo_servicio',e.target.value)} className="bg-[#F1F4F8] border border-[#D5DCE6] rounded px-1 py-1 text-xs text-[#14213D] w-32">
                                  {TIPOS_SERVICIO.map(t => <option key={t} value={t}>{LABEL_TIPO[t]}</option>)}
                                </select>
                              </div>
                            </td>
                            <td className="px-3 py-2 text-center">
                              {!esInactivo ? <input type="number" value={f.pago_base||0} onChange={e => actualizarFila(i,'pago_base',parseFloat(e.target.value)||0)} className="bg-[#F1F4F8] border border-[#D5DCE6] rounded px-1 py-1 text-xs text-[#14213D] w-16 text-center" /> : <span className="text-[#9AA7B8]">—</span>}
                            </td>
                            <td className="px-3 py-2 text-center">
                              {derecho ? <button onClick={() => actualizarFila(i,'bono',!f.bono)} className={`text-lg font-bold ${f.bono?'text-green-600':'text-red-600'}`}>{f.bono?'✓':'✗'}</button> : <span className="text-[#9AA7B8]">—</span>}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <input type="number" value={f.festivo||0} onChange={e => actualizarFila(i,'festivo',parseFloat(e.target.value)||0)} className="bg-[#F1F4F8] border border-[#D5DCE6] rounded px-1 py-1 text-xs text-yellow-700 w-16 text-center" />
                            </td>
                            <td className="px-3 py-2 text-center">
                              {!esInactivo ? (
                                <div className="flex flex-col items-center gap-1">
                                  <input type="number" value={f.extra||0} onChange={e => actualizarFila(i,'extra',parseFloat(e.target.value)||0)} className="bg-[#F1F4F8] border border-[#D5DCE6] rounded px-1 py-1 text-xs text-[#14213D] w-14 text-center" />
                                  {(f.extra||0) !== 0 && (
                                    <input type="text" placeholder="¿De qué?" value={f.concepto_extra||''} onChange={e => actualizarFila(i,'concepto_extra',e.target.value)}
                                      title="Concepto del extra (ej. lavado de camioneta, taxi, reposición de gasto)"
                                      className="bg-[#F1F4F8] border border-emerald-200 rounded px-1 py-0.5 text-[11px] text-emerald-800 w-28" />
                                  )}
                                </div>
                              ) : <span className="text-[#9AA7B8]">—</span>}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <input type="number" value={f.descuento||0} onChange={e => actualizarFila(i,'descuento',parseFloat(e.target.value)||0)} className="bg-[#F1F4F8] border border-[#D5DCE6] rounded px-1 py-1 text-xs text-[#14213D] w-14 text-center" />
                            </td>
                            <td className="px-3 py-2 text-center font-bold text-green-600">{esInactivo && !f.festivo?'—':(totalFila(f) < 0 ? <span className="text-pink-600">-${-totalFila(f)}</span> : `$${totalFila(f)}`)}</td>
                            <td className="px-3 py-2"><button onClick={() => eliminarFila(i)} className="text-[#8592A6] hover:text-red-600">×</button></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="px-4 py-2 text-[11px] text-[#9AA7B8] border-t border-[#E3E8EF]">
                  Los días marcados con ●● tienen más de una actividad. En el PDF se juntan en un solo renglón y se suman.
                </p>
              </div>
            )}

            {filas.length > 0 && (
              <div className="bg-white rounded-xl p-5 mb-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-medium text-[#4A5A70]">Extras</h3>
                    <p className="text-[11px] text-[#8592A6]">Apoyos, compensaciones, horas extra... se suman al total</p>
                  </div>
                  <button onClick={agregarExtraEsp} className="bg-[#E3E8EF] hover:bg-[#D5DCE6] px-3 py-1.5 rounded-lg text-xs font-medium">
                    + Agregar extra
                  </button>
                </div>
                {extrasEsp.length === 0 ? (
                  <p className="text-xs text-[#9AA7B8]">Sin extras en este periodo.</p>
                ) : (
                  <div className="space-y-2">
                    {extrasEsp.map(d => (
                      <div key={d.id} className="flex gap-2 items-center">
                        <input
                          type="text"
                          placeholder="Concepto (ej. horas extra, apoyo, compensación)"
                          value={d.concepto}
                          onChange={e => actualizarExtraEsp(d.id, 'concepto', e.target.value)}
                          className="flex-1 bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]"
                        />
                        <span className="text-[#8592A6]">$</span>
                        <input
                          type="number"
                          value={d.monto}
                          onChange={e => actualizarExtraEsp(d.id, 'monto', parseFloat(e.target.value)||0)}
                          className="w-28 bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-green-700 text-right"
                        />
                        <button onClick={() => eliminarExtraEsp(d.id)} className="text-[#8592A6] hover:text-red-600 px-1 text-lg">×</button>
                      </div>
                    ))}
                    <div className="flex justify-between text-sm pt-2 border-t border-[#D5DCE6] text-green-600">
                      <span>Total extras</span>
                      <span className="font-bold">${totalExtrasEsp.toLocaleString()}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {filas.length > 0 && (
              <div className="bg-white rounded-xl p-5 mb-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-medium text-[#4A5A70]">Descuentos especiales</h3>
                    <p className="text-[11px] text-[#8592A6]">Préstamos, uniformes, daños... se restan del total</p>
                  </div>
                  <button onClick={agregarDescuentoEsp} className="bg-[#E3E8EF] hover:bg-[#D5DCE6] px-3 py-1.5 rounded-lg text-xs font-medium">
                    + Agregar descuento
                  </button>
                </div>
                {descuentosEsp.length === 0 ? (
                  <p className="text-xs text-[#9AA7B8]">Sin descuentos especiales en este periodo.</p>
                ) : (
                  <div className="space-y-2">
                    {descuentosEsp.map(d => (
                      <div key={d.id} className="flex gap-2 items-center">
                        <input
                          type="text"
                          placeholder="Concepto (ej. préstamo, uniforme, daño a unidad)"
                          value={d.concepto}
                          onChange={e => actualizarDescuentoEsp(d.id, 'concepto', e.target.value)}
                          className="flex-1 bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]"
                        />
                        <span className="text-[#8592A6]">$</span>
                        <input
                          type="number"
                          value={d.monto}
                          onChange={e => actualizarDescuentoEsp(d.id, 'monto', parseFloat(e.target.value)||0)}
                          className="w-28 bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-red-700 text-right"
                        />
                        <button onClick={() => eliminarDescuentoEsp(d.id)} className="text-[#8592A6] hover:text-red-600 px-1 text-lg">×</button>
                      </div>
                    ))}
                    <div className="flex justify-between text-sm pt-2 border-t border-[#D5DCE6] text-red-600">
                      <span>Total descuentos especiales</span>
                      <span className="font-bold">-${totalDescEsp.toLocaleString()}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {filas.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div className="bg-white rounded-xl p-5">
                  <h3 className="text-sm font-medium text-[#4A5A70] mb-3">Resumen</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between"><span className="text-[#6B7A90]">Transferencia ({diasPeriodo}d)</span><span className="font-medium">${sueldoTotal.toLocaleString()}</span></div>
                    <div className="flex justify-between"><span className="text-[#6B7A90]">Viáticos</span><span>${subtotalServicios.toLocaleString()}</span></div>
                    <div className="flex justify-between"><span className="text-[#6B7A90]">Bonos</span><span>${totalBonos.toLocaleString()}</span></div>
                    {totalFestivos>0&&<div className="flex justify-between text-yellow-600"><span>Días festivos</span><span>${totalFestivos.toLocaleString()}</span></div>}
                    {totalExtras>0&&<div className="flex justify-between"><span className="text-[#6B7A90]">Extras</span><span>${totalExtras.toLocaleString()}</span></div>}
                    {totalDescuentos>0&&<div className="flex justify-between text-red-600"><span>Descuentos por día</span><span>-${totalDescuentos.toLocaleString()}</span></div>}
                    {extrasEspValidos.map(d => (
                      <div key={d.id} className="flex justify-between text-green-600">
                        <span className="truncate pr-2">Extra — {d.concepto || 'sin concepto'}</span>
                        <span className="shrink-0">${(parseFloat(d.monto)||0).toLocaleString()}</span>
                      </div>
                    ))}
                    {descEspValidos.map(d => (
                      <div key={d.id} className="flex justify-between text-red-600">
                        <span className="truncate pr-2">Desc. especial — {d.concepto || 'sin concepto'}</span>
                        <span className="shrink-0">-${(parseFloat(d.monto)||0).toLocaleString()}</span>
                      </div>
                    ))}
                    <div className="flex justify-between font-bold text-green-600 text-base border-t border-[#D5DCE6] pt-2 mt-2"><span>TOTAL A PAGAR</span><span>${totalPagar.toLocaleString()}</span></div>
                  </div>
                </div>
                <div className="bg-white rounded-xl p-5">
                  <h3 className="text-sm font-medium text-[#4A5A70] mb-3">Registro de pago</h3>
                  <div className="space-y-3">
                    <div><label className="text-xs text-[#6B7A90] block mb-1">Transferencia</label>
                      <div className="flex items-center gap-2"><span className="text-[#8592A6]">$</span><input type="number" value={pagoTransferencia} onChange={e => setPagoTransferencia(parseFloat(e.target.value)||0)} className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D] w-32" /></div>
                    </div>
                    <div><label className="text-xs text-[#6B7A90] block mb-1">Efectivo</label>
                      <div className="flex items-center gap-2"><span className="text-[#8592A6]">$</span><input type="number" value={pagoEfectivo} onChange={e => setPagoEfectivo(parseFloat(e.target.value)||0)} className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D] w-32" /></div>
                    </div>
                    <div className="flex justify-between text-sm pt-2 border-t border-[#D5DCE6]">
                      <span className="text-[#6B7A90]">Total pagado</span><span className="font-medium text-green-600">${totalPagado.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-[#6B7A90]">Saldo pendiente</span>
                      <span className={`font-bold ${saldoPendiente>0?'text-red-600':'text-green-600'}`}>${saldoPendiente.toLocaleString()}</span>
                    </div>
                    <div><label className="text-xs text-[#6B7A90] block mb-1">Estado</label>
                      <select value={estado} onChange={e => setEstado(e.target.value)} className="bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D] w-full">
                        <option value="pendiente">Pendiente</option>
                        <option value="parcial">Pagado parcial</option>
                        <option value="pagado">Pagado completo</option>
                      </select>
                    </div>
                    <div><label className="text-xs text-[#6B7A90] block mb-1">Notas</label>
                      <input type="text" value={notaPago} onChange={e => setNotaPago(e.target.value)} placeholder="Observaciones..." className="w-full bg-[#F1F4F8] border border-[#D5DCE6] rounded-lg px-3 py-2 text-sm text-[#14213D]" />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {filas.length > 0 && (
              <div className="flex gap-3 flex-wrap">
                <button onClick={guardarPago} disabled={guardando} className="bg-[#1F3F66] hover:bg-[#183252] px-5 py-2 rounded-lg text-sm font-medium disabled:opacity-50 text-white">{guardando?'Guardando...':'💾 Guardar pago'}</button>
                <button onClick={generarPDF} className="bg-green-700 hover:bg-green-600 px-5 py-2 rounded-lg text-sm font-medium text-white">📄 Generar PDF</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
