-- حسابات «اسم + رمز» بلا بريد (مطبّقة على المشروع lnipyhvrrluusplhewiz). الجداول مغلقة كلياً على anon،
-- والوصول فقط عبر دوال security definer تتحقق من المفتاح (PBKDF2 يُحسب في المتصفح؛ يُخزَّن هنا SHA-256 له).
-- ١٠ محاولات خاطئة ← قفل الحساب ١٥ دقيقة. الدوال لا ترفع استثناءً عند الفشل (كي لا يُتراجع عن عدّاد المحاولات).
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.wirdi_accounts (
  name text primary key check (char_length(name) between 2 and 40),
  key_hash text not null,
  created_at timestamptz not null default now(),
  fails int not null default 0,
  locked_until timestamptz
);
create table if not exists public.wirdi_cloud (
  name text not null references public.wirdi_accounts(name) on delete cascade,
  tbl text not null check (tbl in ('wirdi_state', 'hub_state')),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (name, tbl)
);
alter table public.wirdi_accounts enable row level security;
alter table public.wirdi_cloud enable row level security;
revoke all on public.wirdi_accounts, public.wirdi_cloud from anon, authenticated;

create or replace function public.wirdi_check(p_name text, p_key text)
returns text language plpgsql security definer set search_path = '' as $$
declare a public.wirdi_accounts%rowtype;
begin
  select * into a from public.wirdi_accounts where name = p_name for update;
  if not found then return 'none'; end if;
  if a.locked_until is not null and a.locked_until > now() then return 'locked'; end if;
  if a.key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex') then
    if a.fails <> 0 or a.locked_until is not null then
      update public.wirdi_accounts set fails = 0, locked_until = null where name = p_name;
    end if;
    return 'ok';
  end if;
  update public.wirdi_accounts
     set fails = case when a.fails + 1 >= 10 then 0 else a.fails + 1 end,
         locked_until = case when a.fails + 1 >= 10 then now() + interval '15 minutes' else null end
   where name = p_name;
  return 'bad';
end $$;

create or replace function public.wirdi_register(p_name text, p_key text)
returns text language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  if p_name is null or char_length(trim(p_name)) < 2 or char_length(p_key) <> 64 then return 'invalid'; end if;
  r := public.wirdi_check(p_name, p_key);
  if r = 'none' then
    insert into public.wirdi_accounts(name, key_hash) values (p_name, encode(extensions.digest(p_key, 'sha256'), 'hex'));
    return 'created';
  end if;
  if r = 'bad' then return 'taken'; end if;
  return r;
end $$;

create or replace function public.wirdi_login(p_name text, p_key text)
returns text language sql security definer set search_path = '' as $$ select public.wirdi_check(p_name, p_key) $$;

drop function if exists public.wirdi_get(text, text, text);
create function public.wirdi_get(p_name text, p_key text, p_tbl text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r text; c public.wirdi_cloud%rowtype;
begin
  r := public.wirdi_check(p_name, p_key);
  if r <> 'ok' then return jsonb_build_object('error', r); end if;
  select * into c from public.wirdi_cloud where name = p_name and tbl = p_tbl;
  if not found then return jsonb_build_object('empty', true); end if;
  return jsonb_build_object('data', c.data, 'updated_at', c.updated_at);
end $$;

drop function if exists public.wirdi_put(text, text, text, jsonb);
create function public.wirdi_put(p_name text, p_key text, p_tbl text, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r text; ts timestamptz := now();
begin
  r := public.wirdi_check(p_name, p_key);
  if r <> 'ok' then return jsonb_build_object('error', r); end if;
  if p_tbl not in ('wirdi_state', 'hub_state') then return jsonb_build_object('error', 'table'); end if;
  insert into public.wirdi_cloud(name, tbl, data, updated_at) values (p_name, p_tbl, p_data, ts)
  on conflict (name, tbl) do update set data = excluded.data, updated_at = excluded.updated_at;
  return jsonb_build_object('updated_at', ts);
end $$;

revoke all on function public.wirdi_check(text, text) from public, anon, authenticated;
grant execute on function public.wirdi_register(text, text), public.wirdi_login(text, text),
  public.wirdi_get(text, text, text), public.wirdi_put(text, text, text, jsonb) to anon, authenticated;
