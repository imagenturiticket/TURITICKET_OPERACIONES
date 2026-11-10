#!/bin/bash
# ============================================================
# Instalador: Módulo "Solicitudes de Permiso" digital
# Turiticket Operaciones
# ============================================================
# Este script crea/reemplaza 3 archivos dentro de tu proyecto:
#   - src/app/solicitud-permiso/page.tsx   (formulario público)
#   - src/app/solicitudes/page.tsx         (bandeja de aprobación)
#   - src/app/api/enviar-permiso/route.ts  (envío de correo)
#
# CÓMO USARLO (paso a paso):
# 1. Abre Terminal.
# 2. Escribe: cd  (con un espacio después, sin Enter todavía)
# 3. Arrastra la carpeta de tu proyecto (la que contiene "src")
#    desde el Finder hacia la ventana de Terminal, y presiona Enter.
#    Esto te deja parado exactamente dentro del proyecto.
# 4. Mueve este archivo (instalar_solicitudes_permiso.sh) a esa
#    misma carpeta del proyecto (puedes arrastrarlo con el Finder).
# 5. En Terminal escribe:
#    bash instalar_solicitudes_permiso.sh
#    y presiona Enter.
# 6. Debe aparecer un mensaje verde de "Listo". Si aparece un
#    error de "No existe la carpeta src/app", significa que no
#    estás parado en la carpeta correcta del proyecto.
# ============================================================

set -e

if [ ! -d "src/app" ]; then
  echo ""
  echo "ERROR: no encuentro la carpeta src/app en este lugar."
  echo "Asegúrate de que la Terminal esté parada DENTRO de la carpeta"
  echo "de tu proyecto (la que contiene la carpeta 'src') antes de"
  echo "correr este script. Usa 'cd' y arrastra la carpeta del"
  echo "proyecto desde el Finder a la Terminal."
  echo ""
  exit 1
fi

mkdir -p src/app/solicitud-permiso
mkdir -p src/app/solicitudes
mkdir -p src/app/api/enviar-permiso

# ------------------------------------------------------------
# 1) FORMULARIO PÚBLICO: src/app/solicitud-permiso/page.tsx
# ------------------------------------------------------------
cat > src/app/solicitud-permiso/page.tsx << 'EOF'
'use client';

import { useState, useRef, useEffect } from 'react';
import { createClient } from '@/lib/supabase';

const supabase = createClient();

type Area = 'operador' | 'oficina';
type TipoPermiso = 'dia_descanso' | 'falta' | 'llegada_tarde' | 'cambio_descanso';

const PERSONAS_OFICINA = ['Zeus', 'Lic. Juan', 'Ama', 'Osmar', 'Gaby', 'Michell', 'Mari'];

const TIPO_PERMISO_LABEL: Record<TipoPermiso, string> = {
  dia_descanso: 'Día de descanso',
  falta: 'Falta',
  llegada_tarde: 'Llegada tarde',
  cambio_descanso: 'Cambio de descanso',
};

const TIPO_PERMISO_DESC: Record<TipoPermiso, string> = {
  dia_descanso: 'Solicitud de un día de descanso',
  falta: 'Ausencia de uno o más días, con o sin previo aviso',
  llegada_tarde: 'Aviso de que llegarás después de tu hora de entrada',
  cambio_descanso: 'Mover tu descanso ya asignado a otra fecha',
};

interface Operador {
  id: string;
  nombre: string;
  correo: string | null;
}

