#!/bin/bash
# ============================================================
# Instalador: opción "Descanso en Puebla" en la Calculadora
# Turiticket Operaciones
# ============================================================
# QUÉ HACE:
#   Agrega al selector de Tipo, justo debajo de "Descanso",
#   la opción "Descanso en Puebla".
#
#   Al elegirla, SIN escribir nada:
#     - el viático se pone solo en $250
#     - queda sin bono (como Servicio local)
#     - el destino cambia solo a "DESCANSO EN PUEBLA"
#     - lleva su propio color lila en pantalla y en el PDF
#
#   Si te arrepientes y regresas a "Descanso", todo vuelve a $0.
#
# Hace cambios puntuales, NO reemplaza el archivo completo.
# Si no encuentra alguna línea, no toca nada y te avisa.
#
# CÓMO USARLO:
# 1. Mueve este archivo a la carpeta de tu proyecto
#    (la que contiene la carpeta "src").
# 2. En la terminal de VS Code, parado en esa carpeta:
#    bash instalar_descanso_puebla.sh
# ============================================================

set -e

if [ ! -f "src/app/calculadora/page.tsx" ]; then
  echo ""
  echo "ERROR: no encuentro src/app/calculadora/page.tsx aquí."
  echo "Asegúrate de que la terminal esté parada DENTRO de la"
  echo "carpeta de tu proyecto antes de correr este script."
  echo ""
  exit 1
fi

cat > .patch_dp.cjs << 'PATCH_EOF'
const fs = require('fs')
const RUTA = 'src/app/calculadora/page.tsx'

if (!fs.existsSync(RUTA)) {
  console.log('ERROR: no encuentro ' + RUTA)
  process.exit(1)
}

let s = fs.readFileSync(RUTA, 'utf8')

if (s.indexOf('descanso_puebla') !== -1) {
  console.log('   (el tipo "Descanso en Puebla" ya estaba, no se toco nada)')
  process.exit(0)
}

// Cada cambio es [descripcion, textoViejo, textoNuevo]
const cambios = []

// 1) Agregar el tipo a la lista del selector, justo despues de Descanso
cambios.push([
  'lista de tipos',
  "'jornada_8h','descanso','vacaciones'",
  "'jornada_8h','descanso','descanso_puebla','vacaciones'"
])

// 2) Etiqueta visible
cambios.push([
  'etiqueta',
  "descanso:'Descanso', vacaciones:'Vacaciones'",
  "descanso:'Descanso', descanso_puebla:'Descanso en Puebla', vacaciones:'Vacaciones'"
])

// 3) Viatico de 250
cambios.push([
  'viatico 250',
  'descanso:0, vacaciones:0, falta:0, oficina:0, otro:0 }',
  'descanso:0, descanso_puebla:250, vacaciones:0, falta:0, oficina:0, otro:0 }'
])

// 4) Sin derecho a bono
cambios.push([
  'sin bono',
  'descanso:false, vacaciones:false, falta:false, oficina:false, otro:false }',
  'descanso:false, descanso_puebla:false, vacaciones:false, falta:false, oficina:false, otro:false }'
])

// 5) Tarifa tambien por destino escrito
cambios.push([
  'tarifa por destino',
  "const VIATICOS_DESTINO: any = { 'PUEBLA': 450, 'DUERME EN PUEBLA': 250 }",
  "const VIATICOS_DESTINO: any = { 'PUEBLA': 450, 'DUERME EN PUEBLA': 250, 'DESCANSO EN PUEBLA': 250 }"
])

// 6) Color propio (lila, emparentado con el morado de Puebla)
cambios.push([
  'color nuevo',
  "  duerme:  { rgb:[234,179,8],   hex:'#eab308', label:'Duerme en Puebla' },\n}",
  "  duerme:  { rgb:[234,179,8],   hex:'#eab308', label:'Duerme en Puebla' },\n  descpue: { rgb:[167,139,250],  hex:'#a78bfa', label:'Descanso en Puebla' },\n}"
])

// 7) Que el color se asigne a este tipo
cambios.push([
  'asignacion de color',
  "  const d = (f?.destino || '').toUpperCase().trim()\n  if (d === 'DUERME EN PUEBLA') return 'duerme'",
  "  const d = (f?.destino || '').toUpperCase().trim()\n  if (d === 'DESCANSO EN PUEBLA') return 'descpue'\n  if (d === 'DUERME EN PUEBLA') return 'duerme'"
])

