-- Apply after 20261225190000. Existing rows and (site,email) uniqueness are unchanged.
-- Keep the key below the B-tree entry limit even with a 254-character UTF-8 email.
alter table public.site_diagnostics
  drop constraint site_diagnostics_site_check,
  add constraint site_diagnostics_site_check
    check (octet_length(site) <= 1500 and site like 'https://%'),
  add column rate_key text check (rate_key is null);

-- Only this form uses these counters. No global RPC or additional service is required.
create table public.site_diagnostic_limits (
  key_hash text primary key,
  hits timestamptz[] not null,
  last_seen timestamptz not null
);
create index site_diagnostic_limits_expiry on public.site_diagnostic_limits(last_seen);
alter table public.site_diagnostic_limits enable row level security;
revoke all on public.site_diagnostic_limits from public, anon, authenticated, service_role;

create function public.limit_site_diagnostic()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  stamp timestamptz := clock_timestamp();
  attempts integer;
begin
  -- During a rolling upgrade the previous route omits rate_key. Keep it bounded too.
  if new.rate_key is not null and new.rate_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid rate key' using errcode = '22023';
  end if;

  -- Bounded cleanup, without a scheduler. Never wait on another active counter.
  delete from public.site_diagnostic_limits where key_hash in (
    select key_hash from public.site_diagnostic_limits
    where last_seen < stamp - interval '1 hour'
    order by last_seen limit 32 for update skip locked
  );

  -- The upsert serializes requests per key. A rejected write rolls back its own hit.
  insert into public.site_diagnostic_limits as lim(key_hash, hits, last_seen)
  values (coalesce(new.rate_key, 'legacy'), array[stamp], stamp)
  on conflict (key_hash) do update set
    hits = array(select hit from unnest(lim.hits) as hit
                 where hit > stamp - interval '60 seconds') || excluded.hits,
    last_seen = greatest(lim.last_seen, excluded.last_seen)
  returning cardinality(hits) into attempts;

  if attempts > 5 then
    raise exception 'Diagnostic rate limit exceeded' using errcode = 'PT429';
  end if;
  new.rate_key := null; -- Never attach the caller hash to the diagnostic.
  return new;
end;
$$;
revoke all on function public.limit_site_diagnostic() from public, anon, authenticated, service_role;
create trigger enforce_site_diagnostic_limit
  before insert on public.site_diagnostics
  for each row execute function public.limit_site_diagnostic();
