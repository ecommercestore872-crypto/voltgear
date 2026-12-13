-- Product page extras. key = product slug, or '*' for the whole store. Additive only.
create table if not exists public.pdp_extras (
  key text primary key,
  count_enabled boolean not null default false,
  base_count integer not null default 0 check (base_count >= 0),
  counted_since timestamptz not null default now(),
  panels_enabled boolean not null default false,
  panels jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
-- No policies: only the server (service role) can read or write.
alter table public.pdp_extras enable row level security;
