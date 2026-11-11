-- Partidas guardadas en la nube: una por usuario.
-- Ejecutar en Supabase: SQL Editor -> New query -> pegar y "Run".

create table if not exists public.saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Seguridad: cada usuario sólo puede ver y modificar SU partida.
alter table public.saves enable row level security;

drop policy if exists "leer mi partida" on public.saves;
create policy "leer mi partida" on public.saves
  for select using (auth.uid() = user_id);

drop policy if exists "crear mi partida" on public.saves;
create policy "crear mi partida" on public.saves
  for insert with check (auth.uid() = user_id);

drop policy if exists "actualizar mi partida" on public.saves;
create policy "actualizar mi partida" on public.saves
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "borrar mi partida" on public.saves;
create policy "borrar mi partida" on public.saves
  for delete using (auth.uid() = user_id);
