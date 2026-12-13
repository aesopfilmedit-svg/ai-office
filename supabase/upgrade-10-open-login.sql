-- ===== 升級 10：不用白名單也能登入 =====
-- 任何人用 Google 登入，都會自動建立角色（名字 = email @ 前面那段，造型隨機），坐在營火區。
-- 還沒被同意的人，只能看到跟「沒登入的訪客」一樣的畫面（名字、AI 狀態、工作標題），
-- 不能看專案、對話、成果，也不能連結 AI 或派工。
-- 管理員（members 裡 is_admin = true 的人）在網站右側「等你同意」按「同意」，對方就變成正式成員。
-- 在 Supabase 後台的 SQL Editor 貼上並執行。重複執行也沒關係。

-- 登入的人都能讀辦公室畫面需要的三張表（跟未登入訪客一樣）
drop policy if exists "signed in read profiles" on public.profiles;
create policy "signed in read profiles" on public.profiles for select to authenticated using (true);
drop policy if exists "signed in read agents" on public.agents;
create policy "signed in read agents" on public.agents for select to authenticated using (true);
drop policy if exists "signed in read tasks" on public.tasks;
create policy "signed in read tasks" on public.tasks for select to authenticated using (true);

-- 任何登入的人都能建立自己的角色
drop policy if exists "insert own profile" on public.profiles;
create policy "insert own profile" on public.profiles for insert with check (id = auth.uid());

-- 管理員看「等你同意」名單
create or replace function public.pending_members()
returns table (id uuid, display_name text, email text)
language sql stable security definer set search_path = public
as $$
  select p.id, p.display_name, u.email::text
  from public.profiles p join auth.users u on u.id = p.id
  where public.is_admin()
    and not exists (select 1 from public.members m where lower(m.email) = lower(u.email))
  order by p.created_at;
$$;
grant execute on function public.pending_members() to authenticated;

-- 管理員按「同意」
create or replace function public.approve_member(uid uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception '只有管理員可以同意'; end if;
  insert into public.members (email) select lower(email) from auth.users where id = uid
  on conflict (email) do nothing;
end $$;
grant execute on function public.approve_member(uuid) to authenticated;
