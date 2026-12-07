-- The developers sponsoring ARES 2027, shown on the public Sponsors page.
-- The admin registers each one from the dashboard (Sponsors): 3 co-presentors, 15 major and
-- 15 minor sponsors at most. The server checks those limits before it adds a row.
create table if not exists public.sponsors (
  id             uuid        primary key default gen_random_uuid(),
  category       text        not null check (category in ('co_presentor', 'major', 'minor')),
  developer_name text        not null check (char_length(developer_name) between 2 and 120),
  logo_path      text        not null,                                   -- file in the public "sponsor-logos" bucket
  contact_email  text        not null check (char_length(contact_email) <= 320),
  contact_number text        not null check (char_length(contact_number) <= 30),
  created_at     timestamptz not null default now()
);
create index if not exists sponsors_category_created_at on public.sponsors (category, created_at);
-- Only the server (secret key) reads and writes; the page gets the name and logo from it.
alter table public.sponsors enable row level security;

-- Public storage for the logos, which anyone visiting the Sponsors page may see: 3 MB, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sponsor-logos', 'sponsor-logos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

notify pgrst, 'reload schema';
