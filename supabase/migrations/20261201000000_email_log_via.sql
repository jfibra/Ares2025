-- Which mail account carried each email: 'primary' (the first account) or 'fallback' (the
-- second one, used when the first refuses or fails). Old rows are null, which means primary.
alter table public.email_log add column if not exists via text;
