-- ===== 升級 9：專案裡的任務對話 =====
-- 一個專案底下可以有很多對話；對話裡每一句指令就是一件派給 AI 的工作。
-- 成員都看得到對話、裡面的指令和 AI 的回覆（只有放進對話的工作才公開，其他工作維持只有本人看得到）。

create table if not exists public.conversations (
  id bigint generated always as identity primary key,
  project_id bigint not null references public.projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists conversations_project_idx on public.conversations (project_id, updated_at desc);
alter table public.conversations enable row level security;
drop policy if exists "members read conversations" on public.conversations;
create policy "members read conversations" on public.conversations for select using (public.is_member());
drop policy if exists "members add conversations" on public.conversations;
create policy "members add conversations" on public.conversations for insert with check (created_by = auth.uid() and public.is_member());
drop policy if exists "members edit conversations" on public.conversations;
create policy "members edit conversations" on public.conversations for update using (public.is_member()) with check (public.is_member());
grant select, insert, update on public.conversations to authenticated;

-- 每件工作屬於哪個對話
alter table public.tasks add column if not exists conversation_id bigint references public.conversations(id) on delete set null;
create index if not exists tasks_conversation_idx on public.tasks (conversation_id, created_at);

-- 放進對話的工作：所有成員都看得到指令和 AI 的回覆
drop policy if exists "members read conversation details" on public.task_details;
create policy "members read conversation details" on public.task_details for select using (
  public.is_member() and exists (select 1 from public.tasks t where t.id = task_id and t.conversation_id is not null)
);

-- 派進對話時：自動帶上對話所屬的專案，並把對話移到最上面
create or replace function public.conversation_touch() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.conversation_id is not null then
    select project_id into new.project_id from public.conversations where id = new.conversation_id;
    update public.conversations set updated_at = now() where id = new.conversation_id;
  end if;
  return new;
end $$;
drop trigger if exists tasks_conversation_touch on public.tasks;
create trigger tasks_conversation_touch before insert on public.tasks for each row execute function public.conversation_touch();

do $$ begin alter publication supabase_realtime add table public.conversations; exception when duplicate_object then null; end $$;
