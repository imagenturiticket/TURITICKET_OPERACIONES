-- ==========================================================
-- Tour en 2 camionetas: transbordo de pasajeros (Zeus, 29 dic 2026)
-- Una camioneta (la que "recoge") pasa por algunos pasajeros de
-- la otra y se los entrega en un hotel céntrico a cierta hora.
-- Correr completo en Supabase > SQL Editor
-- ==========================================================
create table if not exists transbordos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  fecha date not null,
  recoge_id uuid not null references asignaciones(id) on delete cascade,     -- camioneta que pasa por ellos (ej. Avanza)
  entrega_a_id uuid not null references asignaciones(id) on delete cascade,  -- camioneta donde viajan (ej. Sprinter)
  hotel text not null default '',
  hora text not null default '',
  pasajeros jsonb not null default '[]'::jsonb,   -- claves de los pasajeros del manifiesto (rsv o nombre)
  entregado_at timestamptz                          -- cuando el operador tocó "Ya entregué"
);
create unique index if not exists transbordos_par on transbordos (recoge_id, entrega_a_id);
create index if not exists transbordos_fecha on transbordos (fecha);

-- Permisos (Supabase deja prendida la seguridad por renglón en tablas nuevas)
alter table transbordos enable row level security;
drop policy if exists "transbordos todo" on transbordos;
create policy "transbordos todo" on transbordos
  for all to anon, authenticated
  using (true) with check (true);
