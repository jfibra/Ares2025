-- One row per email the site sends, so the admin can see who was emailed and who has seen it.
-- `token` is the random id inside the email's tracking image and button link.
create table if not exists public.email_log (
  id             bigint      generated always as identity primary key,
  kind           text        not null check (char_length(kind) <= 40),
  email          text        not null check (char_length(email) <= 320),
  subject        text        not null,
  token          text        not null unique,
  sent_at        timestamptz not null default now(),
  -- Why it could not be sent; null when the mail account accepted it.
  error          text,
  -- First time the email was opened (its image was loaded); null until then.
  opened_at      timestamptz,
  last_opened_at timestamptz,
  open_count     integer     not null default 0,
  -- First time the button in the email was pressed.
  clicked_at     timestamptz
);
create index if not exists email_log_sent_at_idx on public.email_log (sent_at desc);
alter table public.email_log enable row level security;

notify pgrst, 'reload schema';
