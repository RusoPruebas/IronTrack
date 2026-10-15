-- IronTrack · Cuentas, amigos, copia en la nube y actividad
-- Todas las tablas tienen RLS activado y SIN políticas: nadie puede leerlas directamente.
-- La app solo accede mediante las funciones (RPC) de abajo, que comprueban la sesión.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists app_private;

create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 30),
  avatar text not null default '💪' check (char_length(avatar) <= 16),
  pass_hash text not null,
  failed_logins int not null default 0,
  locked_until timestamptz,
  stats jsonb not null default '{}'::jsonb,
  stats_updated_at timestamptz,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create table if not exists public.app_sessions (
  token_hash text primary key,
  user_id uuid not null references public.app_users(id),
  is_closed boolean not null default false,
  created_at timestamptz not null default now(),
  last_used timestamptz not null default now()
);
create index if not exists app_sessions_user_idx on public.app_sessions(user_id);

create table if not exists public.friendships (
  user_lo uuid not null references public.app_users(id),
  user_hi uuid not null references public.app_users(id),
  requested_by uuid not null references public.app_users(id),
  status text not null check (status in ('pending', 'accepted', 'declined', 'removed')),
  updated_at timestamptz not null default now(),
  primary key (user_lo, user_hi),
  check (user_lo < user_hi)
);
create index if not exists friendships_hi_idx on public.friendships(user_hi);

