create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  key_hash text not null unique
);
create table public.records (
  space_id uuid not null references public.spaces(id) on delete cascade,
  col text not null check (col in ('poems','state','air','notes')),
  id text not null check (length(id) between 1 and 200),
  value jsonb,
  changed_at bigint not null,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (space_id, col, id),
  check (value is null or pg_column_size(value) < 300000)
);
create index records_space_updated on public.records (space_id, updated_at);
alter table public.spaces enable row level security;
alter table public.records enable row level security;
revoke all on public.spaces, public.records from public, anon, authenticated;

create function public.space_of(p_key text) returns uuid language plpgsql stable security definer set search_path = '' as $f$
declare s uuid;
begin
  select id into s from public.spaces where key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  if s is null then raise sqlstate 'PT403' using message = 'bad_key'; end if;
  return s;
end $f$;

create function public.sync_pull(p_key text, p_since timestamptz default null)
returns table (col text, id text, value jsonb, updated_at timestamptz)
language sql stable security definer set search_path = '' as $f$
  select r.col, r.id, r.value, r.updated_at from public.records r
  where r.space_id = public.space_of(p_key) and (p_since is null or r.updated_at > p_since)
  order by r.updated_at limit 500
$f$;

create function public.sync_push(p_key text, p_rows jsonb)
returns table (col text, id text, value jsonb)
language plpgsql security definer set search_path = '' as $f$
#variable_conflict use_column
declare s uuid := public.space_of(p_key);
begin
  if jsonb_array_length(p_rows) > 100 then raise sqlstate 'PT413' using message = 'too_many_rows'; end if;
  return query
  insert into public.records as r (space_id, col, id, value, changed_at)
  select s, x->>'col', x->>'id', nullif(x->'value', 'null'::jsonb), (x->>'changed_at')::bigint from jsonb_array_elements(p_rows) x
  on conflict (space_id, col, id) do update set
    value = case when excluded.changed_at >= r.changed_at then excluded.value else r.value end,
    changed_at = greatest(excluded.changed_at, r.changed_at),
    updated_at = clock_timestamp()
  returning r.col, r.id, r.value;
end $f$;

revoke execute on function public.space_of(text), public.sync_pull(text, timestamptz), public.sync_push(text, jsonb) from public, anon, authenticated;
grant execute on function public.sync_pull(text, timestamptz), public.sync_push(text, jsonb) to anon;
