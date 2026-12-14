-- إعداد مشروع Supabase جديد لـ «وِرْدي/رحلتي»: الصقه كله في SQL Editor ثم Run (آمن للتكرار)

-- ===== 20261209000000_wirdi_state.sql =====
-- جدول مزامنة حالة «وِرْدي» بين الأجهزة (مصحوباً بحماية Row Level Security)
create table if not exists public.wirdi_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.wirdi_state enable row level security;

drop policy if exists "wirdi_state_select_own" on public.wirdi_state;
create policy "wirdi_state_select_own"
  on public.wirdi_state for select
  using (auth.uid() = user_id);

drop policy if exists "wirdi_state_insert_own" on public.wirdi_state;
create policy "wirdi_state_insert_own"
  on public.wirdi_state for insert
  with check (auth.uid() = user_id);

drop policy if exists "wirdi_state_update_own" on public.wirdi_state;
create policy "wirdi_state_update_own"
  on public.wirdi_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ===== 20261214000000_hub_state.sql =====
-- جدول مزامنة بيانات «رحلتي» (الأذكار، الفيديوهات، انضباطي، المهام، السلاسل المخصصة)
create table if not exists public.hub_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.hub_state enable row level security;

drop policy if exists "hub_state_select_own" on public.hub_state;
create policy "hub_state_select_own"
  on public.hub_state for select
  using (auth.uid() = user_id);

drop policy if exists "hub_state_insert_own" on public.hub_state;
create policy "hub_state_insert_own"
  on public.hub_state for insert
  with check (auth.uid() = user_id);

drop policy if exists "hub_state_update_own" on public.hub_state;
create policy "hub_state_update_own"
  on public.hub_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