create table if not exists public.cloud_backups (
  user_id uuid primary key references public.app_users(id),
  data text not null,
  bytes int not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.workout_summaries (
  user_id uuid not null references public.app_users(id),
  workout_id text not null,
  ended_at timestamptz not null,
  title text not null,
  duration_min int not null default 0,
  volume_kg numeric not null default 0,
  sets int not null default 0,
  prs jsonb not null default '[]'::jsonb,
  exercises jsonb not null default '[]'::jsonb,
  hidden boolean not null default false,
  primary key (user_id, workout_id)
);
create index if not exists workout_summaries_time_idx on public.workout_summaries(user_id, ended_at desc);

create table if not exists public.duel_invites (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.app_users(id),
  to_user uuid not null references public.app_users(id),
  room_code text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now()
);
create index if not exists duel_invites_to_idx on public.duel_invites(to_user, created_at desc);

alter table public.app_users enable row level security;
alter table public.app_sessions enable row level security;
alter table public.friendships enable row level security;
alter table public.cloud_backups enable row level security;
alter table public.workout_summaries enable row level security;
alter table public.duel_invites enable row level security;

-- ---------- Ayudantes ----------

create or replace function app_private._hash_token(p_token text) returns text
language sql immutable set search_path = public, app_private, extensions as $$
  select encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

create or replace function app_private._auth_user(p_token text) returns uuid
language plpgsql security definer set search_path = public, app_private, extensions as $$
declare uid uuid;
begin
  update app_sessions set last_used = now()
   where token_hash = _hash_token(p_token) and not is_closed
   returning user_id into uid;
  if uid is null then
    raise exception 'SESSION_INVALID';
  end if;
  update app_users set last_seen = now() where id = uid and last_seen < now() - interval '2 minutes';
  return uid;
end $$;

create or replace function app_private._new_session(p_user uuid) returns text
language plpgsql security definer set search_path = public, app_private, extensions as $$
declare tok text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into app_sessions(token_hash, user_id) values (_hash_token(tok), p_user);
  return tok;
end $$;

create or replace function app_private._are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public, app_private as $$
  select exists (
    select 1 from friendships
     where user_lo = least(a, b) and user_hi = greatest(a, b) and status = 'accepted'
  )
$$;

create or replace function app_private._public_user(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, app_private as $$
  select jsonb_build_object(
    'id', u.id, 'username', u.username, 'display_name', u.display_name, 'avatar', u.avatar,
    'last_seen', u.last_seen, 'summary', coalesce(u.stats -> 'summary', '{}'::jsonb),
    'stats_updated_at', u.stats_updated_at
  ) from app_users u where u.id = p_id
$$;

create or replace function app_private._me_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, app_private as $$
  select _public_user(p_id) || jsonb_build_object(
    'backup_updated_at', (select updated_at from cloud_backups where user_id = p_id),
    'backup_bytes', (select bytes from cloud_backups where user_id = p_id)
  )
$$;

-- ---------- Cuenta ----------

create or replace function public.acc_register(p_username text, p_display_name text, p_password text, p_avatar text default '💪')
returns jsonb language plpgsql security definer set search_path = public, app_private, extensions as $$
declare
  uname text := lower(trim(coalesce(p_username, '')));
  dname text := left(trim(coalesce(p_display_name, '')), 30);
  uid uuid;
begin
  if uname !~ '^[a-z0-9_.]{3,20}$' then raise exception 'USERNAME_INVALID'; end if;
  if char_length(coalesce(p_password, '')) < 6 then raise exception 'PASSWORD_SHORT'; end if;
  if exists (select 1 from app_users where username = uname) then raise exception 'USERNAME_TAKEN'; end if;
  if (select count(*) from app_users where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'TOO_MANY_SIGNUPS';
  end if;
  insert into app_users(username, display_name, pass_hash, avatar)
  values (uname, coalesce(nullif(dname, ''), uname), extensions.crypt(p_password, extensions.gen_salt('bf', 8)),
          left(coalesce(nullif(p_avatar, ''), '💪'), 16))
  returning id into uid;
  return jsonb_build_object('token', _new_session(uid), 'user', _me_json(uid));
end $$;

create or replace function public.acc_login(p_username text, p_password text)
returns jsonb language plpgsql security definer set search_path = public, app_private, extensions as $$
-- Devuelve {error} en vez de lanzar excepción para que el contador de fallos se guarde
declare u app_users;
begin
  select * into u from app_users where username = lower(trim(coalesce(p_username, '')));
  if u.id is null then return jsonb_build_object('error', 'LOGIN_FAILED'); end if;
  if u.locked_until is not null and u.locked_until > now() then
    return jsonb_build_object('error', 'LOCKED');
  end if;
  if u.pass_hash <> extensions.crypt(coalesce(p_password, ''), u.pass_hash) then
    update app_users
       set failed_logins = failed_logins + 1,
           locked_until = case when failed_logins + 1 >= 5 then now() + interval '15 minutes' else null end
     where id = u.id;
    return jsonb_build_object('error', 'LOGIN_FAILED');
  end if;
  update app_users set failed_logins = 0, locked_until = null, last_seen = now() where id = u.id;
  return jsonb_build_object('token', _new_session(u.id), 'user', _me_json(u.id));
end $$;

create or replace function public.acc_me(p_token text)
returns jsonb language plpgsql security definer set search_path = public, app_private as $$
begin
  return _me_json(_auth_user(p_token));
end $$;

create or replace function public.acc_logout(p_token text)
returns void language plpgsql security definer set search_path = public, app_private, extensions as $$
begin
  update app_sessions set is_closed = true where token_hash = _hash_token(p_token);
end $$;

create or replace function public.acc_update(p_token text, p_display_name text, p_avatar text)
returns jsonb language plpgsql security definer set search_path = public, app_private as $$
declare uid uuid := _auth_user(p_token);
begin
  update app_users
     set display_name = coalesce(nullif(left(trim(coalesce(p_display_name, '')), 30), ''), display_name),
         avatar = coalesce(nullif(left(coalesce(p_avatar, ''), 16), ''), avatar)
   where id = uid;
  return _me_json(uid);
end $$;

create or replace function public.acc_change_password(p_token text, p_old text, p_new text)
returns void language plpgsql security definer set search_path = public, app_private, extensions as $$
declare uid uuid := _auth_user(p_token); h text;
begin
  if char_length(coalesce(p_new, '')) < 6 then raise exception 'PASSWORD_SHORT'; end if;
  select pass_hash into h from app_users where id = uid;
  if h <> extensions.crypt(coalesce(p_old, ''), h) then raise exception 'LOGIN_FAILED'; end if;
  update app_users set pass_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 8)) where id = uid;
  -- Cierra las demás sesiones
  update app_sessions set is_closed = true where user_id = uid and token_hash <> _hash_token(p_token);
end $$;

-- ---------- Copia en la nube ----------

create or replace function public.backup_put(p_token text, p_data text)
returns jsonb language plpgsql security definer set search_path = public, app_private as $$
declare uid uuid := _auth_user(p_token); n int := octet_length(coalesce(p_data, ''));
begin
  if n = 0 then raise exception 'BACKUP_EMPTY'; end if;
  if n > 8000000 then raise exception 'BACKUP_TOO_BIG'; end if;
  insert into cloud_backups(user_id, data, bytes, updated_at) values (uid, p_data, n, now())
  on conflict (user_id) do update set data = excluded.data, bytes = excluded.bytes, updated_at = now();
  return jsonb_build_object('updated_at', now(), 'bytes', n);
end $$;

create or replace function public.backup_get(p_token text)
returns jsonb language plpgsql security definer set search_path = public, app_private as $$
declare uid uuid := _auth_user(p_token); b cloud_backups;
begin
  select * into b from cloud_backups where user_id = uid;
  if b.user_id is null then return null; end if;
  return jsonb_build_object('data', b.data, 'updated_at', b.updated_at, 'bytes', b.bytes);
end $$;

-- ---------- Estadísticas públicas (solo para amigos) ----------

create or replace function public.sync_stats(p_token text, p_stats jsonb, p_summaries jsonb)
returns jsonb language plpgsql security definer set search_path = public, app_private as $$
declare uid uuid := _auth_user(p_token); s jsonb; n int := 0;
begin
  if p_stats is not null then
    if octet_length(p_stats::text) > 200000 then raise exception 'STATS_TOO_BIG'; end if;
    update app_users set stats = p_stats, stats_updated_at = now() where id = uid;
  end if;
  if p_summaries is not null and jsonb_typeof(p_summaries) = 'array' then
    for s in select value from jsonb_array_elements(p_summaries) limit 60 loop
      insert into workout_summaries(user_id, workout_id, ended_at, title, duration_min, volume_kg, sets, prs, exercises)
      values (
        uid,
        left(s ->> 'id', 80),
        to_timestamp((s ->> 'ended_at')::double precision / 1000),
        left(coalesce(s ->> 'title', 'Entreno'), 80),
        coalesce((s ->> 'duration_min')::int, 0),
        coalesce((s ->> 'volume_kg')::numeric, 0),
        coalesce((s ->> 'sets')::int, 0),
        coalesce(s -> 'prs', '[]'::jsonb),
        coalesce(s -> 'exercises', '[]'::jsonb)
      )
      on conflict (user_id, workout_id) do update set
        title = excluded.title, duration_min = excluded.duration_min, volume_kg = excluded.volume_kg,
        sets = excluded.sets, prs = excluded.prs, exercises = excluded.exercises, hidden = false;
      n := n + 1;
    end loop;
  end if;
  return jsonb_build_object('summaries', n);
end $$;

create or replace function public.hide_workout(p_token text, p_workout_id text)
returns void language plpgsql security definer set search_path = public, app_private as $$
declare uid uuid := _auth_user(p_token);
begin
  update workout_summaries set hidden = true where user_id = uid and workout_id = p_workout_id;
end $$;

-- ---------- Amigos ----------

create or replace function public.friends_request(p_token text, p_username text)
returns text language plpgsql security definer set search_path = public, app_private as $$
declare
  uid uuid := _auth_user(p_token);
  other uuid;
  f friendships;
begin
  select id into other from app_users where username = lower(trim(coalesce(p_username, '')));
  if other is null then raise exception 'USER_NOT_FOUND'; end if;
  if other = uid then raise exception 'SELF'; end if;
  select * into f from friendships where user_lo = least(uid, other) and user_hi = greatest(uid, other);
  if f.status = 'accepted' then return 'already'; end if;
  if f.status = 'pending' and f.requested_by = other then
    update friendships set status = 'accepted', updated_at = now()
     where user_lo = f.user_lo and user_hi = f.user_hi;
    return 'accepted';
  end if;
  if f.status = 'pending' then return 'pending'; end if;
  if (select count(*) from friendships where requested_by = uid and status = 'pending') >= 30 then
    raise exception 'TOO_MANY_REQUESTS';
  end if;
  insert into friendships(user_lo, user_hi, requested_by, status)
  values (least(uid, other), greatest(uid, other), uid, 'pending')
  on conflict (user_lo, user_hi) do update set requested_by = uid, status = 'pending', updated_at = now();
  return 'sent';
end $$;

create or replace function public.friends_respond(p_token text, p_other uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public, app_private as $$
declare uid uuid := _auth_user(p_token);
begin
  update friendships
     set status = case when p_accept then 'accepted' else 'declined' end, updated_at = now()
   where user_lo = least(uid, p_other) and user_hi = greatest(uid, p_other)
     and status = 'pending' and requested_by = p_other;
end $$;

create or replace function public.friends_remove(p_token text, p_other uuid)
returns void language plpgsql security definer set search_path = public, app_private as $$
declare uid uuid := _auth_user(p_token);
begin
  update friendships set status = 'removed', updated_at = now()
   where user_lo = least(uid, p_other) and user_hi = greatest(uid, p_other)
     and status in ('pending', 'accepted');
end $$;

create or replace function public.friends_overview(p_token text)
returns jsonb language plpgsql security definer set search_path = public, app_private as $$
declare uid uuid := _auth_user(p_token);
begin
  return jsonb_build_object(
    'me', _me_json(uid),
    'friends', coalesce((
      select jsonb_agg(_public_user(o.other) || jsonb_build_object(
               'last_workout_at', (select max(ended_at) from workout_summaries w where w.user_id = o.other and not w.hidden)
             ) order by o.since)
        from (select case when user_lo = uid then user_hi else user_lo end as other, updated_at as since
                from friendships where (user_lo = uid or user_hi = uid) and status = 'accepted') o
    ), '[]'::jsonb),
    'incoming', coalesce((
      select jsonb_agg(_public_user(requested_by) order by updated_at desc)
        from friendships where (user_lo = uid or user_hi = uid) and status = 'pending' and requested_by <> uid
    ), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(_public_user(case when user_lo = uid then user_hi else user_lo end) order by updated_at desc)
        from friendships where requested_by = uid and status = 'pending'
    ), '[]'::jsonb),
    'invites', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'room_code', i.room_code, 'created_at', i.created_at,
                                          'from', _public_user(i.from_user)) order by i.created_at desc)
        from duel_invites i
       where i.to_user = uid and i.status = 'pending' and i.created_at > now() - interval '3 hours'
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.friend_profile(p_token text, p_other uuid)
returns jsonb language plpgsql security definer set search_path = public, app_private as $$
declare uid uuid := _auth_user(p_token);
begin
  if p_other <> uid and not _are_friends(uid, p_other) then raise exception 'NOT_FRIENDS'; end if;
  return (
    select _public_user(u.id) || jsonb_build_object(
      'records', coalesce(u.stats -> 'records', '[]'::jsonb),
      'workouts', coalesce((
        select jsonb_agg(to_jsonb(w) - 'user_id' - 'hidden' order by w.ended_at desc)
          from (select * from workout_summaries
                 where user_id = u.id and not hidden order by ended_at desc limit 20) w
      ), '[]'::jsonb)
    ) from app_users u where u.id = p_other
  );
