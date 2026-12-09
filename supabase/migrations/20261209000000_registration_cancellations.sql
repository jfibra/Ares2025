-- Cancellations. The admin can cancel a registration at any payment stage, or cancel one person
-- of a couple who were both joining. A whole cancellation removes the registration (its slot
-- opens again and the person may register again later); a one-person cancellation leaves the
-- registration in place for the person still joining. Either way a row is kept here, with what
-- had been paid for the people cancelled, so the admin can refund it and tick it off.
create table if not exists public.registration_cancellations (
  id               bigint      generated always as identity primary key,
  registration_id  bigint      not null,                              -- no foreign key: a whole cancellation deletes that row
  scope            text        not null check (scope in ('full', 'partial')),
  name             text        not null,                              -- the name on the LR record
  email            text        not null,
  team             text        not null,
  team_leader_id   bigint,
  team_leader_name text,
  cancelled_people text        not null,                              -- who is no longer joining
  people_cancelled smallint    not null check (people_cancelled in (1, 2)),
  still_joining    text,                                              -- for a couple: the person who stays registered
  payment_status   text        not null,                              -- where the payment stood when it was cancelled
  refund_due       numeric(12, 2) not null default 0 check (refund_due >= 0),  -- what had been paid for the people cancelled
  refunded_at      timestamptz,
  refunded_by      text,
  reason           text        check (reason is null or char_length(reason) <= 500),
  cancelled_by     text        not null,
  cancelled_at     timestamptz not null default now(),
  snapshot         jsonb       not null                               -- the registration as it was, for reference
);
create index if not exists registration_cancellations_cancelled_at on public.registration_cancellations (cancelled_at desc);
alter table public.registration_cancellations enable row level security;

notify pgrst, 'reload schema';
