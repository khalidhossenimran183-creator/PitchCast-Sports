-- Supabase Postgres schema for organizer BYOK Cloudflare Realtime TURN keys
-- Run this in your Supabase Dashboard -> SQL Editor

create table if not exists public.organizer_turn_keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  turn_token_id text not null,
  api_token_enc text not null,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security so users can never read other organizers' keys
alter table public.organizer_turn_keys enable row level security;

-- Lock down direct client access: all writes/reads happen via trusted server API routes
-- using the SUPABASE_SERVICE_ROLE_KEY (which bypasses RLS safely on the server).
-- No public/anon policy is granted, and authenticated users cannot read api_token_enc directly.
drop policy if exists "deny_direct_client_access" on public.organizer_turn_keys;
create policy "deny_direct_client_access"
  on public.organizer_turn_keys
  for all
  to anon, authenticated
  using (false)
  with check (false);

-- Optional helper trigger to keep updated_at fresh on updates
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_organizer_turn_keys_updated_at on public.organizer_turn_keys;
create trigger trg_organizer_turn_keys_updated_at
  before update on public.organizer_turn_keys
  for each row
  execute function public.set_updated_at();
