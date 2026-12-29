create table if not exists public.registrations (
  id bigint generated always as identity primary key,
  full_name text not null check (char_length(trim(full_name)) between 2 and 100),
  phone text not null check (phone ~ '^05[0-9]{8}$'),
  created_at timestamptz not null default now()
);

alter table public.registrations enable row level security;

-- Public browser access stays closed. Netlify writes with the server-only service role key.
revoke all on table public.registrations from anon, authenticated;
