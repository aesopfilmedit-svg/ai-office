-- ===== 升級 2：只靠一台電腦（代跑主機）跑大家的 AI =====
-- 代跑主機 = members 裡 is_admin = true 的人（通常是你）。他電腦上的執行程式會替所有人跑。

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.members m
    where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')) and m.is_admin
  );
$$;
grant execute on function public.is_admin() to authenticated;

-- 「開放給別人派工」開關（預設關）
alter table public.profiles add column if not exists open_dispatch boolean not null default false;

-- 任務記下是誰派的
alter table public.tasks add column if not exists created_by uuid references auth.users(id) on delete set null default auth.uid();
alter table public.task_details add column if not exists dispatcher uuid references auth.users(id) on delete set null default auth.uid();

-- 代跑主機可以更新所有 AI 的狀態（上線、心跳）
drop policy if exists "update own agents" on public.agents;
create policy "update own agents" on public.agents for update
  using (owner = auth.uid() or public.is_admin())
  with check (owner = auth.uid() or public.is_admin());

-- 派工：自己的 AI，或主人有打開「開放給別人派工」的 AI
drop policy if exists "insert own tasks" on public.tasks;
create policy "insert own tasks" on public.tasks for insert with check (
  public.is_member() and created_by = auth.uid()
  and exists (
    select 1 from public.agents a
    where a.id = agent_id and a.owner = tasks.owner
      and (a.owner = auth.uid() or exists (select 1 from public.profiles p where p.id = a.owner and p.open_dispatch))
  )
);
-- 更新任務：AI 的主人、派工的人（取消用）、代跑主機
drop policy if exists "update own tasks" on public.tasks;
create policy "update own tasks" on public.tasks for update
  using (owner = auth.uid() or created_by = auth.uid() or public.is_admin())
  with check (exists (select 1 from public.agents a where a.id = agent_id and a.owner = tasks.owner));

-- 任務內容：AI 的主人、派工的人、代跑主機看得到；其他人看不到
drop policy if exists "owner reads details" on public.task_details;
create policy "owner reads details" on public.task_details for select
  using (owner = auth.uid() or dispatcher = auth.uid() or public.is_admin());
drop policy if exists "owner inserts details" on public.task_details;
create policy "owner inserts details" on public.task_details for insert with check (
  dispatcher = auth.uid()
  and exists (select 1 from public.tasks t where t.id = task_id and t.created_by = auth.uid() and t.owner = task_details.owner)
);
drop policy if exists "owner updates details" on public.task_details;
create policy "owner updates details" on public.task_details for update
  using (public.is_admin() or owner = auth.uid())
  with check (public.is_admin() or owner = auth.uid());

-- 連結 AI 帳號的請求：本人在網頁按「連結」，代跑主機產生登入網址，本人在自己的瀏覽器完成
create table if not exists public.link_requests (
  id bigint generated always as identity primary key,
  owner uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('claude','gemini','codex')),
  action text not null default 'link' check (action in ('link','unlink')),
  status text not null default 'pending' check (status in ('pending','working','need_code','done','failed','cancelled')),
  url text,
  user_code text,
  code_input text,
  message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.link_requests enable row level security;
drop policy if exists "read own link requests" on public.link_requests;
create policy "read own link requests" on public.link_requests for select using (owner = auth.uid() or public.is_admin());
drop policy if exists "insert own link requests" on public.link_requests;
create policy "insert own link requests" on public.link_requests for insert with check (owner = auth.uid() and public.is_member());
drop policy if exists "update own link requests" on public.link_requests;
create policy "update own link requests" on public.link_requests for update
  using (owner = auth.uid() or public.is_admin()) with check (owner = auth.uid() or public.is_admin());
grant select, insert, update on public.link_requests to authenticated;
do $$ begin alter publication supabase_realtime add table public.link_requests; exception when duplicate_object then null; end $$;

-- 還沒有任何管理員的話，把最早加入的成員（通常就是你）設成代跑主機
update public.members set is_admin = true
where not exists (select 1 from public.members where is_admin)
  and email = (select email from public.members order by added_at limit 1);
