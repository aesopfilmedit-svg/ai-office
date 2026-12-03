-- 剩餘額度：執行程式會把每個 AI 的「5 小時」和「每週」額度寫在這裡
alter table public.agents add column if not exists quota jsonb;
