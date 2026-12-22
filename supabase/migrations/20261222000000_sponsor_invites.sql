-- A developer registers as a sponsor themselves, through the private link in their sponsorship
-- letter: they choose Major or Minor, give their contact person and upload their logo. They then
-- pay the admin, and their logo goes on the public Sponsors page once the admin has the payment.

-- 'unpaid' until the admin confirms the payment. A sponsor the admin registers is 'paid' at once,
-- and so is every sponsor from before this column.
alter table public.sponsors
  add column if not exists payment_status text not null default 'paid' check (payment_status in ('unpaid', 'paid'));

-- One row per sponsorship letter sent: the private link in it, and the sponsor who used it.
create table if not exists public.sponsor_invites (
  id            uuid        primary key default gen_random_uuid(),
  token         text        not null unique check (char_length(token) between 20 and 64),
  company       text        not null check (char_length(company) <= 120),
  contact_name  text        not null default '' check (char_length(contact_name) <= 120),
  email         text        not null check (char_length(email) <= 2000),   -- every address the letter went to
  created_at    timestamptz not null default now(),
  sponsor_id    uuid        unique references public.sponsors (id) on delete set null,
  registered_at timestamptz
);
-- Only the server (secret key) reads and writes.
alter table public.sponsor_invites enable row level security;

notify pgrst, 'reload schema';
