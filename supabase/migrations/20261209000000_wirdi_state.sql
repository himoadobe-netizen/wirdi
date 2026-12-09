-- جدول مزامنة حالة «وِرْدي» بين الأجهزة (مصحوباً بحماية Row Level Security)
create table if not exists public.wirdi_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.wirdi_state enable row level security;

create policy "wirdi_state_select_own"
  on public.wirdi_state for select
  using (auth.uid() = user_id);

create policy "wirdi_state_insert_own"
  on public.wirdi_state for insert
  with check (auth.uid() = user_id);

create policy "wirdi_state_update_own"
  on public.wirdi_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
