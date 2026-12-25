// ============================================================
// Borra las fotos de revisiones con más de 75 días.
// Las de revisiones con reporte (todo_bien = false) se quedan siempre.
// Lo usa la tarea programada de las 10 pm:
//   const l = await import('/limpieza-fotos.js?v=' + Date.now()); await l.limpiar()
// ============================================================
const U = 'https://iyxhxlelpvsbasbcdxtb.supabase.co'
const K = 'sb_publishable_babADgwcweSzJDLcRTf-_g_5Piwwicc'
const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' }

export async function limpiar() {
  let borradas = 0
  for (let vuelta = 0; vuelta < 10; vuelta++) {
    const r = await fetch(U + '/rest/v1/rpc/fotos_vencidas', { method: 'POST', headers: H, body: JSON.stringify({ dias: 75 }) })
    if (!r.ok) throw new Error('fotos_vencidas: ' + r.status + ' ' + (await r.text()))
    const nombres = (await r.json()).map(x => x.nombre)
    if (!nombres.length) break
    const d = await fetch(U + '/storage/v1/object/revisiones', { method: 'DELETE', headers: H, body: JSON.stringify({ prefixes: nombres }) })
    if (!d.ok) throw new Error('borrar: ' + d.status + ' ' + (await d.text()))
    const hechos = await d.json()
    borradas += Array.isArray(hechos) ? hechos.length : 0
    if (!Array.isArray(hechos) || hechos.length < nombres.length) break   // no se pudo borrar todo: no insistir
  }
  return { borradas }
}
