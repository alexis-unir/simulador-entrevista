-- Simulador Rosario · esquema inicial
-- El backend usa la service role key desde el servidor, así que RLS queda activado
-- sin políticas: nadie con la anon key puede leer ni escribir nada.

create extension if not exists pgcrypto;

create table groups (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique check (code = upper(code)),
  name               text not null,
  interview_minutes  int  not null default 15 check (interview_minutes > 0),
  max_turns          int  not null default 25 check (max_turns > 0),
  active             boolean not null default true,
  expires_at         timestamptz,
  created_at         timestamptz not null default now()
);

create table participants (
  id            uuid primary key default gen_random_uuid(),
  group_id      uuid not null references groups(id) on delete cascade,
  display_name  text not null check (char_length(display_name) between 1 and 40),
  created_at    timestamptz not null default now()
);
create index participants_group_idx on participants(group_id);

create table interviews (
  id                uuid primary key default gen_random_uuid(),
  participant_id    uuid not null references participants(id) on delete cascade,
  status            text not null default 'in_progress'
                      check (status in ('in_progress', 'finished', 'abandoned')),
  opening           text,
  max_layer         smallint check (max_layer between 1 and 3),
  started_at        timestamptz not null default now(),
  finished_at       timestamptz,
  -- Candado de turno: mientras sea futuro, hay un turno procesándose.
  locked_until      timestamptz
);
create index interviews_participant_idx on interviews(participant_id, started_at desc);

create table turns (
  id               uuid primary key default gen_random_uuid(),
  interview_id     uuid not null references interviews(id) on delete cascade,
  idx              int  not null check (idx >= 1),
  student_message  text not null,
  is_silence       boolean not null default false,
  rosario_reply    text not null,
  analysis         jsonb not null,
  created_at       timestamptz not null default now(),
  unique (interview_id, idx)
);

create table feedbacks (
  interview_id  uuid primary key references interviews(id) on delete cascade,
  data          jsonb not null,
  created_at    timestamptz not null default now()
);

create table rate_hits (
  id          bigint generated always as identity primary key,
  key         text not null,
  created_at  timestamptz not null default now()
);
create index rate_hits_key_idx on rate_hits(key, created_at desc);

alter table groups       enable row level security;
alter table participants enable row level security;
alter table interviews   enable row level security;
alter table turns        enable row level security;
alter table feedbacks    enable row level security;
alter table rate_hits    enable row level security;

-- Candado de turno atómico: devuelve true si lo tomó.
create or replace function acquire_turn_lock(p_interview uuid, p_ttl_seconds int)
returns boolean
language plpgsql
as $$
declare
  taken int;
begin
  update interviews
     set locked_until = now() + make_interval(secs => p_ttl_seconds)
   where id = p_interview
     and status = 'in_progress'
     and (locked_until is null or locked_until < now());
  get diagnostics taken = row_count;
  return taken = 1;
end;
$$;

-- Límite de peticiones por ventana deslizante. Devuelve segundos de espera (0 = permitido).
create or replace function hit_rate_limit(p_key text, p_window_seconds int, p_max int)
returns int
language plpgsql
as $$
declare
  hits int;
  oldest timestamptz;
begin
  delete from rate_hits where created_at < now() - interval '1 hour';

  select count(*), min(created_at) into hits, oldest
    from rate_hits
   where key = p_key
     and created_at > now() - make_interval(secs => p_window_seconds);

  if hits >= p_max then
    return greatest(1, ceil(extract(epoch from (oldest + make_interval(secs => p_window_seconds) - now())))::int);
  end if;

  insert into rate_hits(key) values (p_key);
  return 0;
end;
$$;

revoke all on function acquire_turn_lock(uuid, int) from public, anon, authenticated;
revoke all on function hit_rate_limit(text, int, int) from public, anon, authenticated;
