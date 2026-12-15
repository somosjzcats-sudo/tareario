-- Tareario multi-hogar (fase 2): hogares, miembros y superadmins.
--
-- Qué hace:
--   1. Crea las tablas households (hogares), members (miembros de cada hogar)
--      y platform_admins (los superadmins de la app).
--   2. Añade household_id a tasks, occurrences y app_config, y crea un hogar
--      para los datos que ya hay, con un miembro por cada cuenta que tenga
--      "person" en sus metadatos (zaira y jef). Sus ids de miembro siguen
--      siendo 'zaira' y 'jef', así que el historial no cambia.
--   3. Cambia las reglas de seguridad: cada cuenta solo ve y toca los datos
--      de su hogar. Los superadmins pueden ver todos los hogares.
--
-- Cómo usarlo:
--   - Haz antes una copia de seguridad (Database > Backups, o exporta las
--     tablas tasks, occurrences y app_config a CSV).
--   - Pega este archivo entero en el SQL Editor de Supabase y ejecútalo.
--   - Comprueba el resultado con las consultas del final.
--   - Publica la versión nueva de la app justo después.
--
-- Se puede volver a ejecutar sin romper nada: lo que ya existe se respeta.

begin;

create extension if not exists pgcrypto;

-- ── 1. Tablas nuevas ─────────────────────────────────────────────────────

create table if not exists households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  emoji text not null default '🏠',
  created_at timestamptz not null default now()
);

create table if not exists members (
  household_id uuid not null references households(id) on delete cascade,
  -- Id corto dentro del hogar ('zaira', 'jef'…). Es el que usan las tareas.
  id text not null,
  -- Cuenta con la que entra. Vacío = perfil sin cuenta (niños, abuelos…).
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  emoji text not null default '🙂',
  color text,
  role text not null default 'adult' check (role in ('admin', 'adult', 'kid')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (household_id, id)
);
create index if not exists members_user_idx on members(user_id);

create table if not exists platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ── 2. Funciones de ayuda para las reglas ────────────────────────────────
-- security definer: leen members/platform_admins sin pasar por sus propias
-- reglas (si no, las reglas se llamarían a sí mismas en bucle).

create or replace function public.current_household_id() returns uuid
  language sql stable security definer set search_path = public as $$
  select household_id from members where user_id = auth.uid() and active order by created_at limit 1
$$;

create or replace function public.is_member(h uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where household_id = h and user_id = auth.uid() and active)
$$;

create or replace function public.is_household_admin(h uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where household_id = h and user_id = auth.uid() and active and role = 'admin')
$$;

create or replace function public.is_platform_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid())
$$;

-- ── 3. El hogar de los datos que ya hay ──────────────────────────────────

do $$
declare
  h uuid;
  has_data boolean;
begin
  select exists (select 1 from tasks) or exists (select 1 from app_config) into has_data;
  -- Si ya se ejecutó antes, reutilizamos el hogar de las cuentas actuales.
  select m.household_id into h from members m
    join auth.users u on u.id = m.user_id
    where u.raw_user_meta_data->>'person' in ('zaira', 'jef')
    limit 1;
  if h is null and (has_data or exists (select 1 from auth.users where raw_user_meta_data->>'person' in ('zaira', 'jef'))) then
    insert into households (name, emoji) values ('Casa Zaira y Jef', '🐱') returning id into h;
  end if;
  if h is null then
    return;
  end if;

  insert into members (household_id, id, user_id, name, emoji, color, role)
  select h, u.raw_user_meta_data->>'person', u.id,
         case u.raw_user_meta_data->>'person' when 'zaira' then 'Zaira' else 'Jef' end,
         case u.raw_user_meta_data->>'person' when 'zaira' then '🦊' else '🐻' end,
         case u.raw_user_meta_data->>'person' when 'zaira' then '#D55181' else '#3987E5' end,
         'admin'
  from auth.users u
  where u.raw_user_meta_data->>'person' in ('zaira', 'jef')
  on conflict (household_id, id) do update set user_id = excluded.user_id;

  -- Los dos sois superadmins de la plataforma.
  insert into platform_admins (user_id)
  select id from auth.users where raw_user_meta_data->>'person' in ('zaira', 'jef')
  on conflict do nothing;

  -- Columnas nuevas, rellenas con vuestro hogar.
  alter table tasks add column if not exists household_id uuid;
  alter table occurrences add column if not exists household_id uuid;
  alter table app_config add column if not exists household_id uuid;
  update tasks set household_id = h where household_id is null;
  update occurrences set household_id = h where household_id is null;
  update app_config set household_id = h where household_id is null;
