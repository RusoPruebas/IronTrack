-- 2.4 · Compartir rutina con código, enlace o QR
-- No hace falta cuenta: la rutina se guarda con un código de 6 letras.
-- La tabla no tiene políticas (RLS activado): solo se usa a través de estas dos funciones.

create table if not exists public.shared_routines (
  code text primary key,
  routine jsonb not null,
  author text,
  created_at timestamptz not null default now(),
  opens integer not null default 0
);

alter table public.shared_routines enable row level security;
revoke all on table public.shared_routines from anon, authenticated;

create or replace function public.share_routine(p_routine jsonb, p_author text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i int;
begin
  if p_routine is null or jsonb_typeof(p_routine) <> 'object' then
    raise exception 'ROUTINE_INVALID';
  end if;
  if octet_length(p_routine::text) > 60000 then
    raise exception 'ROUTINE_TOO_BIG';
  end if;
  if jsonb_typeof(p_routine->'exercises') <> 'array' or jsonb_array_length(p_routine->'exercises') > 40 then
    raise exception 'ROUTINE_INVALID';
  end if;
  -- Freno sencillo contra abusos: como mucho 500 rutinas compartidas por hora en total
  if (select count(*) from shared_routines where created_at > now() - interval '1 hour') >= 500 then
    raise exception 'TOO_MANY';
  end if;
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from shared_routines where code = v_code);
  end loop;
  insert into shared_routines (code, routine, author)
  values (v_code, p_routine, left(nullif(trim(p_author), ''), 40));
  return v_code;
end;
$$;

create or replace function public.get_shared_routine(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  update shared_routines
     set opens = opens + 1
   where code = upper(trim(p_code))
  returning routine, author, created_at into r;
  if not found then
    return null;
  end if;
  return jsonb_build_object('routine', r.routine, 'author', r.author, 'created_at', r.created_at);
end;
$$;

revoke all on function public.share_routine(jsonb, text) from public;
revoke all on function public.get_shared_routine(text) from public;
grant execute on function public.share_routine(jsonb, text) to anon, authenticated;
grant execute on function public.get_shared_routine(text) to anon, authenticated;
