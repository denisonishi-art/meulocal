-- Isolated inbound requests. No marketing enrollment or payment actions.
create table public.site_diagnostics (
 id uuid primary key default gen_random_uuid(),
 site text not null check(length(site)<=261 and site like 'https://%'),
 email text not null check(length(email) between 3 and 254),
 name text not null check(length(name) between 1 and 120),
 consent_at timestamptz not null default now(),
 state text not null default 'pending' check(state in ('pending','running','review','failed','delivered')),
 pdf_sha256 text check(pdf_sha256 ~ '^[0-9a-f]{64}$'),
 unique(site,email)
);
alter table public.site_diagnostics enable row level security;
revoke all on public.site_diagnostics from public,anon,authenticated,service_role;
grant select,insert,update(state,pdf_sha256) on public.site_diagnostics to service_role;
