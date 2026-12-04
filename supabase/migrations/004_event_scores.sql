-- Puntajes de los eventos semanales (para los rankings de amigos y global).
-- Ejecutar en Supabase: SQL Editor -> New query -> pegar y "Run".
-- Cada jugador sube SU puntaje de la semana; todos pueden ver la tabla (nombre del club,
-- del mánager y los puntos: nada privado).

create table if not exists public.event_scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  season int not null,          -- temporada de eventos (0 = la que empieza el 28/12/2026)
  week int not null check (week between 0 and 3),
  event text not null check (event in ('cup', 'prode', 'scout', 'goals')),
  points int not null check (points between 0 and 1500),
  club text not null check (char_length(club) <= 40),
  manager text not null check (char_length(manager) <= 30),
  updated_at timestamptz not null default now(),
  primary key (user_id, season, week)
);

create index if not exists event_scores_rank on public.event_scores (season, week, points desc);

alter table public.event_scores enable row level security;

drop policy if exists "ver rankings" on public.event_scores;
create policy "ver rankings" on public.event_scores for select using (true);

drop policy if exists "subir mi puntaje" on public.event_scores;
create policy "subir mi puntaje" on public.event_scores for insert with check (auth.uid() = user_id);

drop policy if exists "actualizar mi puntaje" on public.event_scores;
create policy "actualizar mi puntaje" on public.event_scores for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
