-- Fase 4: hogares piloto e invitaciones.
--
-- Ejecútalo UNA vez en Supabase › SQL Editor, después de
-- migration_multihogar.sql. Se puede volver a ejecutar sin problema.
--
--   1. Tabla invitations: códigos para que alguien cree su cuenta y entre en
--      un hogar (como un perfil que ya existe, p. ej. un peque que crece, o
--      como alguien nuevo).
--   2. accept_invitation(code, name): la cuenta conectada usa un código.
--   3. create_household(name, emoji, admin_name): un superadmin crea un hogar
--      piloto y recibe el código de invitación para su admin.
--   4. create_invitation(...): un admin invita a alguien a su hogar.
--   5. platform_households(): resumen de todos los hogares para el panel de
--      superadmin.
--
-- No toca ningún dato que ya exista.

begin;

create table if not exists invitations (
  code text primary key,
  household_id uuid not null references households(id) on delete cascade,
  -- Perfil del hogar al que se une (null = se crea uno nuevo).
  member_id text,
  role text not null default 'adult' check (role in ('admin', 'adult', 'kid')),
  -- Nombre sugerido para el perfil nuevo.
  name text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz
);
create index if not exists invitations_household_idx on invitations(household_id);

alter table invitations enable row level security;
drop policy if exists invitations_read on invitations;
drop policy if exists invitations_write on invitations;
-- Las ven y las gestionan los admins de su hogar (y los superadmins, verlas).
create policy invitations_read on invitations for select using (is_household_admin(household_id) or is_platform_admin());
create policy invitations_write on invitations for all using (is_household_admin(household_id)) with check (is_household_admin(household_id));

-- Código corto y fácil de dictar (sin 0/O ni 1/I).
create or replace function public.new_invite_code() returns text
  language plpgsql volatile set search_path = public as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    c := '';
    for i in 1..8 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from invitations where code = c);
  end loop;
  return c;
end
$$;

-- Usar un código: une la cuenta conectada al hogar de la invitación.
create or replace function public.accept_invitation(p_code text, p_name text default null) returns uuid
  language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  inv invitations%rowtype;
  new_id text;
  palette text[] := array['#D55181','#3987E5','#E07B00','#1E9E6A','#8B5CF6','#D9480F','#0E8F8C','#B4538F'];
  n int;
begin
  if uid is null then
    raise exception 'Tienes que haber iniciado sesión.';
  end if;
  if exists (select 1 from members where user_id = uid and active) then
    raise exception 'Tu cuenta ya pertenece a un hogar.';
  end if;
  select * into inv from invitations where code = upper(trim(p_code)) for update;
  if not found then
    raise exception 'Ese código no existe. Revisa que esté bien escrito.';
  end if;
  if inv.used_at is not null then
    raise exception 'Ese código ya se usó. Pide uno nuevo.';
  end if;
  if inv.expires_at < now() then
    raise exception 'Ese código ha caducado. Pide uno nuevo.';
  end if;

  if inv.member_id is not null then
    update members set user_id = uid, active = true
      where household_id = inv.household_id and id = inv.member_id and user_id is null;
    if not found then
      raise exception 'Ese perfil ya tiene cuenta. Pide un código nuevo.';
    end if;
  else
    select count(*) into n from members where household_id = inv.household_id;
    new_id := 'm-' || lower(substr(md5(gen_random_uuid()::text), 1, 6));
    insert into members (household_id, id, user_id, name, emoji, color, role)
    values (
      inv.household_id,
      new_id,
      uid,
      coalesce(nullif(trim(p_name), ''), nullif(trim(inv.name), ''), 'Nuevo miembro'),
      case inv.role when 'kid' then '🐰' when 'admin' then '👑' else '🙂' end,
      palette[1 + (n % array_length(palette, 1))],
      inv.role
    );
  end if;

  update invitations set used_by = uid, used_at = now() where code = inv.code;
  return inv.household_id;
end
$$;

-- Crear un hogar piloto (solo superadmins). Devuelve el código para su admin.
create or replace function public.create_household(p_name text, p_emoji text default '🏠', p_admin_name text default null) returns text
  language plpgsql security definer set search_path = public as $$
declare
  h uuid;
  c text;
begin
  if not is_platform_admin() then
    raise exception 'Solo un superadmin puede crear hogares.';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Ponle un nombre al hogar.';
  end if;
  insert into households (name, emoji) values (trim(p_name), coalesce(nullif(trim(p_emoji), ''), '🏠')) returning id into h;
  c := new_invite_code();
  insert into invitations (code, household_id, role, name, created_by, expires_at)
  values (c, h, 'admin', nullif(trim(p_admin_name), ''), auth.uid(), now() + interval '60 days');
  return c;
end
$$;

-- Crear una invitación para el propio hogar (solo sus admins).
create or replace function public.create_invitation(p_household uuid, p_member_id text default null, p_role text default 'adult', p_name text default null) returns text
  language plpgsql security definer set search_path = public as $$
declare
  c text;
begin
  if not is_household_admin(p_household) then
    raise exception 'Solo quien administra el hogar puede invitar.';
  end if;
  if p_member_id is not null and not exists (select 1 from members where household_id = p_household and id = p_member_id and user_id is null) then
    raise exception 'Ese perfil ya tiene cuenta o no existe.';
  end if;
  -- Un perfil solo tiene un código válido a la vez.
  if p_member_id is not null then
    delete from invitations where household_id = p_household and member_id = p_member_id and used_at is null;
  end if;
  c := new_invite_code();
  insert into invitations (code, household_id, member_id, role, name, created_by)
  values (c, p_household, p_member_id, coalesce(p_role, 'adult'), nullif(trim(p_name), ''), auth.uid());
  return c;
end
$$;

-- Resumen de todos los hogares (solo superadmins).
create or replace function public.platform_households()
  returns table (
    id uuid,
    name text,
    emoji text,
    created_at timestamptz,
    members int,
    accounts int,
    tasks int,
    done_7d int,
    last_done timestamptz,
    open_invites int,
    admin_code text
  )
  language plpgsql stable security definer set search_path = public as $$
begin
  if not is_platform_admin() then
    raise exception 'Solo un superadmin puede ver los hogares.';
  end if;
  return query
  select h.id, h.name, h.emoji, h.created_at,
    (select count(*)::int from members m where m.household_id = h.id and m.active),
    (select count(*)::int from members m where m.household_id = h.id and m.active and m.user_id is not null),
    (select count(*)::int from tasks t where t.household_id = h.id and t.active),
    (select count(*)::int from occurrences o where o.household_id = h.id and o.status = 'done' and o.completed_at > now() - interval '7 days'),
    (select max(o.completed_at) from occurrences o where o.household_id = h.id and o.status = 'done'),
    (select count(*)::int from invitations i where i.household_id = h.id and i.used_at is null and i.expires_at > now()),
    -- El código de admin pendiente, para poder volver a enviarlo.
    (select i.code from invitations i where i.household_id = h.id and i.role = 'admin' and i.member_id is null and i.used_at is null and i.expires_at > now() order by i.created_at desc limit 1)
  from households h
  order by h.created_at;
end
$$;

grant execute on function public.accept_invitation(text, text) to authenticated;
grant execute on function public.create_household(text, text, text) to authenticated;
grant execute on function public.platform_households() to authenticated;
grant execute on function public.create_invitation(uuid, text, text, text) to authenticated;
revoke execute on function public.new_invite_code() from public, anon;

commit;

-- ── Comprobación (ejecútala después) ─────────────────────────────────────
-- select * from platform_households();
