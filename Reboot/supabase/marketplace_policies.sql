-- Marketplace Policies
-- Tillater alle (både innloggede og ikke-innloggede) å se sale_requests som skal vises på markedsplassen

-- Tillat alle å lese sale_requests med status "Mottatt" (disse vises på markedsplassen)
drop policy if exists "Anyone can view sale requests" on public.sale_requests;
create policy "Anyone can view sale requests"
  on public.sale_requests for select
  to anon
  using (status = 'Mottatt');

-- Tillat innloggede å lese sine egne sale_requests ELLER alle som har status "Mottatt"
drop policy if exists "Users can view sale requests" on public.sale_requests;
create policy "Users can view sale requests"
  on public.sale_requests for select to authenticated
  using ((select auth.uid()) = user_id OR status = 'Mottatt');

-- Tillat innloggede å lese storage-filene sine egne
drop policy if exists "Public read request images" on storage.objects;
create policy "Public read request images"
  on storage.objects for select
  to anon
  using (bucket_id = 'request-images');
