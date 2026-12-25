-- Isolated operator ledger. No contact data, triggers or campaign jobs.
create table public.jarvis_seo_events (
  event_key text primary key check (event_key ~ '^[a-z0-9:_-]{5,140}$'),
  prospect text not null check (prospect ~ '^[a-z0-9-]{2,70}$'),
  clinic text not null check (length(btrim(clinic)) between 2 and 90 and clinic !~ '[@<>]'),
  kind text not null check (kind in ('selected','approval','sent','reply','accepted','review','delivered','proposal','won','failure','refused','optout','qa')),
  source text not null check (source in ('gmail','jarvis','hermes','atlas','admin')),
  occurred_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  next_at date,
  check ((prospect like 'qa-%') = (kind = 'qa'))
);
alter table public.jarvis_seo_events enable row level security;
revoke all on public.jarvis_seo_events from public, anon, authenticated, service_role;
grant select,insert on public.jarvis_seo_events to service_role;
create index jarvis_seo_recent on public.jarvis_seo_events (occurred_at desc,event_key);
