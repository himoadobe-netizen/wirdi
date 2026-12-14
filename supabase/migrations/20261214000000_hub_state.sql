-- جدول مزامنة بيانات «رحلتي» (الأذكار، الفيديوهات، انضباطي، المهام، السلاسل المخصصة)
create table if not exists public.hub_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.hub_state enable row level security;

create policy "hub_state_select_own"
  on public.hub_state for select
  using (auth.uid() = user_id);

create policy "hub_state_insert_own"
  on public.hub_state for insert
  with check (auth.uid() = user_id);

create policy "hub_state_update_own"
  on public.hub_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
