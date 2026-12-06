-- ===== 升級 8：公司共用帳號（AI 坐在大圓桌） =====
alter table public.profiles add column if not exists is_company boolean not null default false;
-- 公司帳號不需要自己的「人」角色；它的 AI 開放給所有成員派工
update public.profiles set open_dispatch = true where is_company;
