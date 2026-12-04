-- ===== 升級 5：產圖／產影片（參數、範例圖、先估點數再確認）=====
-- 這個檔案也包含升級 4（接力）的內容，可以只執行這一個。
-- 一件工作可以分成好幾步（chain），每一步交給一個 AI；前一步做完，下一步才開始。
alter table public.tasks add column if not exists chain bigint;          -- 同一串接力的編號
alter table public.tasks add column if not exists step smallint;         -- 第幾步（從 1 開始）
alter table public.tasks add column if not exists steps smallint;        -- 總共幾步
alter table public.tasks add column if not exists handoffs smallint not null default 0; -- 額度不足交接過幾次
create index if not exists tasks_chain_idx on public.tasks (chain, step);
-- 新狀態 waiting：排好了，等前一步做完
alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks add constraint tasks_status_check check (status in ('waiting','queued','review','running','done','failed','cancelled'));
-- 額度用完時的交接順序，例如 ["claude","codex"]（每個人自己設定）
alter table public.profiles add column if not exists handoff_order jsonb;
-- 調整接力：派工的人、這一步 AI 的主人都能改；改給別人的 AI 時，對方要有「開放給別人派工」
drop policy if exists "update own tasks" on public.tasks;
create policy "update own tasks" on public.tasks for update
  using (owner = auth.uid() or created_by = auth.uid() or public.is_admin())
  with check (exists (
    select 1 from public.agents a where a.id = agent_id and a.owner = tasks.owner
      and (a.owner = auth.uid() or public.is_admin() or tasks.created_by = auth.uid() and exists (select 1 from public.profiles p where p.id = a.owner and p.open_dispatch))
  ));
drop policy if exists "owner updates details" on public.task_details;
create policy "owner updates details" on public.task_details for update
  using (public.is_admin() or owner = auth.uid() or dispatcher = auth.uid())
  with check (public.is_admin() or owner = auth.uid() or dispatcher = auth.uid());

-- 產圖／產影片的設定（平台、模型、比例、張數、秒數、點數上限、範例圖、估價結果、是否已確認）
alter table public.tasks add column if not exists spec jsonb;

-- 範例圖、參考檔：存在私人的 attachments 空間，每個人放在自己的資料夾
insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 52428800)
on conflict (id) do nothing;
drop policy if exists "members upload own attachments" on storage.objects;
create policy "members upload own attachments" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and public.is_member() and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "read own attachments" on storage.objects;
create policy "read own attachments" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists "delete own attachments" on storage.objects;
create policy "delete own attachments" on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);
