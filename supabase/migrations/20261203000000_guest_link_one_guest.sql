-- A team leader's own guest link (/guest/<code>) is for one guest only. The code a guest
-- registered through is kept on their registration: once a registration holds a code, that link
-- accepts nobody else (the unique index also stops two people registering through it at the
-- same moment). The guest who used it can still open it to see how to pay and send a receipt.
-- If that registration is removed, the link is free again.
alter table public.registrations add column if not exists guest_link_code text;
create unique index if not exists registrations_guest_link_code_key
  on public.registrations (guest_link_code) where guest_link_code is not null;

-- Guests who already registered through a team leader's link used that leader's current link.
-- (Only when one guest came through it; a link that already brought several is left open.)
update public.registrations r
set guest_link_code = tl.guest_code
from public.team_leaders tl
where r.guest_of_team_leader_id = tl.id
  and r.guest_type is not null
  and r.guest_link_code is null
  and tl.guest_code is not null
  and (select count(*) from public.registrations x where x.guest_of_team_leader_id = tl.id and x.guest_type is not null) = 1;

notify pgrst, 'reload schema';
