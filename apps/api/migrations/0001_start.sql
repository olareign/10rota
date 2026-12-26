-- Accounts, businesses and their records. Applied files are never edited; add the next number instead.

-- What signed-in owners run as. It can only see rows of the business set for the transaction.
do $$ begin
  if not exists (select from pg_roles where rolname = 'rota_app') then create role rota_app nologin; end if;
end $$;
grant rota_app to current_user;

create table businesses (
  id uuid primary key default gen_random_uuid(),
  demo boolean not null default false,
  name text not null check (length(name) between 2 and 120),
  kind text not null check (kind in ('furniture','fashion','food','beauty','services')),
  sells text not null default '',
  rev integer not null default 0,
  social jsonb not null,
  accounts jsonb not null,
  free_posts integer not null check (free_posts >= 0),
  tour_seen boolean not null default false,
  sales_waiting_at timestamptz,
  sales_contacted_at timestamptz,
  stopped_at timestamptz,
  removed_at timestamptz,
  -- Samples only: when this copy can be cleared away.
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  check (demo = (expires_at is not null))
);
create index businesses_new on businesses (created_at desc) where not demo;
create index businesses_expired on businesses (expires_at) where demo;

create table users (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('owner','admin')),
  business_id uuid references businesses on delete cascade,
  -- A sample has no email and no password, so nobody can sign in to it.
  email text check (email = lower(email)),
  password_hash text,
  wrong_tries integer not null default 0,
  locked_until timestamptz,
  forgot_at timestamptz,
  terms_version integer,
  terms_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((role = 'owner') = (business_id is not null))
);
create unique index users_email on users (email) where removed_at is null;
create index users_business on users (business_id);

create table sessions (
  token_hash bytea primary key,
  user_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index sessions_user on sessions (user_id);

create table password_links (
  token_hash bytea primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);
create index password_links_user on password_links (user_id);

-- A post and a lead are kept whole, in the shape the shared package checks. The columns beside them are for finding.
create table posts (
  business_id uuid not null references businesses on delete cascade,
  id text not null,
  n integer not null,
  data jsonb not null,
  status text generated always as (data ->> 'status') stored not null
    check (status in ('review','approved','sent','published','failed','skipped')),
  goes_out text generated always as (data ->> 'goesOut') stored not null,
  primary key (business_id, id)
);
create index posts_due on posts (status, goes_out);

create table leads (
  business_id uuid not null references businesses on delete cascade,
  id text not null,
  n integer not null,
  data jsonb not null,
  status text generated always as (data ->> 'status') stored not null
    check (status in ('new','contacted','won','lost','not_a_lead')),
  primary key (business_id, id)
);

create table messages (
  business_id uuid not null references businesses on delete cascade,
  n integer not null,
  from_who text not null check (from_who in ('you','staff')),
  text text not null,
  at timestamptz not null default now(),
  primary key (business_id, n)
);

-- What happened, one line each, never changed. `key` lets a repeated request return the first answer.
create table events (
  id bigint generated always as identity primary key,
  business_id uuid not null references businesses on delete cascade,
  user_id uuid references users on delete set null,
  key uuid,
  action text not null,
  target text,
  said text not null,
  at timestamptz not null default now()
);
create unique index events_key on events (business_id, key) where key is not null;
create index events_recent on events (business_id, id desc);

create table admin_history (
  id bigint generated always as identity primary key,
  admin_id uuid not null references users,
  business_id uuid references businesses on delete set null,
  text text not null,
  at timestamptz not null default now()
);
create index admin_history_business on admin_history (business_id, id desc);

create table settings (
  only_one boolean primary key default true check (only_one),
  free_posts integer not null default 3 check (free_posts between 0 and 100),
  sign_ups_open boolean not null default true
);
insert into settings default values;

-- One business can never reach another's rows, even if a query forgets to ask for its own.
create function this_business() returns uuid language sql stable
  as $$ select nullif(current_setting('app.business', true), '')::uuid $$;

alter table businesses enable row level security;
create policy own on businesses to rota_app using (id = this_business()) with check (id = this_business());
do $$ declare t text; begin
  foreach t in array array['users','posts','leads','messages','events','admin_history'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
  foreach t in array array['posts','leads','messages','events'] loop
    execute format('create policy own on %I to rota_app using (business_id = this_business()) with check (business_id = this_business())', t);
  end loop;
end $$;

grant usage on schema public to rota_app;
grant select on businesses to rota_app;
grant update (rev, sells, social, accounts, tour_seen, sales_waiting_at, seen_at) on businesses to rota_app;
grant select, insert, update on posts, leads to rota_app;
grant select, insert on messages, events to rota_app;
