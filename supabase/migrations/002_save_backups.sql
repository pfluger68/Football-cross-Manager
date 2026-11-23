-- Copias de seguridad de la partida: una por día (el juego guarda las últimas 3 de cada usuario).
-- Ejecutar en Supabase: SQL Editor -> New query -> pegar y "Run".
-- (Si no se ejecuta, el juego igual funciona: guarda las copias sólo en el dispositivo.)

create table if not exists public.save_backups (
  user_id uuid not null references auth.users (id) on delete cascade,
  day text not null,                  -- fecha de la copia (AAAA-MM-DD)
  meta jsonb not null default '{}',   -- resumen para mostrar (temporada, día, plata)
  data text not null,                 -- la partida comprimida
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- Seguridad: cada usuario sólo puede ver y modificar SUS copias.
alter table public.save_backups enable row level security;

drop policy if exists "leer mis copias" on public.save_backups;
create policy "leer mis copias" on public.save_backups
  for select using (auth.uid() = user_id);

drop policy if exists "crear mis copias" on public.save_backups;
create policy "crear mis copias" on public.save_backups
  for insert with check (auth.uid() = user_id);

drop policy if exists "actualizar mis copias" on public.save_backups;
create policy "actualizar mis copias" on public.save_backups
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "borrar mis copias" on public.save_backups;
create policy "borrar mis copias" on public.save_backups
  for delete using (auth.uid() = user_id);
