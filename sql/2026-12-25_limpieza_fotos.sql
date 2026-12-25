-- ============================================================
-- Limpieza de fotos de revisiones (Zeus, 25 dic 2026)
-- - Fotos normales: se borran a los 75 días.
-- - Fotos y audios de revisiones donde el operador reportó algo
--   (todo_bien = false): NO se borran nunca.
-- - Los PDFs de manifiestos no se tocan.
-- Correr completo en Supabase > SQL Editor
-- ============================================================

-- Lista de archivos vencidos (máx. 500 por vuelta)
create or replace function public.fotos_vencidas(dias int default 75)
returns table(nombre text)
language sql security definer
set search_path = public, storage
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'revisiones'
    and o.created_at < now() - make_interval(days => greatest(dias, 75))
    and o.name not like 'manifiestos/%'
    and not exists (
      select 1 from public.revisiones_unidad r
      where r.todo_bien = false
        and (r.fotos::text like '%"' || o.name || '"%' or r.audio = o.name)
    )
  order by o.created_at
  limit 500;
$$;
grant execute on function public.fotos_vencidas(int) to anon, authenticated;

-- Permiso para borrar SOLO lo vencido y sin reporte (nada más se puede borrar)
drop policy if exists "revisiones borrar vencidas" on storage.objects;
create policy "revisiones borrar vencidas" on storage.objects
  for delete to anon, authenticated
  using (
    bucket_id = 'revisiones'
    and created_at < now() - interval '75 days'
    and name not like 'manifiestos/%'
    and not exists (
      select 1 from public.revisiones_unidad r
      where r.todo_bien = false
        and (r.fotos::text like '%"' || name || '"%' or r.audio = name)
    )
  );
