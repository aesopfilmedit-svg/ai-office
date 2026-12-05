-- ===== 升級 6：有連結的人都能觀看（唯讀），登入的成員才能操作 =====
-- 沒登入的訪客（anon）只能「讀」辦公室畫面需要的三張表：成員名字與角色、AI 狀態、工作標題與進度。
-- 工作內容與結果（task_details）、上傳的檔案、成員名單都不開放。所有新增、修改仍然只限登入的成員。
grant usage on schema public to anon;
grant select on public.profiles, public.agents, public.tasks to anon;

drop policy if exists "public read profiles" on public.profiles;
create policy "public read profiles" on public.profiles for select to anon using (true);
drop policy if exists "public read agents" on public.agents;
create policy "public read agents" on public.agents for select to anon using (true);
drop policy if exists "public read tasks" on public.tasks;
create policy "public read tasks" on public.tasks for select to anon using (true);

-- 想關掉公開觀看時，執行下面三行即可：
-- revoke select on public.profiles, public.agents, public.tasks from anon;
-- drop policy "public read profiles" on public.profiles; drop policy "public read agents" on public.agents;
-- drop policy "public read tasks" on public.tasks;
