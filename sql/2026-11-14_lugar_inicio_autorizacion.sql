-- Columnas nuevas para Asignaciones (14 nov 2026)
-- lugar_inicio: hotel / lugar donde se recoge al primer cliente
-- autorizacion: queda registrado cuando se autoriza a un operador que no se recomendaba
--               (por ejemplo, ayer terminó una renta de madrugada)
alter table public.asignaciones add column if not exists lugar_inicio text;
alter table public.asignaciones add column if not exists autorizacion text;
