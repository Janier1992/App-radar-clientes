-- Radar de Clientes · Fase 1 · esquema inicial
-- Multi-organización desde el primer día: cada dato pertenece a una organización y solo lo ven sus miembros (RLS).
-- NO se guarda aquí: claves de Google/IA (quota, aiSettings), texto de reseñas ni horarios de Google Places.

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.memberships (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

-- Un usuario nuevo recibe su propia organización (plan individual). Más adelante se podrán invitar miembros.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare new_org uuid;
begin
  insert into public.organizations (name) values (coalesce(split_part(new.email, '@', 1), 'Mi agencia')) returning id into new_org;
  insert into public.memberships (org_id, user_id, role) values (new_org, new.id, 'owner');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Ayudante para las políticas: organizaciones a las que pertenece quien consulta.
create function public.my_org_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select org_id from public.memberships where user_id = auth.uid()
$$;

-- Negocios guardados: una fila por negocio para poder fusionar cambios de varios dispositivos.
create table public.leads (
  org_id uuid not null references public.organizations(id) on delete cascade,
  id text not null,                       -- id de Google Places
  data jsonb not null,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false, -- «lápida»: otros dispositivos saben que se quitó
  primary key (org_id, id)
);

-- Listas pequeñas que se sincronizan completas (la última versión gana): historial, búsquedas, no contactar, perfil, ajustes.
create table public.snapshots (
  org_id uuid not null references public.organizations(id) on delete cascade,
  collection text not null check (collection in ('tracked', 'searches', 'blocked', 'sellerProfile', 'outreachSettings')),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (org_id, collection)
);

-- Registro de hechos: solo se agrega (sin update ni delete).
create table public.lead_events (
  org_id uuid not null references public.organizations(id) on delete cascade,
  id text not null,
  type text not null,
  at timestamptz not null,
  lead_id text not null default '',
  actor_id uuid references auth.users(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  primary key (org_id, id)
);
create index lead_events_org_at_idx on public.lead_events (org_id, at desc);
create index lead_events_lead_idx on public.lead_events (org_id, lead_id);

alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.leads enable row level security;
alter table public.snapshots enable row level security;
alter table public.lead_events enable row level security;

create policy org_select on public.organizations for select to authenticated using (id in (select public.my_org_ids()));
create policy membership_select on public.memberships for select to authenticated using (user_id = (select auth.uid()));

create policy leads_all on public.leads for all to authenticated
  using (org_id in (select public.my_org_ids())) with check (org_id in (select public.my_org_ids()));
create policy snapshots_all on public.snapshots for all to authenticated
  using (org_id in (select public.my_org_ids())) with check (org_id in (select public.my_org_ids()));

create policy events_select on public.lead_events for select to authenticated using (org_id in (select public.my_org_ids()));
create policy events_insert on public.lead_events for insert to authenticated
  with check (org_id in (select public.my_org_ids()) and (actor_id is null or actor_id = (select auth.uid())));

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.my_org_ids() from public, anon;
grant execute on function public.my_org_ids() to authenticated;
