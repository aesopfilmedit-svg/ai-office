-- AI 工作室資料庫結構
-- 在 Supabase 後台的 SQL Editor 貼上整份並執行。重複執行也沒關係。

-- ---------- 成員白名單 ----------
-- 只有這張表裡的 email 能看到辦公室的任何資料。
create table if not exists public.members (
  email text primary key,
  is_admin boolean not null default false,
  added_at timestamptz not null default now()
);
alter table public.members enable row level security;
-- 不開放任何人透過網頁讀寫這張表；只能在 Supabase 後台管理。

create or replace function public.is_member()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.members m
    where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ---------- 個人資料 ----------
-- accessory：角色族群（0 機器人、1 小貓、2 小狗、3 小熊、4 史萊姆、5 企鵝、6 蘑菇人、7 兔子）
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 20),
  accessory smallint not null default 0 check (accessory between 0 and 7),
  created_at timestamptz not null default now()
);
alter table public.profiles drop constraint if exists profiles_accessory_check;
alter table public.profiles add constraint profiles_accessory_check check (accessory between 0 and 7);
alter table public.profiles enable row level security;
drop policy if exists "members read profiles" on public.profiles;
create policy "members read profiles" on public.profiles for select using (public.is_member());
drop policy if exists "insert own profile" on public.profiles;
create policy "insert own profile" on public.profiles for insert with check (id = auth.uid() and public.is_member());
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- ---------- AI 帳號（每人最多 4 個：claude / gemini / gpt / codex） ----------
create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('claude','gemini','gpt','codex')),
  daily_limit int not null default 20 check (daily_limit between 0 and 500),
  last_seen timestamptz,            -- 本機執行程式的心跳
  runner_ready boolean not null default false, -- 這台電腦上有沒有設定好這個 AI
  created_at timestamptz not null default now(),
  unique (owner, kind)
);
alter table public.agents enable row level security;
drop policy if exists "members read agents" on public.agents;
create policy "members read agents" on public.agents for select using (public.is_member());
drop policy if exists "insert own agents" on public.agents;
create policy "insert own agents" on public.agents for insert with check (owner = auth.uid() and public.is_member());
drop policy if exists "update own agents" on public.agents;
create policy "update own agents" on public.agents for update using (owner = auth.uid()) with check (owner = auth.uid());

-- ---------- 任務（大家都看得到標題和時間） ----------
create table if not exists public.tasks (
  id bigint generated always as identity primary key,
  agent_id uuid not null references public.agents(id) on delete cascade,
  owner uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  status text not null default 'queued' check (status in ('queued','running','done','failed','cancelled')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  note text,                        -- 簡短狀態，例如失敗原因（不放工作內容）
  cost_usd numeric(10,4)            -- 若工具有回報花費就記下來
);
create index if not exists tasks_created_idx on public.tasks (created_at desc);
create index if not exists tasks_agent_idx on public.tasks (agent_id, status);
alter table public.tasks enable row level security;
drop policy if exists "members read tasks" on public.tasks;
create policy "members read tasks" on public.tasks for select using (public.is_member());
-- 只能替「自己的」AI 派工：別人不可能叫你的電腦做事。
drop policy if exists "insert own tasks" on public.tasks;
create policy "insert own tasks" on public.tasks for insert with check (
  owner = auth.uid() and public.is_member()
  and exists (select 1 from public.agents a where a.id = agent_id and a.owner = auth.uid())
);
drop policy if exists "update own tasks" on public.tasks;
create policy "update own tasks" on public.tasks for update using (owner = auth.uid()) with check (
  owner = auth.uid()
  and exists (select 1 from public.agents a where a.id = agent_id and a.owner = auth.uid())
);

-- ---------- 任務內容與結果（只有本人看得到） ----------
create table if not exists public.task_details (
  task_id bigint primary key references public.tasks(id) on delete cascade,
  owner uuid not null references auth.users(id) on delete cascade,
  prompt text not null check (char_length(prompt) <= 20000),
  result text
);
alter table public.task_details enable row level security;
drop policy if exists "owner reads details" on public.task_details;
create policy "owner reads details" on public.task_details for select using (owner = auth.uid());
drop policy if exists "owner inserts details" on public.task_details;
create policy "owner inserts details" on public.task_details for insert with check (
  owner = auth.uid() and exists (select 1 from public.tasks t where t.id = task_id and t.owner = auth.uid())
);
drop policy if exists "owner updates details" on public.task_details;
create policy "owner updates details" on public.task_details for update using (owner = auth.uid()) with check (owner = auth.uid());

-- ---------- 開放給登入的使用者（實際能讀寫什麼，仍由上面的規則決定） ----------
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles, public.agents, public.tasks, public.task_details to authenticated;
grant execute on function public.is_member() to authenticated;
revoke all on public.members from anon, authenticated;

-- ---------- 即時同步 ----------
do $$ begin alter publication supabase_realtime add table public.tasks; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.agents; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.profiles; exception when duplicate_object then null; end $$;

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

-- ---------- 把自己加進白名單 ----------
-- 把下面的 email 換成你登入用的 email，再執行這一行：
-- insert into public.members (email, is_admin) values ('you@example.com', true);

-- 剩餘額度（5 小時、每週）
alter table public.agents add column if not exists quota jsonb;
