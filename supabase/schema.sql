create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_users where user_id = (select auth.uid()));
$$;

create table public.rumah (
  id bigint generated always as identity primary key,
  no_rumah integer not null unique check (no_rumah > 0),
  nama text not null,
  rt smallint not null check (rt between 1 and 4),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  updated_at timestamptz not null default now()
);

create table public.fasum (
  id bigint generated always as identity primary key,
  jenis text not null,
  nama text,
  lat double precision not null,
  lng double precision not null
);

create table public.lapisan (
  kode text primary key check (kode in ('batas_rt','batas_luar','jalan')),
  geojson jsonb not null,
  updated_at timestamptz not null default now()
);

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

create trigger rumah_updated before update on public.rumah
  for each row execute function public.set_updated_at();
create trigger lapisan_updated before update on public.lapisan
  for each row execute function public.set_updated_at();

alter table public.admin_users enable row level security;
alter table public.rumah enable row level security;
alter table public.fasum enable row level security;
alter table public.lapisan enable row level security;

create policy rumah_admin on public.rumah for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy fasum_baca on public.fasum for select to anon, authenticated using (true);
create policy fasum_admin on public.fasum for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy lapisan_baca on public.lapisan for select to anon, authenticated using (true);
create policy lapisan_admin on public.lapisan for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- View publik (nomor, nama, rt, koordinat). Sengaja tidak memakai security_invoker.
create or replace view public.rumah_publik as
  select id, no_rumah, nama, rt, lat, lng from public.rumah;

revoke all on public.admin_users, public.rumah, public.fasum,
  public.lapisan, public.rumah_publik from anon, authenticated;
grant select on public.rumah_publik, public.fasum, public.lapisan to anon, authenticated;
grant select, insert, update, delete on public.rumah, public.fasum, public.lapisan to authenticated;
grant all on public.admin_users, public.rumah, public.fasum,
  public.lapisan, public.rumah_publik to service_role;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
