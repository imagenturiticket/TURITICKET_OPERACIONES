-- ==========================================================
-- Bitácora / Kilómetros: tabla de servicios por unidad (Zeus, 31 dic 2026)
-- Igual que la hoja "Kms" de Bitácoras unidades: último servicio,
-- km del servicio, fecha e intervalo de cada unidad. Se edita
-- desde la app (clic en la casilla).
-- Correr completo en Supabase > SQL Editor
-- ==========================================================
create table if not exists servicios_unidad (
  unidad_id uuid primary key references unidades(id) on delete cascade,
  anio integer,
  servicio text,            -- ej. "60,000" o 'Serv. "A"'
  km_servicio integer,      -- km que marcaba la unidad en el servicio
  fecha_servicio date,
  intervalo integer not null default 10000,  -- km entre servicios
  baja boolean not null default false,       -- unidad fuera de la flotilla (se ve tachada)
  orden integer,
  actualizado timestamptz not null default now()
);
alter table servicios_unidad enable row level security;
drop policy if exists "servicios unidad todo" on servicios_unidad;
create policy "servicios unidad todo" on servicios_unidad
  for all to anon, authenticated using (true) with check (true);

-- Datos de la hoja "Kms" (31-dic-2026). Teppe no viene en la hoja: se llena desde la app.
insert into servicios_unidad (unidad_id, anio, servicio, km_servicio, fecha_servicio, intervalo, baja, orden)
select u.id, d.anio, d.servicio, d.km, d.fecha::date, d.intervalo, d.baja, d.orden
from (values
  ('Avanza 1',   2026, '60,000',     62400,  '2026-12-11', 10000, false, 1),
  ('Avanza 2',   2026, '10,000',     9952,   '2026-12-11', 10000, false, 2),
  ('Hiace 1',    2015, '350,000',    356532, '2026-05-06', 10000, true,  3),
  ('Hiace 2',    2015, '380,000',    447384, '2025-12-04', 10000, true,  4),
  ('Urvan 1',    2023, '250,000',    267656, '2026-12-01', 10000, false, 5),
  ('Urvan 2',    2024, '150,000',    176925, '2026-12-22', 10000, false, 6),
  ('Sprinter 1', 2019, 'Serv. "A"',  173575, '2026-10-14', 25000, false, 7),
  ('Sprinter 2', 2022, 'Serv. "B"',  97950,  '2026-03-22', 25000, false, 8),
  ('Sprinter 3', 2023, 'Serv. "B"',  108155, '2026-03-23', 25000, false, 9)
) as d(nombre, anio, servicio, km, fecha, intervalo, baja, orden)
join unidades u on u.nombre = d.nombre
on conflict (unidad_id) do nothing;

-- Kilometraje: la hoja tiene lecturas más nuevas que la app en estas unidades
insert into kilometraje_unidades (unidad_id, kilometraje, fecha, notas)
select u.id, d.km, d.fecha::date, 'De la hoja Bitácoras unidades'
from (values
  ('Avanza 1',   66307,  '2026-12-28'),
  ('Avanza 2',   11698,  '2026-12-28'),
  ('Hiace 1',    359161, '2026-10-31'),
  ('Hiace 2',    447501, '2026-04-08'),
  ('Sprinter 3', 111298, '2026-12-28')
) as d(nombre, km, fecha)
join unidades u on u.nombre = d.nombre
where not exists (select 1 from kilometraje_unidades k where k.unidad_id = u.id and k.kilometraje = d.km);