end $$;

create or replace function public.friends_feed(p_token text, p_limit int default 30)
returns jsonb language plpgsql security definer set search_path = public, app_private as $$
declare uid uuid := _auth_user(p_token);
begin
  return coalesce((
    select jsonb_agg(to_jsonb(w) - 'user_id' - 'hidden' || jsonb_build_object('user', _public_user(w.user_id)) order by w.ended_at desc)
      from (select * from workout_summaries s
             where not s.hidden
               and (s.user_id = uid or _are_friends(uid, s.user_id))
             order by s.ended_at desc
             limit least(greatest(coalesce(p_limit, 30), 1), 60)) w
  ), '[]'::jsonb);
end $$;

-- ---------- Retos a duelo ----------

create or replace function public.duel_invite(p_token text, p_other uuid, p_room_code text)
returns uuid language plpgsql security definer set search_path = public, app_private as $$
declare uid uuid := _auth_user(p_token); new_id uuid;
begin
  if not _are_friends(uid, p_other) then raise exception 'NOT_FRIENDS'; end if;
  if (select count(*) from duel_invites where from_user = uid and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'TOO_MANY_REQUESTS';
  end if;
  insert into duel_invites(from_user, to_user, room_code)
  values (uid, p_other, upper(left(coalesce(p_room_code, ''), 20)))
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.duel_invite_respond(p_token text, p_invite uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public, app_private as $$
declare uid uuid := _auth_user(p_token);
begin
  update duel_invites set status = case when p_accept then 'accepted' else 'declined' end
   where id = p_invite and to_user = uid and status = 'pending';
end $$;
