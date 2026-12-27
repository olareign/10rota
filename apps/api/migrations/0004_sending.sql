-- Connected accounts, and where each approved post goes.

create table connections (
  business_id uuid not null references businesses on delete cascade,
  platform text not null check (platform in ('instagram','facebook','tiktok')),
  -- What the account is called there.
  name text not null,
  status text not null default 'on' check (status in ('on','expired')),
  -- A sample has none of these: nothing it does leaves this database.
  outside_id text,
  -- Locked with TOKENS_KEY. What an owner runs as can't read either one.
  token bytea,
  refresh bytea,
  expires_at timestamptz,
  refresh_expires_at timestamptz,
  connected_at timestamptz not null default now(),
  -- When the owner was last told by email that it signed them out.
  emailed_at timestamptz,
  primary key (business_id, platform)
);
alter table connections enable row level security;
create policy own on connections to rota_app using (business_id = this_business());
grant select (business_id, platform, name, status, connected_at) on connections to rota_app;

-- Someone on their way to a platform's own sign-in page. One use, one person, and it runs out.
create table connect_tries (
  state_hash bytea primary key,
  user_id uuid not null references users on delete cascade,
  business_id uuid not null references businesses on delete cascade,
  platform text not null,
  post_id text,
  -- Kept only while an owner with several Facebook Pages says which one.
  token bytea,
  expires_at timestamptz not null
);
create index connect_tries_user on connect_tries (user_id);
alter table connect_tries enable row level security;

-- One post on one platform. The key makes a second one impossible, so a post can't go to the same place twice.
create table sends (
  business_id uuid not null,
  post_id text not null,
  platform text not null check (platform in ('instagram','facebook','tiktok')),
  status text not null check (status in ('waiting','sending','inbox','sent','failed','unsure','stopped')),
  due_at timestamptz not null,
  at timestamptz,
  link text,
  why text,
  mine boolean not null default false,
  -- From here on, only the sender uses it.
  step text not null default '',
  tries integer not null default 0,
  started_at timestamptz,
  next_at timestamptz,
  -- Who is working on it, and until when. After that someone else may pick it up.
  lease uuid,
  lease_until timestamptz,
  outside_id text,
  detail text,
  told_at timestamptz,
  -- The address its picture has while a platform fetches it. Nobody can guess one.
  pic uuid not null default gen_random_uuid() unique,
  primary key (business_id, post_id, platform),
  foreign key (business_id, post_id) references posts on delete cascade
);
create index sends_next on sends (due_at) where status in ('waiting','sending','inbox');
create index sends_look on sends (at desc) where status in ('failed','unsure');
alter table sends enable row level security;
create policy own on sends to rota_app using (business_id = this_business()) with check (business_id = this_business());
grant select, insert, update on sends to rota_app;

-- An admin can rest one platform. What is waiting goes when it is switched on again.
alter table settings add column sending jsonb not null default '{"instagram":true,"facebook":true,"tiktok":true}';
grant select (sending) on settings to rota_app;

-- Until now "connected" was only for show, so nobody real is connected yet. Samples keep theirs.
insert into connections (business_id, platform, name, status)
  select b.id, a.key, 'Ada Homes', a.value from businesses b, jsonb_each_text(b.accounts) a where b.demo and a.value in ('on','expired');
update businesses set accounts = '{"instagram":"off","facebook":"off","tiktok":"off"}' where not demo;

alter table emails drop constraint emails_kind_check;
alter table emails add constraint emails_kind_check check (kind in ('code','reset','password_changed','email_changed','writing_limit','post_problem','account_out'));
