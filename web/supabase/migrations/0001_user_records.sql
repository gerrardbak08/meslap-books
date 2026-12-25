-- 회원마다 자기 기록만 보고 고칠 수 있는 보관함.
-- 지운 기록도 data = null로 남겨 다른 기기가 지워진 것을 알 수 있게 한다.
create table public.user_records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (key ~ '^(mark|bookmark|place|finished)/' and length(key) <= 200),
  data jsonb check (pg_column_size(data) <= 65536),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

create index user_records_changes on public.user_records (user_id, updated_at);

-- 기기 시계는 틀릴 수 있어 바뀐 시각은 서버가 정한다.
create function public.touch_user_record() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger user_records_touch before insert or update on public.user_records
for each row execute function public.touch_user_record();

alter table public.user_records enable row level security;

create policy "own records: read" on public.user_records
  for select to authenticated using (user_id = (select auth.uid()));
create policy "own records: add" on public.user_records
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own records: change" on public.user_records
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.user_records from anon, authenticated;
grant select, insert, update on public.user_records to authenticated;
