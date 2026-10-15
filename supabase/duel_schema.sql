-- Esquema del Duelo Online de IronTrack (ya aplicado en el proyecto Supabase "IronTrack").
-- Se guarda aquí como referencia / para recrearlo en otro proyecto (SQL Editor de Supabase).

create table public.duel_rooms (
  code text primary key,
  mode text not null default 'tonnage' check (mode in ('tonnage','reps','freestyle')),
  target_exercise text not null default '',
  created_at timestamptz not null default now()
);

create table public.duel_participants (
  room_code text not null references public.duel_rooms(code) on delete cascade,
  user_id text not null,
  name text not null default 'Atleta',
  avatar text not null default '💪',
  total_volume_kg integer not null default 0,
  total_reps integer not null default 0,
  total_sets integer not null default 0,
  is_resting boolean not null default false,
  rest_timer integer not null default 0,
  is_finished boolean not null default false,
  last_activity timestamptz not null default now(),
  recent_sets jsonb not null default '[]'::jsonb,
  joined_at timestamptz not null default now(),
  primary key (room_code, user_id)
);

create table public.duel_logs (
  id bigint generated always as identity primary key,
  room_code text not null references public.duel_rooms(code) on delete cascade,
  user_id text not null,
  user_name text not null,
  type text not null check (type in ('set','reaction','join','finish')),
  message text not null,
  emoji text,
  created_at timestamptz not null default now()
);
create index duel_logs_room_created_idx on public.duel_logs (room_code, created_at desc);

-- Lectura pública; escritura SOLO a través de las funciones duel_* de abajo
alter table public.duel_rooms enable row level security;
alter table public.duel_participants enable row level security;
alter table public.duel_logs enable row level security;
create policy "Leer salas" on public.duel_rooms for select to anon, authenticated using (true);
create policy "Leer participantes" on public.duel_participants for select to anon, authenticated using (true);
create policy "Leer actividad" on public.duel_logs for select to anon, authenticated using (true);

alter publication supabase_realtime add table public.duel_participants, public.duel_logs;
-- Funciones (copia exacta de las aplicadas):

create or replace function public.duel_check_user(p_user_id text)
returns void language plpgsql immutable set search_path = '' as $$
begin
  if p_user_id is null or length(p_user_id) < 3 or length(p_user_id) > 64 then
    raise exception 'Usuario no válido';
  end if;
end $$;

create or replace function public.duel_create_room(p_mode text default 'tonnage', p_target_exercise text default '')
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_prefixes text[] := array['IRON','GYM','BEAST','DUEL','LIFT'];
  v_code text;
  v_mode text := coalesce(nullif(p_mode, ''), 'tonnage');
begin
  if v_mode not in ('tonnage','reps','freestyle') then v_mode := 'tonnage'; end if;
  for i in 1..30 loop
    v_code := v_prefixes[1 + floor(random() * 5)::int] || '-' || (100 + floor(random() * 900)::int)::text;
    insert into public.duel_rooms (code, mode, target_exercise)
      values (v_code, v_mode, left(coalesce(p_target_exercise, ''), 80))
      on conflict (code) do nothing;
    if found then return v_code; end if;
  end loop;
  raise exception 'No se pudo generar un código de sala libre';
end $$;

