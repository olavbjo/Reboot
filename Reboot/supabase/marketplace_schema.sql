-- Markedsplasstabell for å vise materialer til salg
create table if not exists public.marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  material text not null,
  quantity numeric not null check (quantity > 0),
  quantity_unit text not null,
  price_range text,
  location text not null,
  image_url text,
  description text,
  status text not null default 'active' check (status in ('active', 'sold', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Index for bedre ytelse
create index if not exists marketplace_listings_status_created_idx
  on public.marketplace_listings (status, created_at desc);

-- Enable Row Level Security
alter table public.marketplace_listings enable row level security;

-- Policies: Alle kan lese aktive annonser
drop policy if exists "Anyone can view active listings" on public.marketplace_listings;
create policy "Anyone can view active listings"
  on public.marketplace_listings for select
  using (status = 'active');

-- Brukere kan opprette egne annonser
drop policy if exists "Users can create listings" on public.marketplace_listings;
create policy "Users can create listings"
  on public.marketplace_listings for insert to authenticated
  with check (user_id = auth.uid());

-- Brukere kan oppdatere egne annonser
drop policy if exists "Users can update own listings" on public.marketplace_listings;
create policy "Users can update own listings"
  on public.marketplace_listings for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Brukere kan slette egne annonser
drop policy if exists "Users can delete own listings" on public.marketplace_listings;
create policy "Users can delete own listings"
  on public.marketplace_listings for delete to authenticated
  using (user_id = auth.uid());
