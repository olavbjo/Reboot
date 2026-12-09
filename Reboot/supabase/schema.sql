create table if not exists public.purchase_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  contact_name text not null,
  contact_email text not null,
  phone text,
  organization text,
  material text not null,
  description text,
  quantity numeric not null check (quantity > 0),
  unit text not null check (unit in ('m²', 'løpemeter', 'stykk', 'kg', 'paller', 'annet')),
  quality text,
  location text not null,
  budget text,
  price_flexible boolean not null default false,
  needed_by date,
  date_flexible boolean not null default false,
  reference_image_path text,
  status text not null default 'Mottatt'
    check (status in ('Mottatt', 'Under behandling', 'Mulig match funnet', 'Fullført', 'Avsluttet')),
  created_at timestamptz not null default now()
);

create table if not exists public.sale_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  contact_name text not null,
  contact_email text not null,
  phone text,
  organization text,
  material_type text not null,
  product_name text not null,
  description text,
  quantity numeric not null check (quantity > 0),
  unit text not null check (unit in ('m²', 'løpemeter', 'stykk', 'kg', 'paller', 'annet')),
  dimensions text,
  quality text not null,
  location text not null,
  desired_price text,
  price_negotiable boolean not null default false,
  available_from date,
  pickup_deadline date,
  image_paths text[] not null default '{}',
  status text not null default 'Mottatt'
    check (status in ('Mottatt', 'Under behandling', 'Mulig match funnet', 'Fullført', 'Avsluttet')),
  created_at timestamptz not null default now()
);

create index if not exists purchase_requests_user_created_idx
  on public.purchase_requests (user_id, created_at desc);

create index if not exists sale_requests_user_created_idx
  on public.sale_requests (user_id, created_at desc);

alter table public.purchase_requests enable row level security;
alter table public.sale_requests enable row level security;

revoke all on public.purchase_requests from anon;
revoke all on public.sale_requests from anon;
grant select, insert on public.purchase_requests to authenticated;
grant select, insert on public.sale_requests to authenticated;

drop policy if exists "Users read own purchase requests" on public.purchase_requests;
create policy "Users read own purchase requests"
  on public.purchase_requests for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users create own purchase requests" on public.purchase_requests;
create policy "Users create own purchase requests"
  on public.purchase_requests for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'Mottatt');

drop policy if exists "Users read own sale requests" on public.sale_requests;
create policy "Users read own sale requests"
  on public.sale_requests for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users create own sale requests" on public.sale_requests;
create policy "Users create own sale requests"
  on public.sale_requests for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'Mottatt');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'request-images',
  'request-images',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']::text[];

drop policy if exists "Users upload own request images" on storage.objects;
create policy "Users upload own request images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'request-images'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Users read own request images" on storage.objects;
create policy "Users read own request images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'request-images'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists "Users delete own request images" on storage.objects;
create policy "Users delete own request images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'request-images'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
