-- Fase 5a: abrir la app a otras familias.
--
-- Ejecútalo UNA vez en Supabase › SQL Editor, después de
-- migration_fase4.sql. Se puede volver a ejecutar sin problema.
--
--   1. household_creations: registro de quién crea hogares y cuándo (para
--      el límite contra abusos; nadie lo puede leer desde la app).
--   2. create_my_household(name, emoji, my_name, my_emoji): cualquiera con
--      cuenta y sin hogar crea el suyo y queda como admin. Límite contra
--      abusos: una cuenta solo puede estar en un hogar y crear como mucho
--      3 hogares en 24 horas (y 200 en total entre todas las cuentas al día).
--   3. delete_my_household(): un admin borra su hogar con todos sus datos.
--   4. delete_my_account(): cada persona borra su cuenta. Si era la única
--      cuenta del hogar, el hogar se borra entero; si no, su perfil se queda
--      (sin cuenta) y, si era la única admin, otra persona adulta pasa a admin.
--
-- No toca ningún dato que ya exista.

begin;

create table if not exists household_creations (
  user_id uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists household_creations_idx on household_creations(user_id, created_at);
-- Con RLS y sin reglas: solo lo tocan las funciones de aquí abajo.
alter table household_creations enable row level security;

create or replace function public.create_my_household(
  p_name text,
  p_emoji text default '🏠',
  p_my_name text default null,
  p_my_emoji text default '🙂'
) returns uuid
  language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  h uuid;
begin
  if uid is null then
    raise exception 'Tienes que haber iniciado sesión.';
  end if;
  if exists (select 1 from members where user_id = uid and active) then
    raise exception 'Tu cuenta ya pertenece a un hogar.';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Ponle un nombre a tu hogar.';
  end if;
  if length(trim(p_name)) > 60 or length(coalesce(p_my_name, '')) > 40 then
    raise exception 'El nombre es demasiado largo.';
  end if;
  if (select count(*) from household_creations where user_id = uid and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'Has creado demasiados hogares hoy. Vuelve a probar mañana.';
  end if;
  if (select count(*) from household_creations where created_at > now() - interval '24 hours') >= 200 then
    raise exception 'Hoy se han creado muchísimos hogares. Vuelve a probar mañana.';
  end if;

  insert into households (name, emoji)
  values (trim(p_name), coalesce(nullif(trim(p_emoji), ''), '🏠'))
  returning id into h;
  insert into household_creations (user_id) values (uid);

  insert into members (household_id, id, user_id, name, emoji, color, role)
  values (
    h,
    'm-' || lower(substr(md5(gen_random_uuid()::text), 1, 6)),
    uid,
    coalesce(nullif(trim(p_my_name), ''), 'Yo'),
    coalesce(nullif(trim(p_my_emoji), ''), '🙂'),
    '#D55181',
    'admin'
  );
  return h;
end
$$;

create or replace function public.delete_my_household() returns void
  language plpgsql security definer set search_path = public as $$
declare
  h uuid := current_household_id();
begin
  if h is null then
    raise exception 'Tu cuenta no pertenece a ningún hogar.';
  end if;
  if not is_household_admin(h) then
    raise exception 'Solo quien administra el hogar puede borrarlo.';
  end if;
  -- Borra en cascada miembros, tareas, historial, ajustes e invitaciones.
  delete from households where id = h;
end
$$;

create or replace function public.delete_my_account() returns void
  language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  m record;
  heir record;
begin
  if uid is null then
    raise exception 'Tienes que haber iniciado sesión.';
  end if;

  for m in select household_id, id, role from members where user_id = uid loop
    if not exists (
      select 1 from members
      where household_id = m.household_id and user_id is not null and user_id <> uid and active
    ) then
      -- Era la única cuenta: el hogar se queda sin nadie, se borra entero.
      delete from households where id = m.household_id;
    else
      if m.role = 'admin' and not exists (
        select 1 from members
        where household_id = m.household_id and role = 'admin' and user_id is not null and user_id <> uid and active
      ) then
        -- Era la única admin: pasa a serlo la cuenta adulta más antigua.
        select id into heir from members
        where household_id = m.household_id and user_id is not null and user_id <> uid and active and role <> 'kid'
        order by created_at limit 1;
        if heir is null then
          select id into heir from members
          where household_id = m.household_id and user_id is not null and user_id <> uid and active
          order by created_at limit 1;
        end if;
        update members set role = 'admin' where household_id = m.household_id and id = heir.id;
      end if;
      -- Su perfil se queda sin cuenta (el historial del hogar no cambia).
      update members set user_id = null, active = false where household_id = m.household_id and id = m.id;
    end if;
  end loop;

  delete from auth.users where id = uid;
end
$$;

revoke all on function public.create_my_household(text, text, text, text) from public, anon;
revoke all on function public.delete_my_household() from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.create_my_household(text, text, text, text) to authenticated;
grant execute on function public.delete_my_household() to authenticated;
grant execute on function public.delete_my_account() to authenticated;

commit;

-- Comprobación (debe salir 3):
-- select count(*) from pg_proc where proname in ('create_my_household', 'delete_my_household', 'delete_my_account');