async function sha256Hex(texto: string): Promise<string> {
  const enc = new TextEncoder().encode(texto);
  const hashBuffer = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function SolicitudPermisoPage() {
  const [cargando, setCargando] = useState(true);
  const [operadores, setOperadores] = useState<Operador[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [folio, setFolio] = useState('');
  const [error, setError] = useState('');

  // Sección 1 — Datos generales
  const [area, setArea] = useState<Area>('operador');
  const [operadorId, setOperadorId] = useState('');
  const [personaOficina, setPersonaOficina] = useState('');
  const [turnoHabitual, setTurnoHabitual] = useState('');

  // Sección 2 — Tipo de permiso
  const [tipoPermiso, setTipoPermiso] = useState<TipoPermiso>('dia_descanso');

  // Sección 3 — Detalle
  const [fechaPermiso, setFechaPermiso] = useState('');
  const [fechaTermino, setFechaTermino] = useState('');
  const [horaLlegada, setHoraLlegada] = useState('');
  const [nuevaFechaDescanso, setNuevaFechaDescanso] = useState('');

  // Sección 4 y 5
  const [motivo, setMotivo] = useState('');
  const [coordinacionCon, setCoordinacionCon] = useState('');

  // Firma
  const [aceptaConsentimiento, setAceptaConsentimiento] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [firmando, setFirmando] = useState(false);
  const [tieneFirma, setTieneFirma] = useState(false);

  useEffect(() => {
    async function cargarOperadores() {
      const { data } = await supabase
        .from('operadores')
        .select('id, nombre, correo')
        .eq('activo', true)
        .order('nombre');
      setOperadores(data || []);
      setCargando(false);
    }
    cargarOperadores();
  }, []);

  function getPos(e: React.MouseEvent | React.TouchEvent, canvas: HTMLCanvasElement) {
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e) {
      const touch = e.touches[0];
      return { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
    }
    const me = e as React.MouseEvent;
    return { x: me.clientX - rect.left, y: me.clientY - rect.top };
  }

  function iniciarFirma(e: React.MouseEvent | React.TouchEvent) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    setFirmando(true);
    const { x, y } = getPos(e, canvas);
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function dibujarFirma(e: React.MouseEvent | React.TouchEvent) {
    if (!firmando) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    e.preventDefault();
    const { x, y } = getPos(e, canvas);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#284D71';
    ctx.lineTo(x, y);
    ctx.stroke();
    setTieneFirma(true);
  }

  function terminarFirma() {
    setFirmando(false);
  }

  function limpiarFirma() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setTieneFirma(false);
  }

  function validar(): string {
    if (area === 'operador' && !operadorId) return 'Selecciona tu nombre.';
    if (area === 'oficina' && !personaOficina) return 'Selecciona tu nombre.';
    if (!turnoHabitual.trim()) return 'Indica tu turno u horario habitual.';
    if (!fechaPermiso) return 'Indica la fecha correspondiente.';
    if (tipoPermiso === 'llegada_tarde' && !horaLlegada) return 'Indica la hora de llegada.';
    if (tipoPermiso === 'cambio_descanso' && !nuevaFechaDescanso) return 'Indica la nueva fecha de descanso.';
    if (!motivo.trim()) return 'Cuéntanos tu motivo.';
    if (!coordinacionCon.trim()) return 'Indica con quién coordinaste.';
    if (!aceptaConsentimiento) return 'Debes aceptar la declaración para continuar.';
    if (!tieneFirma) return 'Falta tu firma.';
    return '';
  }

  async function enviarSolicitud() {
    const msg = validar();
    if (msg) {
      setError(msg);
      return;
    }
    setError('');
    setEnviando(true);

    const canvas = canvasRef.current!;
    const firmaImagen = canvas.toDataURL('image/png');
    const ahora = new Date().toISOString();

    const nombrePersona =
      area === 'operador'
        ? operadores.find((o) => o.id === operadorId)?.nombre || ''
        : personaOficina;

    const contenidoParaHash = JSON.stringify({
      nombrePersona,
      tipoPermiso,
      fechaPermiso,
      fechaTermino,
      horaLlegada,
      nuevaFechaDescanso,
      motivo,
      coordinacionCon,
      ahora,
    });
    const firmaHash = await sha256Hex(contenidoParaHash + firmaImagen);

    let correo: string | null = null;
    if (area === 'operador') {
      correo = operadores.find((o) => o.id === operadorId)?.correo || null;
    } else {
      const { data } = await supabase
        .from('personal_oficina_correos')
        .select('correo')
        .eq('persona', personaOficina)
        .maybeSingle();
      correo = data?.correo || null;
    }

    const { data: inserted, error: insertError } = await supabase
      .from('solicitudes_permiso')
      .insert({
        tipo_persona: area,
        operador_id: area === 'operador' ? operadorId : null,
        persona_oficina: area === 'oficina' ? personaOficina : null,
        correo,
        turno_habitual: turnoHabitual,
        tipo_permiso: tipoPermiso,
        fecha_permiso: fechaPermiso || null,
        fecha_termino: fechaTermino || null,
        hora_llegada: horaLlegada || null,
        nueva_fecha_descanso: nuevaFechaDescanso || null,
        motivo,
        coordinacion_con: coordinacionCon,
        firma_imagen: firmaImagen,
        firma_hash: firmaHash,
        estado: 'pendiente',
      })
      .select()
      .single();

    setEnviando(false);

    if (insertError || !inserted) {
      setError('Ocurrió un error al enviar tu solicitud. Intenta de nuevo o avisa a tu coordinador.');
      console.error(insertError);
      return;
    }

    setFolio(inserted.id.slice(0, 8).toUpperCase());
    setEnviado(true);
  }

  if (cargando) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-gray-500">Cargando...</p>
      </div>
    );
  }

  if (enviado) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 text-center border-t-4 border-[#284D71]">
          <div className="text-5xl mb-4">✅</div>
          <h1 className="text-xl font-bold text-[#284D71] mb-2">Solicitud enviada</h1>
          <p className="text-gray-600 mb-4">
            Tu solicitud quedó registrada con el folio{' '}
            <span className="font-mono font-bold">{folio}</span>.
          </p>
          <p className="text-sm text-gray-500">
            Tu coordinador la revisará y te avisaremos por correo cuando sea autorizada o rechazada.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-2xl mx-auto bg-white rounded-xl shadow-lg overflow-hidden">
        <div className="bg-[#284D71] px-6 py-5">
          <p className="text-white/70 text-xs uppercase tracking-wide">Turiticket DMC &amp; Tours Veracruz</p>
          <h1 className="text-white text-2xl font-bold">Solicitud de Permiso</h1>
        </div>

        <div className="px-6 py-5 bg-amber-50 border-b border-amber-200 text-sm text-amber-900">
          Usa este formato para pedir un día de descanso, reportar o justificar una falta, avisar una
          llegada tarde, o cambiar tu descanso. Entrégalo con al menos 48 horas de anticipación cuando sea
          posible; queda sujeto a autorización.
        </div>

        <div className="px-6 py-6 space-y-8">
          <section>
            <h2 className="text-[#284D71] font-bold mb-3">1. Datos generales</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Área</label>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => { setArea('operador'); setPersonaOficina(''); }}
                    className={`flex-1 py-2 rounded-lg border text-sm font-medium ${
                      area === 'operador' ? 'bg-[#284D71] text-white border-[#284D71]' : 'border-gray-300 text-gray-600'
                    }`}
                  >
                    Operadores
                  </button>
                  <button
                    type="button"
                    onClick={() => { setArea('oficina'); setOperadorId(''); }}
                    className={`flex-1 py-2 rounded-lg border text-sm font-medium ${
                      area === 'oficina' ? 'bg-[#284D71] text-white border-[#284D71]' : 'border-gray-300 text-gray-600'
                    }`}
                  >
                    Oficina
                  </button>
                </div>
              </div>

              {area === 'operador' ? (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nombre completo</label>
                  <select
                    value={operadorId}
                    onChange={(e) => setOperadorId(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  >
                    <option value="">Selecciona tu nombre...</option>
                    {operadores.map((o) => (
                      <option key={o.id} value={o.id}>{o.nombre}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nombre completo</label>
                  <select
                    value={personaOficina}
                    onChange={(e) => setPersonaOficina(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  >
                    <option value="">Selecciona tu nombre...</option>
                    {PERSONAS_OFICINA.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Turno / horario habitual</label>
                <input
                  type="text"
                  value={turnoHabitual}
                  onChange={(e) => setTurnoHabitual(e.target.value)}
                  placeholder="Ej. Lunes a sábado, 8am a 5pm"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                />
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-[#284D71] font-bold mb-3">2. Tipo de permiso</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(Object.keys(TIPO_PERMISO_LABEL) as TipoPermiso[]).map((tipo) => (
                <button
                  key={tipo}
                  type="button"
                  onClick={() => setTipoPermiso(tipo)}
                  className={`text-left p-3 rounded-lg border ${
                    tipoPermiso === tipo ? 'border-[#284D71] bg-[#284D71]/5' : 'border-gray-200'
                  }`}
                >
                  <p className="font-medium text-gray-800 text-sm">{TIPO_PERMISO_LABEL[tipo]}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{TIPO_PERMISO_DESC[tipo]}</p>
                </button>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-[#284D71] font-bold mb-3">3. Detalle de la solicitud</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {tipoPermiso === 'dia_descanso' && 'Fecha del descanso solicitado'}
                  {tipoPermiso === 'falta' && 'Día de la falta'}
                  {tipoPermiso === 'cambio_descanso' && 'Fecha actual que quieres cambiar'}
                  {tipoPermiso === 'llegada_tarde' && 'Día en que llegarás tarde'}
                </label>
                <input
                  type="date"
                  value={fechaPermiso}
                  onChange={(e) => setFechaPermiso(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2"
                />
              </div>

              {tipoPermiso === 'falta' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Fecha de término <span className="text-gray-400">(opcional, solo si son varios días)</span>
                  </label>
                  <input
                    type="date"
                    value={fechaTermino}
                    onChange={(e) => setFechaTermino(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
              )}

              {tipoPermiso === 'llegada_tarde' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Hora de llegada</label>
                  <input
                    type="time"
                    value={horaLlegada}
                    onChange={(e) => setHoraLlegada(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
              )}

              {tipoPermiso === 'cambio_descanso' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nueva fecha de descanso</label>
                  <input
                    type="date"
                    value={nuevaFechaDescanso}
                    onChange={(e) => setNuevaFechaDescanso(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                  />
                </div>
              )}
            </div>
          </section>

          <section>
            <h2 className="text-[#284D71] font-bold mb-3">4. Motivo</h2>
            <p className="text-xs text-gray-500 mb-2">
              Sé específico: menciona el trámite, la persona, el lugar o la institución. Evita respuestas
              genéricas. Ejemplos: cita médica, trámite en el INE, boda, mudanza, trámite escolar de un hijo.
            </p>
            <textarea
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={3}
              placeholder="Cuéntanos tu motivo con detalle..."
              className="w-full border border-gray-300 rounded-lg px-3 py-2"
            />
          </section>

          <section>
            <h2 className="text-[#284D71] font-bold mb-3">5. Coordinación con el equipo</h2>
            <p className="text-xs text-gray-500 mb-2">
              Si eres de oficina: quién cubre tus pendientes. Si eres operador: a quién avisaste o si sabes de
              alguien más pidiendo el mismo día o turno.
            </p>
            <input
              type="text"
              value={coordinacionCon}
              onChange={(e) => setCoordinacionCon(e.target.value)}
              placeholder="¿Con quién coordinaste este día/turno?"
              className="w-full border border-gray-300 rounded-lg px-3 py-2"
            />
          </section>

          <section>
            <h2 className="text-[#284D71] font-bold mb-3">Firma y autorización</h2>
            <label className="flex items-start gap-2 mb-3 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={aceptaConsentimiento}
                onChange={(e) => setAceptaConsentimiento(e.target.checked)}
                className="mt-1"
              />
              <span>He leído y estoy de acuerdo con la información capturada en esta solicitud, y firmo de conformidad.</span>
            </label>

            <div className="border border-gray-300 rounded-lg overflow-hidden">
              <canvas
                ref={canvasRef}
                width={600}
                height={180}
                className="w-full bg-white touch-none cursor-crosshair"
                onMouseDown={iniciarFirma}
                onMouseMove={dibujarFirma}
                onMouseUp={terminarFirma}
                onMouseLeave={terminarFirma}
                onTouchStart={iniciarFirma}
                onTouchMove={dibujarFirma}
                onTouchEnd={terminarFirma}
              />
            </div>
            <button
              type="button"
              onClick={limpiarFirma}
              className="mt-2 text-sm text-[#D9272D] font-medium"
            >
              Limpiar firma
            </button>
          </section>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={enviarSolicitud}
            disabled={enviando}
            className="w-full bg-[#D9272D] text-white font-bold py-3 rounded-lg disabled:opacity-50"
          >
            {enviando ? 'Enviando...' : 'Enviar solicitud'}
          </button>
        </div>
      </div>
    </div>
  );
}
EOF

echo "✔ Creado src/app/solicitud-permiso/page.tsx"

# ------------------------------------------------------------
# 2) BANDEJA DE APROBACIÓN: src/app/solicitudes/page.tsx
# ------------------------------------------------------------
cat > src/app/solicitudes/page.tsx << 'EOF'
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';

const supabase = createClient();

type TipoPermiso = 'dia_descanso' | 'falta' | 'llegada_tarde' | 'cambio_descanso';
type Estado = 'pendiente' | 'aprobado' | 'rechazado';

const TIPO_PERMISO_LABEL: Record<TipoPermiso, string> = {
  dia_descanso: 'Día de descanso',
  falta: 'Falta',
  llegada_tarde: 'Llegada tarde',
  cambio_descanso: 'Cambio de descanso',
};

interface Solicitud {
  id: string;
  tipo_persona: 'operador' | 'oficina';
  operador_id: string | null;
  persona_oficina: string | null;
  correo: string | null;
  turno_habitual: string | null;
  tipo_permiso: TipoPermiso;
  fecha_permiso: string | null;
  fecha_termino: string | null;
  hora_llegada: string | null;
  nueva_fecha_descanso: string | null;
  motivo: string;
  coordinacion_con: string | null;
  firma_imagen: string | null;
  firma_hash: string | null;
  estado: Estado;
  comentario_revision: string | null;
  revisado_por: string | null;
  revisado_en: string | null;
  reflejado_asignacion: boolean;
  created_at: string;
}

interface Operador {
  id: string;
  nombre: string;
}

function formatFecha(fecha: string | null) {
  if (!fecha) return '—';
  const [y, m, d] = fecha.split('-');
  return `${d}/${m}/${y}`;
}

function formatFechaHora(fechaIso: string | null) {
  if (!fechaIso) return '—';
  return new Date(fechaIso).toLocaleString('es-MX', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export default function SolicitudesPage() {
  const router = useRouter();
  const [autorizado, setAutorizado] = useState<boolean | null>(null);
  const [revisorNombre, setRevisorNombre] = useState('');
  const [cargando, setCargando] = useState(true);
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [operadores, setOperadores] = useState<Operador[]>([]);
  const [filtro, setFiltro] = useState<Estado>('pendiente');
  const [firmaModal, setFirmaModal] = useState<string | null>(null);
  const [procesando, setProcesando] = useState<string | null>(null);
  const [comentarios, setComentarios] = useState<Record<string, string>>({});

  useEffect(() => {
    async function verificarAcceso() {
      const { data } = await supabase.auth.getUser();
      const email = data.user?.email || '';
      const mapa: Record<string, string> = {
        'zeus@turiticket.com': 'ZEUS',
        'juan@turiticket.com': 'LIC.JUAN',
        'ama@turiticket.com': 'AMA',
      };
      if (mapa[email]) {
        setRevisorNombre(mapa[email]);
        setAutorizado(true);
        cargarDatos();
      } else {
        setAutorizado(false);
        router.push('/');
      }
    }
    verificarAcceso();
  }, []);

  async function cargarDatos() {
    setCargando(true);
    const [{ data: sol }, { data: ops }] = await Promise.all([
      supabase.from('solicitudes_permiso').select('*').order('created_at', { ascending: false }),
      supabase.from('operadores').select('id, nombre'),
    ]);
    setSolicitudes(sol || []);
    setOperadores(ops || []);
    setCargando(false);
  }

  function nombreDe(s: Solicitud) {
    if (s.tipo_persona === 'operador') {
      return operadores.find((o) => o.id === s.operador_id)?.nombre || 'Operador';
    }
    return s.persona_oficina || 'Oficina';
  }

  async function procesar(s: Solicitud, nuevoEstado: 'aprobado' | 'rechazado') {
    setProcesando(s.id);
    const comentario = comentarios[s.id] || '';

    const { error: updateError } = await supabase
      .from('solicitudes_permiso')
      .update({
        estado: nuevoEstado,
        comentario_revision: comentario,
        revisado_por: revisorNombre,
        revisado_en: new Date().toISOString(),
      })
      .eq('id', s.id);

    if (updateError) {
      alert('Error al actualizar la solicitud. Intenta de nuevo.');
      setProcesando(null);
      return;
    }

    if (
      nuevoEstado === 'aprobado' &&
      s.tipo_persona === 'operador' &&
      (s.tipo_permiso === 'dia_descanso' || s.tipo_permiso === 'falta') &&
      !s.reflejado_asignacion &&
      s.fecha_permiso
    ) {
      await supabase.from('asignaciones').insert({
        fecha: s.fecha_permiso,
        tipo: 'local',
        destino: s.tipo_permiso === 'dia_descanso' ? 'DESCANSO' : 'FALTA',
        operador_id: s.operador_id,
        unidad_id: null,
      });
      await supabase
        .from('solicitudes_permiso')
        .update({ reflejado_asignacion: true })
        .eq('id', s.id);
    }

    try {
      await fetch('/api/enviar-permiso', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          solicitudId: s.id,
          correo: s.correo,
          nombre: nombreDe(s),
          tipoPermiso: s.tipo_permiso,
          estado: nuevoEstado,
          comentario,
        }),
      });
    } catch (e) {
      console.error('No se pudo enviar el correo de notificación', e);
    }

    setProcesando(null);
    cargarDatos();
  }

  if (autorizado === null || cargando) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500">Cargando...</p>
      </div>
    );
  }

  if (!autorizado) return null;

  const listaFiltrada = solicitudes.filter((s) => s.estado === filtro);

  return (
    <div className="min-h-screen bg-gray-50 py-6 px-4">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold text-[#284D71] mb-1">📝 Solicitudes de Permiso</h1>
        <p className="text-gray-500 text-sm mb-4">Bandeja de revisión y autorización</p>

        <div className="flex gap-2 mb-4">
          {(['pendiente', 'aprobado', 'rechazado'] as Estado[]).map((e) => (
            <button
              key={e}
              onClick={() => setFiltro(e)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium border ${
                filtro === e ? 'bg-[#284D71] text-white border-[#284D71]' : 'border-gray-300 text-gray-600'
              }`}
            >
              {e === 'pendiente' ? 'Pendientes' : e === 'aprobado' ? 'Aprobadas' : 'Rechazadas'}
              {' '}({solicitudes.filter((s) => s.estado === e).length})
            </button>
          ))}
        </div>

        {listaFiltrada.length === 0 && (
          <p className="text-gray-400 text-sm text-center py-10">No hay solicitudes en esta categoría.</p>
        )}

        <div className="space-y-4">
          {listaFiltrada.map((s) => (
            <div key={s.id} className="bg-white rounded-xl shadow p-5 border-l-4 border-[#284D71]">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <p className="font-mono text-xs text-gray-400">FOLIO {s.id.slice(0, 8).toUpperCase()}</p>
                  <p className="font-bold text-gray-800">{nombreDe(s)}</p>
                  <p className="text-sm text-[#284D71] font-medium">{TIPO_PERMISO_LABEL[s.tipo_permiso]}</p>
                </div>
                <span className="text-xs text-gray-400">{formatFechaHora(s.created_at)}</span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-sm text-gray-600 mb-3">
                <p><span className="text-gray-400">Área:</span> {s.tipo_persona === 'operador' ? 'Operadores' : 'Oficina'}</p>
                <p><span className="text-gray-400">Turno habitual:</span> {s.turno_habitual || '—'}</p>
                {s.tipo_permiso !== 'llegada_tarde' && (
                  <p><span className="text-gray-400">Fecha:</span> {formatFecha(s.fecha_permiso)}</p>
                )}
                {s.tipo_permiso === 'falta' && s.fecha_termino && (
                  <p><span className="text-gray-400">Termina:</span> {formatFecha(s.fecha_termino)}</p>
                )}
                {s.tipo_permiso === 'llegada_tarde' && (
                  <>
                    <p><span className="text-gray-400">Día:</span> {formatFecha(s.fecha_permiso)}</p>
                    <p><span className="text-gray-400">Hora de llegada:</span> {s.hora_llegada || '—'}</p>
                  </>
                )}
                {s.tipo_permiso === 'cambio_descanso' && (
                  <p><span className="text-gray-400">Nueva fecha:</span> {formatFecha(s.nueva_fecha_descanso)}</p>
                )}
                <p className="col-span-2"><span className="text-gray-400">Coordinó con:</span> {s.coordinacion_con || '—'}</p>
              </div>

              <p className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3 mb-3">{s.motivo}</p>

              <div className="flex items-center gap-3 mb-3">
                <button
                  onClick={() => setFirmaModal(s.firma_imagen)}
                  className="text-sm text-[#284D71] font-medium underline"
                >
                  Ver firma
                </button>
              </div>

              {s.estado === 'pendiente' ? (
                <div className="space-y-2">
                  <textarea
                    placeholder="Comentario (opcional)"
                    value={comentarios[s.id] || ''}
                    onChange={(e) => setComentarios({ ...comentarios, [s.id]: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                    rows={2}
                  />
                  <div className="flex gap-2">
                    <button
                      disabled={procesando === s.id}
                      onClick={() => procesar(s, 'aprobado')}
                      className="flex-1 bg-green-600 text-white font-medium py-2 rounded-lg disabled:opacity-50"
                    >
                      Aprobar
                    </button>
                    <button
                      disabled={procesando === s.id}
                      onClick={() => procesar(s, 'rechazado')}
                      className="flex-1 bg-[#D9272D] text-white font-medium py-2 rounded-lg disabled:opacity-50"
                    >
                      Rechazar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-gray-500 border-t pt-2">
                  <p>
                    {s.estado === 'aprobado' ? '✅ Aprobado' : '❌ Rechazado'} por {s.revisado_por} el {formatFechaHora(s.revisado_en)}
                  </p>
                  {s.comentario_revision && <p className="mt-1 italic">"{s.comentario_revision}"</p>}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {firmaModal && (
        <div
          className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50"
          onClick={() => setFirmaModal(null)}
        >
          <div className="bg-white rounded-xl p-4 max-w-md w-full" onClick={(e) => e.stopPropagation()}>
            <p className="text-sm text-gray-500 mb-2">Firma del solicitante</p>
            <img src={firmaModal} alt="Firma" className="w-full border border-gray-200 rounded-lg bg-white" />
            <button
              onClick={() => setFirmaModal(null)}
              className="mt-3 w-full bg-gray-100 text-gray-600 py-2 rounded-lg text-sm"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
EOF

echo "✔ Creado src/app/solicitudes/page.tsx"

# ------------------------------------------------------------
# 3) API DE CORREO: src/app/api/enviar-permiso/route.ts
# ------------------------------------------------------------
cat > src/app/api/enviar-permiso/route.ts << 'EOF'
import { NextRequest, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';

export async function POST(req: NextRequest) {
  try {
    const { correo, nombre, tipoPermiso, estado, comentario } = await req.json();

    if (!correo) {
      return NextResponse.json({ ok: false, motivo: 'sin_correo' });
    }

    const TIPO_LABEL: Record<string, string> = {
      dia_descanso: 'Día de descanso',
      falta: 'Falta',
      llegada_tarde: 'Llegada tarde',
      cambio_descanso: 'Cambio de descanso',
    };

    const aprobado = estado === 'aprobado';
    const asunto = aprobado
      ? 'Tu solicitud de permiso fue autorizada'
      : 'Tu solicitud de permiso fue rechazada';

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto;">
        <div style="background:#284D71; padding:16px; border-radius:8px 8px 0 0;">
          <p style="color:white; margin:0; font-size:12px; letter-spacing:0.05em;">TURITICKET</p>
          <h2 style="color:white; margin:4px 0 0;">Solicitud de Permiso</h2>
        </div>
        <div style="border:1px solid #eee; padding:20px; border-radius:0 0 8px 8px;">
          <p>Hola ${nombre},</p>
          <p>Tu solicitud de <strong>${TIPO_LABEL[tipoPermiso] || tipoPermiso}</strong> fue
          <strong style="color:${aprobado ? '#16a34a' : '#D9272D'};">${aprobado ? 'AUTORIZADA' : 'RECHAZADA'}</strong>.</p>
          ${comentario ? `<p><em>Comentario de tu coordinador:</em><br/>${comentario}</p>` : ''}
          <p style="color:#888; font-size:13px; margin-top:24px;">Turiticket Operaciones</p>
        </div>
      </div>
    `;

    await transporter.sendMail({
      from: `"Turiticket" <${process.env.GMAIL_USER}>`,
      to: correo,
      subject: asunto,
      html,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Error enviando correo de permiso:', err);
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 });
  }
}
EOF

echo "✔ Creado src/app/api/enviar-permiso/route.ts"

echo ""
echo "=========================================="
echo " Listo. Se instalaron los 3 archivos."
echo "=========================================="
echo ""
echo "Siguiente paso: corre estos comandos DE UNO EN UNO"
echo "(cada uno, Enter, espera que termine, y sigue con el siguiente):"
echo ""
echo "  git add src/app/solicitud-permiso/page.tsx src/app/solicitudes/page.tsx src/app/api/enviar-permiso/route.ts"
echo "  git commit -m \"Instalar modulo digital de Solicitudes de Permiso\""
echo "  git push"
echo ""
