-- ===== 升級 7：專案與成果牆 =====
-- projects：專案（成員都看得到，任何成員都能新增）
create table if not exists public.projects (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 40),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.projects enable row level security;
drop policy if exists "members read projects" on public.projects;
create policy "members read projects" on public.projects for select using (public.is_member());
drop policy if exists "members add projects" on public.projects;
create policy "members add projects" on public.projects for insert with check (created_by = auth.uid() and public.is_member());
drop policy if exists "creator edits projects" on public.projects;
create policy "creator edits projects" on public.projects for update using (created_by = auth.uid() or public.is_admin()) with check (public.is_member());
grant select, insert, update on public.projects to authenticated;

-- 每件工作屬於哪個專案
alter table public.tasks add column if not exists project_id bigint references public.projects(id) on delete set null;
create index if not exists tasks_project_idx on public.tasks (project_id, created_at desc);

-- task_outputs：做完的成果（圖、影片網址或檔案、文字摘要）。登入的成員都看得到，沒登入的訪客看不到。
create table if not exists public.task_outputs (
  task_id bigint primary key references public.tasks(id) on delete cascade,
  owner uuid not null references auth.users(id) on delete cascade,
  project_id bigint references public.projects(id) on delete set null,
  title text,
  items jsonb not null default '[]'::jsonb,   -- [{type:'image'|'video'|'audio'|'link', path? (儲存空間 outputs), url?}]
  summary text,
  created_at timestamptz not null default now()
);
create index if not exists task_outputs_project_idx on public.task_outputs (project_id, created_at desc);
create index if not exists task_outputs_created_idx on public.task_outputs (created_at desc);
alter table public.task_outputs enable row level security;
drop policy if exists "members read outputs" on public.task_outputs;
create policy "members read outputs" on public.task_outputs for select using (public.is_member());
grant select on public.task_outputs to authenticated;
-- 把工作改到別的專案時，成果也跟著改（只有工作主人能改工作）
create or replace function public.sync_output_project() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.project_id is distinct from old.project_id then
    update public.task_outputs set project_id = new.project_id where task_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists tasks_project_sync on public.tasks;
create trigger tasks_project_sync after update of project_id on public.tasks for each row execute function public.sync_output_project();

-- 成果檔案的儲存空間（代跑程式把成品下載後存在這裡，網址不會過期）
insert into storage.buckets (id, name, public, file_size_limit) values ('outputs', 'outputs', false, 209715200)
on conflict (id) do nothing;
drop policy if exists "members read outputs files" on storage.objects;
create policy "members read outputs files" on storage.objects for select to authenticated using (bucket_id = 'outputs' and public.is_member());

do $$ begin alter publication supabase_realtime add table public.projects; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.task_outputs; exception when duplicate_object then null; end $$;

-- 代跑主機（管理員）寫入成果
drop policy if exists "admin writes outputs" on public.task_outputs;
create policy "admin writes outputs" on public.task_outputs for all using (public.is_admin()) with check (public.is_admin());
grant insert, update, delete on public.task_outputs to authenticated;
drop policy if exists "admin uploads outputs files" on storage.objects;
create policy "admin uploads outputs files" on storage.objects for insert to authenticated with check (bucket_id = 'outputs' and public.is_admin());
drop policy if exists "admin updates outputs files" on storage.objects;
create policy "admin updates outputs files" on storage.objects for update to authenticated using (bucket_id = 'outputs' and public.is_admin());
