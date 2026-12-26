-- ==========================================================
-- Permisos para la tabla de avisos (Zeus, 25 dic 2026)
-- Supabase dejó prendida la seguridad por renglón (RLS) en
-- push_suscripciones; esto permite que la app guarde, lea y
-- borre las suscripciones de avisos.
-- Correr completo en Supabase > SQL Editor
-- ==========================================================
drop policy if exists "avisos todo" on push_suscripciones;
create policy "avisos todo" on push_suscripciones
  for all to anon, authenticated
  using (true) with check (true);