create or replace function public.duel_join_room(p_code text, p_user_id text, p_name text, p_avatar text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(trim(p_code));
  v_name text := left(coalesce(nullif(trim(p_name), ''), 'Atleta'), 40);
  v_avatar text := left(coalesce(nullif(p_avatar, ''), '💪'), 16);
begin
  perform public.duel_check_user(p_user_id);
  if not exists (select 1 from public.duel_rooms where code = v_code) then
    return false;
  end if;
  if exists (select 1 from public.duel_participants where room_code = v_code and user_id = p_user_id) then
    update public.duel_participants set name = v_name, avatar = v_avatar
      where room_code = v_code and user_id = p_user_id;
  else
    insert into public.duel_participants (room_code, user_id, name, avatar)
      values (v_code, p_user_id, v_name, v_avatar);
    insert into public.duel_logs (room_code, user_id, user_name, type, message)
      values (v_code, p_user_id, v_name, 'join', 'se ha unido al duelo');
  end if;
  return true;
end $$;

create or replace function public.duel_log_set(p_code text, p_user_id text, p_exercise_name text, p_weight numeric, p_reps integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(trim(p_code));
  v_weight numeric := greatest(0, least(coalesce(p_weight, 0), 2000));
  v_reps integer := greatest(0, least(coalesce(p_reps, 0), 1000));
  v_volume integer;
  v_exercise text := left(coalesce(nullif(trim(p_exercise_name), ''), 'Ejercicio'), 80);
  v_name text;
begin
  perform public.duel_check_user(p_user_id);
  v_volume := round(v_weight * v_reps)::int;
  update public.duel_participants set
    total_volume_kg = total_volume_kg + v_volume,
    total_reps = total_reps + v_reps,
    total_sets = total_sets + 1,
    last_activity = now(),
    is_resting = true,
    rest_timer = 90,
    recent_sets = jsonb_path_query_array(
      jsonb_build_array(jsonb_build_object(
        'id', 'set_' || (extract(epoch from clock_timestamp()) * 1000)::bigint::text,
        'exerciseName', v_exercise,
        'weight', v_weight,
        'reps', v_reps,
        'volumeKg', v_volume,
        'timestamp', (extract(epoch from now()) * 1000)::bigint
      )) || recent_sets,
      '$[0 to 14]')
  where room_code = v_code and user_id = p_user_id
  returning name into v_name;
  if v_name is null then return; end if;
  insert into public.duel_logs (room_code, user_id, user_name, type, message)
    values (v_code, p_user_id, v_name, 'set',
      'levantó ' || trim_scale(v_weight)::text || ' kg × ' || v_reps || ' reps (+' || v_volume || ' kg)');
end $$;

create or replace function public.duel_set_resting(p_code text, p_user_id text, p_is_resting boolean, p_rest_timer integer default 0)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.duel_check_user(p_user_id);
  update public.duel_participants
    set is_resting = coalesce(p_is_resting, false),
        rest_timer = greatest(0, least(coalesce(p_rest_timer, 0), 3600))
    where room_code = upper(trim(p_code)) and user_id = p_user_id;
end $$;

create or replace function public.duel_send_reaction(p_code text, p_user_id text, p_emoji text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(trim(p_code));
  v_name text;
begin
  perform public.duel_check_user(p_user_id);
  select name into v_name from public.duel_participants where room_code = v_code and user_id = p_user_id;
  if v_name is null then return; end if;
  insert into public.duel_logs (room_code, user_id, user_name, type, message, emoji)
    values (v_code, p_user_id, v_name, 'reaction', 'mandó una reacción', left(coalesce(nullif(p_emoji, ''), '🔥'), 16));
end $$;

create or replace function public.duel_finish(p_code text, p_user_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(trim(p_code));
  v_name text;
  v_volume integer;
begin
  perform public.duel_check_user(p_user_id);
  update public.duel_participants set is_finished = true, is_resting = false
    where room_code = v_code and user_id = p_user_id
    returning name, total_volume_kg into v_name, v_volume;
  if v_name is null then return; end if;
  insert into public.duel_logs (room_code, user_id, user_name, type, message)
    values (v_code, p_user_id, v_name, 'finish',
      'ha finalizado su entrenamiento con ' || replace(to_char(v_volume, 'FM999,999,999,990'), ',', '.') || ' kg levantados 🏆');
end $$;

create or replace function public.duel_reset(p_code text, p_user_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(trim(p_code));
  v_name text;
begin
  perform public.duel_check_user(p_user_id);
  select name into v_name from public.duel_participants where room_code = v_code and user_id = p_user_id;
  if v_name is null then return; end if;
  update public.duel_participants set
    total_volume_kg = 0, total_reps = 0, total_sets = 0,
    is_resting = false, rest_timer = 0, is_finished = false, recent_sets = '[]'::jsonb
  where room_code = v_code;
  insert into public.duel_logs (room_code, user_id, user_name, type, message)
    values (v_code, p_user_id, v_name, 'join', 'reinició el marcador del duelo');
end $$;

grant execute on function
  public.duel_create_room(text, text),
  public.duel_join_room(text, text, text, text),
  public.duel_log_set(text, text, text, numeric, integer),
  public.duel_set_resting(text, text, boolean, integer),
  public.duel_send_reaction(text, text, text),
  public.duel_finish(text, text),
  public.duel_reset(text, text)
to anon, authenticated;
