-- Reportes de problemas e ideas que mandan los jugadores desde Ajustes.
-- Ejecutar en Supabase: SQL Editor -> New query -> pegar y "Run".
-- Los ves en Table Editor -> reports. Los jugadores sólo pueden ENVIAR (no leen los de nadie).

create table if not exists public.reports (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('bug', 'idea', 'other')),
  message text not null check (char_length(message) between 3 and 2000),
  context jsonb not null default '{}',   -- pantalla, temporada, navegador, versión
  created_at timestamptz not null default now()
);

alter table public.reports enable row level security;

-- cualquiera puede mandar uno (con cuenta queda a su nombre; sin cuenta, anónimo)
drop policy if exists "enviar reporte" on public.reports;
create policy "enviar reporte" on public.reports
  for insert with check (user_id is null or auth.uid() = user_id);
-- (sin política de lectura: nadie los lee desde el juego; vos los ves en el panel de Supabase)