end $$;

-- Por si no había datos ni cuentas: las columnas tienen que existir igual.
alter table tasks add column if not exists household_id uuid;
alter table occurrences add column if not exists household_id uuid;
alter table app_config add column if not exists household_id uuid;

-- Cada fila nueva va, por defecto, al hogar de quien la crea.
alter table tasks alter column household_id set default public.current_household_id();
alter table occurrences alter column household_id set default public.current_household_id();
alter table app_config alter column household_id set default public.current_household_id();
alter table tasks alter column household_id set not null;
alter table occurrences alter column household_id set not null;
alter table app_config alter column household_id set not null;

-- ── 4. Claves por hogar ──────────────────────────────────────────────────
-- Los ids de tareas y ocurrencias, y las claves de app_config, solo tienen
-- que ser únicos dentro de cada hogar (dos hogares pueden tener «vacations»).

alter table occurrences drop constraint if exists occurrences_task_id_fkey;
alter table occurrences drop constraint if exists occurrences_task_fk;
alter table occurrences drop constraint if exists occurrences_pkey;
alter table tasks drop constraint if exists tasks_pkey;
alter table app_config drop constraint if exists app_config_pkey;

alter table tasks add constraint tasks_pkey primary key (household_id, id);
alter table occurrences add constraint occurrences_pkey primary key (household_id, id);
alter table app_config add constraint app_config_pkey primary key (household_id, key);
alter table occurrences add constraint occurrences_task_fk
  foreign key (household_id, task_id) references tasks(household_id, id) on delete cascade;

do $$ begin
  alter table tasks add constraint tasks_household_fk foreign key (household_id) references households(id) on delete cascade;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table app_config add constraint app_config_household_fk foreign key (household_id) references households(id) on delete cascade;
exception when duplicate_object then null; end $$;

-- Las personas ya no son solo zaira y jef: cualquier miembro del hogar.
alter table occurrences drop constraint if exists occurrences_assigned_to_check;
alter table occurrences drop constraint if exists occurrences_completed_by_check;

create index if not exists occurrences_household_date_idx on occurrences(household_id, date);

-- ── 5. Reglas de seguridad (RLS) ─────────────────────────────────────────

alter table households enable row level security;
alter table members enable row level security;
alter table platform_admins enable row level security;
alter table tasks enable row level security;
alter table occurrences enable row level security;
alter table app_config enable row level security;

-- Datos del hogar: los miembros leen y escriben; los superadmins solo leen.
drop policy if exists "tasks_all" on tasks;
drop policy if exists tasks_read on tasks;
drop policy if exists tasks_write on tasks;
create policy tasks_read on tasks for select using (is_member(household_id) or is_platform_admin());
create policy tasks_write on tasks for all using (is_member(household_id)) with check (is_member(household_id));

drop policy if exists "occurrences_all" on occurrences;
drop policy if exists occurrences_read on occurrences;
drop policy if exists occurrences_write on occurrences;
create policy occurrences_read on occurrences for select using (is_member(household_id) or is_platform_admin());
create policy occurrences_write on occurrences for all using (is_member(household_id)) with check (is_member(household_id));

drop policy if exists "app_config_all" on app_config;
drop policy if exists app_config_read on app_config;
drop policy if exists app_config_write on app_config;
create policy app_config_read on app_config for select using (is_member(household_id) or is_platform_admin());
create policy app_config_write on app_config for all using (is_member(household_id)) with check (is_member(household_id));

-- Hogares: lo ven sus miembros y los superadmins; lo cambian sus admins.
drop policy if exists households_read on households;
drop policy if exists households_update on households;
create policy households_read on households for select using (is_member(id) or is_platform_admin());
create policy households_update on households for update using (is_household_admin(id)) with check (is_household_admin(id));

-- Miembros: los ven los del hogar; los gestionan sus admins.
drop policy if exists members_read on members;
drop policy if exists members_write on members;
create policy members_read on members for select using (is_member(household_id) or user_id = auth.uid() or is_platform_admin());
create policy members_write on members for all using (is_household_admin(household_id)) with check (is_household_admin(household_id));

-- Superadmins: cada uno solo ve su propia fila.
drop policy if exists platform_admins_self on platform_admins;
create policy platform_admins_self on platform_admins for select using (user_id = auth.uid());

commit;

-- ── Comprobaciones (ejecútalas después, una a una) ───────────────────────
-- select * from households;
-- select household_id, id, name, role, user_id from members;
-- select count(*) filter (where household_id is null) as sin_hogar, count(*) from occurrences;
-- select count(*) from platform_admins;
