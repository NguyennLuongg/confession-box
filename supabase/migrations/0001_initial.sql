-- Confession Box schema. Run this in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.confessions (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('Tình yêu','Học tập','Gia đình','Bạn bè','Cuộc sống','Khác')),
  content text not null check (char_length(content) between 10 and 1200),
  status text not null default 'pending' check (status in ('pending','approved','rejected','hidden')),
  reactions_count integer not null default 0 check (reactions_count >= 0),
  comments_count integer not null default 0 check (comments_count >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  confession_id uuid not null references public.confessions(id) on delete cascade,
  content text not null check (char_length(content) between 2 and 500),
  status text not null default 'pending' check (status in ('pending','approved','rejected','hidden')),
  created_at timestamptz not null default now()
);

create table if not exists public.reactions (
  id uuid primary key default gen_random_uuid(),
  confession_id uuid not null references public.confessions(id) on delete cascade,
  visitor_key text not null check (char_length(visitor_key) between 16 and 100),
  kind text not null check (kind in ('heart','hug','spark')),
  created_at timestamptz not null default now(),
  unique(confession_id, visitor_key, kind)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  confession_id uuid not null references public.confessions(id) on delete cascade,
  reason text not null,
  status text not null default 'open' check (status in ('open','reviewed','dismissed')),
  created_at timestamptz not null default now()
);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.request_limits (
  id text primary key,
  window_started_at timestamptz not null,
  request_count integer not null default 0
);

create index if not exists confessions_public_feed_idx on public.confessions(status, created_at desc);
create index if not exists comments_confession_idx on public.comments(confession_id, created_at desc);
create index if not exists reports_status_idx on public.reports(status, created_at desc);

alter table public.confessions enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;
alter table public.reports enable row level security;
alter table public.admin_users enable row level security;
alter table public.request_limits enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.admin_users where user_id = auth.uid()); $$;

-- Public users can only read approved content.
drop policy if exists "public read approved confessions" on public.confessions;
create policy "public read approved confessions" on public.confessions for select to anon, authenticated using (status = 'approved' or public.is_admin());
-- New confessions are inserted only by the server-side Edge Function.
drop policy if exists "admins manage confessions" on public.confessions;
create policy "admins manage confessions" on public.confessions for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Public users can read approved comments and submit pending comments.
drop policy if exists "public read approved comments" on public.comments;
create policy "public read approved comments" on public.comments for select to anon, authenticated using (status = 'approved' or public.is_admin());
drop policy if exists "public submit pending comments" on public.comments;
create policy "public submit pending comments" on public.comments for insert to anon, authenticated with check (status = 'pending');
drop policy if exists "admins manage comments" on public.comments;
create policy "admins manage comments" on public.comments for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Reaction writes happen through an RPC with a browser-generated random visitor key.
create or replace function public.toggle_reaction(p_confession_id uuid, p_kind text, p_visitor_key text)
returns boolean language plpgsql security definer set search_path = public
as $$
declare removed boolean;
begin
  if p_kind not in ('heart','hug','spark') or length(p_visitor_key) < 16 or length(p_visitor_key) > 100 then
    raise exception 'Invalid reaction';
  end if;
  if not exists(select 1 from public.confessions where id = p_confession_id and status = 'approved') then
    raise exception 'Confession unavailable';
  end if;
  delete from public.reactions where confession_id = p_confession_id and visitor_key = p_visitor_key and kind = p_kind;
  removed := found;
  if not removed then
    insert into public.reactions(confession_id, visitor_key, kind) values(p_confession_id, p_visitor_key, p_kind);
  end if;
  update public.confessions set reactions_count = (select count(*) from public.reactions where confession_id = p_confession_id) where id = p_confession_id;
  return not removed;
end; $$;
grant execute on function public.toggle_reaction(uuid,text,text) to anon, authenticated;

-- Only administrators can inspect and manage reports and administrator roster.
drop policy if exists "admins manage reports" on public.reports;
create policy "admins manage reports" on public.reports for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins read roster" on public.admin_users;
create policy "admins read roster" on public.admin_users for select to authenticated using (public.is_admin());
-- request_limits is intentionally inaccessible from browser clients; Edge Functions use service role.

create or replace function public.bump_comment_count()
returns trigger language plpgsql security definer set search_path = public
as $$ begin
  if tg_op = 'INSERT' and new.status = 'approved' then
    update public.confessions set comments_count = comments_count + 1 where id = new.confession_id;
  elsif tg_op = 'UPDATE' and old.status <> 'approved' and new.status = 'approved' then
    update public.confessions set comments_count = comments_count + 1 where id = new.confession_id;
  elsif tg_op = 'UPDATE' and old.status = 'approved' and new.status <> 'approved' then
    update public.confessions set comments_count = greatest(0, comments_count - 1) where id = new.confession_id;
  end if;
  return new;
end; $$;
drop trigger if exists comments_count_after_approval on public.comments;
create trigger comments_count_after_approval after insert or update of status on public.comments for each row execute function public.bump_comment_count();
