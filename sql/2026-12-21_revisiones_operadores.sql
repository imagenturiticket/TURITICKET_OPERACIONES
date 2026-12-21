-- ============================================================
-- App de operadores: acceso con PIN y revisión de la unidad
-- Correr completo en Supabase > SQL Editor
-- ============================================================

-- 1) PIN de cada operador (se guarda cifrado, nunca el número tal cual)
alter table operadores add column if not exists pin_hash text;

-- 2) Revisiones de salida y de regreso
create table if not exists revisiones_unidad (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  fecha date not null,
  momento text not null check (momento in ('salida', 'regreso')),
  operador_id uuid references operadores(id),
  unidad_id uuid references unidades(id),
  asignacion_id uuid references asignaciones(id) on delete set null,
  fotos jsonb not null default '{}'::jsonb,   -- { frente, trasera, chofer, copiloto, interior }: ruta en Storage
  aceite text,                                 -- bien | bajo | muy_bajo
  anticongelante text,
  gasolina text,                               -- 1/4 | 1/2 | 3/4 | lleno
  kilometraje integer,
  todo_bien boolean,
  audio text,                                  -- nota de voz si algo está mal
  nota text,
  omitida boolean not null default false,      -- usó "No pude hacer la revisión"
  motivo_omision text
);
create index if not exists revisiones_unidad_fecha on revisiones_unidad (fecha);
create index if not exists revisiones_unidad_unidad on revisiones_unidad (unidad_id, created_at desc);
alter table revisiones_unidad disable row level security;

-- 3) Carpeta para fotos y audios (Supabase Storage)
insert into storage.buckets (id, name, public)
values ('revisiones', 'revisiones', true)
on conflict (id) do nothing;

drop policy if exists "revisiones subir" on storage.objects;
create policy "revisiones subir" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'revisiones');

drop policy if exists "revisiones ver" on storage.objects;
create policy "revisiones ver" on storage.objects
  for select to anon, authenticated using (bucket_id = 'revisiones');

drop policy if exists "revisiones reemplazar" on storage.objects;
create policy "revisiones reemplazar" on storage.objects
  for update to anon, authenticated using (bucket_id = 'revisiones');

-- 4) Manifiestos de pasajeros (se suben en PDF desde Operaciones)
create table if not exists manifiestos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  asignacion_id uuid references asignaciones(id) on delete cascade,
  fecha date,
  tour text,
  unidad_texto text,
  operador_texto text,
  pasajeros jsonb not null default '[]'::jsonb,  -- [{ nombre, hotel, telefono, pickup, pax, saldo }]
  archivo text                                   -- PDF original en Storage
);
create unique index if not exists manifiestos_asignacion on manifiestos (asignacion_id);
alter table manifiestos disable row level security;

-- 5) Operador de PRUEBA para Zeus (PIN 2026). Para quitarlo después:
--    en Revisiones > Accesos, "Quitar acceso", o desactivarlo.
insert into operadores (id, nombre, activo, pin_hash)
values ('1ac16d04-8718-4da8-9031-48988858bd96', 'Zeus (prueba)', true,
        '6b23bff937a9bda37aa1807b2d3e546b0cfce3ef26ba40ae6eb072e89046ff21')
on conflict (id) do nothing;
