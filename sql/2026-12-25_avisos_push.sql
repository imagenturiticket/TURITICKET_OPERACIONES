-- ============================================================
-- Notificaciones de la app de Operaciones (Zeus, 25 dic 2026)
-- Guarda los celulares/computadoras que activaron los avisos.
-- Correr completo en Supabase > SQL Editor
-- ============================================================
create table if not exists push_suscripciones (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  usuario text,
  dispositivo text
);
alter table push_suscripciones disable row level security;