cambios.push([
  'asignacion de color por tipo',
  "  const t = f?.tipo_servicio\n  if (t === 'tour_foraneo' || t === 'tour_transfer') return 'tour'",
  "  const t = f?.tipo_servicio\n  if (t === 'descanso_puebla') return 'descpue'\n  if (t === 'tour_foraneo' || t === 'tour_transfer') return 'tour'"
])

// 8) Al importar del historial, reconocer el destino escrito.
//    Va ANTES del descanso normal, si no se lo comeria.
cambios.push([
  'clasificacion al importar',
  "  if (d.includes('descanso') || n.includes('descanso')) return 'descanso'",
  "  if (d.includes('descanso en puebla') || n.includes('descanso en puebla')) return 'descanso_puebla'\n  if (d.includes('descanso') || n.includes('descanso')) return 'descanso'"
])

// 9) Al elegir el tipo en el selector, poner el destino automaticamente
cambios.push([
  'destino automatico',
  "      if (campo === 'tipo_servicio') {\n        updated.pago_base = obtenerPagoBase(valor, updated.destino)",
  "      if (campo === 'tipo_servicio') {\n        // Al marcar Descanso en Puebla, se ajusta el destino para que\n        // el recibo diga claramente dónde pasó el descanso.\n        const dAct = (updated.destino || '').toUpperCase().trim()\n        if (valor === 'descanso_puebla' && (dAct === '' || dAct === 'DESCANSO')) {\n          updated.destino = 'DESCANSO EN PUEBLA'\n        }\n        if (valor === 'descanso' && dAct === 'DESCANSO EN PUEBLA') {\n          updated.destino = 'DESCANSO'\n        }\n        updated.pago_base = obtenerPagoBase(valor, updated.destino)"
])

// 10) Leyenda del PDF
cambios.push([
  'leyenda del PDF',
  "for (const k of ['tour','local','oficina','renta','puebla','duerme']) {",
  "for (const k of ['tour','local','oficina','renta','puebla','duerme','descpue']) {"
])

// 11) Leyenda en pantalla
cambios.push([
  'leyenda en pantalla',
  "{['tour','local','oficina','renta','puebla','duerme'].map(k => (",
  "{['tour','local','oficina','renta','puebla','duerme','descpue'].map(k => ("
])

// --- Verificar TODOS los anclajes antes de escribir nada ---
let fallos = 0
for (const [desc, viejo] of cambios) {
  const n = s.split(viejo).length - 1
  if (n !== 1) {
    console.log(`   NO ENCONTRADO (${n} coincidencias): ${desc}`)
    fallos++
  }
}

if (fallos > 0) {
  console.log('')
  console.log('   El archivo NO se modifico (esta intacto).')
  console.log('   Avisale a Claude que fallaron ' + fallos + ' anclajes')
  console.log('   y mandale el archivo src/app/calculadora/page.tsx')
  process.exit(1)
}

// --- Aplicar ---
for (const [desc, viejo, nuevo] of cambios) {
  // La forma con funcion evita que JS interprete los $$ del texto
  s = s.replace(viejo, () => nuevo)
  console.log('   ✔ ' + desc)
}

fs.copyFileSync(RUTA, RUTA + '.bak3')
fs.writeFileSync(RUTA, s, 'utf8')
console.log('')
console.log('   Respaldo: ' + RUTA + '.bak3')
console.log('   Archivo actualizado')
PATCH_EOF

echo "→ Aplicando cambios a la Calculadora..."
set +e
node .patch_dp.cjs
RESULTADO=$?
set -e
rm -f .patch_dp.cjs

if [ $RESULTADO -ne 0 ]; then
  echo ""
  echo "No se aplicó nada. Revisa el mensaje de arriba."
  exit 1
fi

echo ""
echo "=========================================="
echo " Listo."
echo "=========================================="
echo ""
echo "Siguiente paso: corre estos comandos DE UNO EN UNO"
echo ""
echo "  git add src/app/calculadora/page.tsx"
echo "  git commit -m \"Agregar opcion Descanso en Puebla a la calculadora\""
echo "  git push"
echo ""
