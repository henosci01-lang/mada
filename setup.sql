-- ============================================================
--  مدى — إعداد قاعدة البيانات
--  شغّلي الملف ده كله مرة واحدة في Supabase → SQL Editor → Run
-- ============================================================

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  name text,
  name_en text,
  role text not null default 'writer' check (role in ('owner','editor','writer')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.invites (
  email text primary key,
  role text not null default 'writer',
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  parent_id uuid references public.categories(id) on delete cascade,
  sort int not null default 0,
  visible boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.series (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  "desc" text,
  cover text,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  title text not null,
  excerpt text,
  cover text,
  section_id uuid references public.categories(id) on delete set null,
  sub_id uuid references public.categories(id) on delete set null,
  series_id uuid references public.series(id) on delete set null,
  episode int,
  author_name text,
  author_id uuid references public.profiles(id) on delete set null,
  body jsonb not null default '[]'::jsonb,
  status text not null default 'draft' check (status in ('draft','review','published','archived')),
  read_minutes int not null default 5,
  likes int not null default 0,
  published_at timestamptz,
  reviewer_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists articles_status_idx on public.articles(status, published_at desc);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles(id) on delete cascade,
  name text,
  text text not null,
  approved boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.suggestions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  "desc" text,
  type text default 'موضوع',
  votes int not null default 0,
  status text not null default 'approved',
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value jsonb
);

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid() and active), 'anon')
$$;

create or replace function public.is_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role() in ('owner','editor')
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text;
begin
  select role into r from public.invites where lower(email) = lower(new.email);
  insert into public.profiles (id, email, name, role, active)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)),
          coalesce(r,'writer'), r is not null)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles   enable row level security;
alter table public.invites    enable row level security;
alter table public.categories enable row level security;
alter table public.series     enable row level security;
alter table public.articles   enable row level security;
alter table public.comments   enable row level security;
alter table public.suggestions enable row level security;
alter table public.settings   enable row level security;

drop policy if exists p_profiles_sel on public.profiles;
create policy p_profiles_sel on public.profiles for select
  using (id = auth.uid() or public.is_editor());
drop policy if exists p_profiles_upd on public.profiles;
create policy p_profiles_upd on public.profiles for update
  using (public.my_role() = 'owner') with check (public.my_role() = 'owner');

drop policy if exists p_invites_all on public.invites;
create policy p_invites_all on public.invites for all
  using (public.is_editor()) with check (public.is_editor());

drop policy if exists p_cat_sel on public.categories;
create policy p_cat_sel on public.categories for select using (true);
drop policy if exists p_cat_wr on public.categories;
create policy p_cat_wr on public.categories for all
  using (public.is_editor()) with check (public.is_editor());

drop policy if exists p_ser_sel on public.series;
create policy p_ser_sel on public.series for select using (true);
drop policy if exists p_ser_wr on public.series;
create policy p_ser_wr on public.series for all
  using (public.is_editor()) with check (public.is_editor());

drop policy if exists p_set_sel on public.settings;
create policy p_set_sel on public.settings for select using (true);
drop policy if exists p_set_wr on public.settings;
create policy p_set_wr on public.settings for all
  using (public.is_editor()) with check (public.is_editor());

drop policy if exists p_art_sel on public.articles;
create policy p_art_sel on public.articles for select
  using (status = 'published' or public.is_editor() or author_id = auth.uid());

drop policy if exists p_art_ins on public.articles;
create policy p_art_ins on public.articles for insert
  with check (public.my_role() in ('owner','editor','writer')
              and (author_id = auth.uid() or public.is_editor()));

drop policy if exists p_art_upd on public.articles;
create policy p_art_upd on public.articles for update
  using (public.is_editor() or (author_id = auth.uid() and status <> 'published'))
  with check (public.is_editor() or (author_id = auth.uid() and status in ('draft','review')));

drop policy if exists p_art_del on public.articles;
create policy p_art_del on public.articles for delete using (public.is_editor());

drop policy if exists p_cmt_sel on public.comments;
create policy p_cmt_sel on public.comments for select using (approved or public.is_editor());
drop policy if exists p_cmt_ins on public.comments;
create policy p_cmt_ins on public.comments for insert with check (true);
drop policy if exists p_cmt_wr on public.comments;
create policy p_cmt_wr on public.comments for update using (public.is_editor()) with check (public.is_editor());
drop policy if exists p_cmt_del on public.comments;
create policy p_cmt_del on public.comments for delete using (public.is_editor());

drop policy if exists p_sug_sel on public.suggestions;
create policy p_sug_sel on public.suggestions for select using (true);
drop policy if exists p_sug_ins on public.suggestions;
create policy p_sug_ins on public.suggestions for insert with check (true);
drop policy if exists p_sug_wr on public.suggestions;
create policy p_sug_wr on public.suggestions for all
  using (public.is_editor()) with check (public.is_editor());

insert into storage.buckets (id, name, public)
values ('media','media',true)
on conflict (id) do nothing;

drop policy if exists p_media_read on storage.objects;
create policy p_media_read on storage.objects for select
  using (bucket_id = 'media');
drop policy if exists p_media_write on storage.objects;
create policy p_media_write on storage.objects for insert
  with check (bucket_id = 'media' and auth.role() = 'authenticated');
drop policy if exists p_media_upd on storage.objects;
create policy p_media_upd on storage.objects for update
  using (bucket_id = 'media' and auth.role() = 'authenticated');

insert into public.settings (key, value) values
  ('siteName', '"مدى"'::jsonb),
  ('tagline',  '"منصة الفريق العلمي"'::jsonb),
  ('palette',  '"navy"'::jsonb)
on conflict (key) do nothing;

insert into public.categories (name, parent_id, sort)
select 'مقالات', null, 0
where not exists (select 1 from public.categories where name = 'مقالات' and parent_id is null);

insert into public.categories (name, parent_id, sort)
select v.n, (select id from public.categories where name='مقالات' and parent_id is null), v.s
from (values ('فيزياء',0),('نانو تكنولوجي',1),('بيولوجي',2),('سبيس',3)) as v(n,s)
where not exists (select 1 from public.categories c2 where c2.name = v.n);

insert into public.categories (name, parent_id, sort)
select 'قصص', null, 1
where not exists (select 1 from public.categories where name = 'قصص' and parent_id is null);

insert into public.categories (name, parent_id, sort)
select 'بوستات سوشيال', null, 2
where not exists (select 1 from public.categories where name = 'بوستات سوشيال' and parent_id is null);

-- بعد ما تعملي حسابك من لوحة التحكم، شغّلي ده عشان تبقى المسؤولة:
-- update public.profiles set role='owner', active=true
--   where id = (select id from auth.users order by created_at limit 1);
