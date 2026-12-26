-- Staff who write: what they know about a business, its photos, and what the writing costs.

-- How the business sounds, the words it never uses, and the facts its staff may use.
alter table businesses add column knows jsonb not null default '{}';
grant update (knows) on businesses to rota_app;

create table photos (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses on delete cascade,
  data bytea check (length(data) <= 300000),
  -- Samples show our own pictures, so a stranger's file is never kept.
  stock text,
  -- What is in it, in a few words. Empty until it has been looked at.
  about text not null default '',
  -- Taken out of the list but kept, because a post still shows it.
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((data is null) <> (stock is null))
);
create index photos_business on photos (business_id, created_at);
alter table photos enable row level security;
create policy own on photos to rota_app using (business_id = this_business()) with check (business_id = this_business());
grant select, insert, delete, update (about, removed_at) on photos to rota_app;

-- An answer can carry the post it made, and a few replies to tap.
alter table messages add column post_id text;
alter table messages add column picks text[] not null default '{}';

-- One line for each time the staff are asked to write. It is made first with a generous guess at the cost, so two requests at the
-- same moment can't both spend the last of the month's money. `cost` is in millionths of a dollar.
create table uses (
  id bigint generated always as identity primary key,
  business_id uuid not null references businesses on delete cascade,
  key uuid not null,
  kind text not null check (kind in ('change','next','chat','site','photo')),
  status text not null default 'going' check (status in ('going','done','failed')),
  model text not null,
  cost bigint not null check (cost >= 0),
  -- Posts it made: 1 for a new post, 0 for a change or an answer.
  posts integer not null default 0,
  -- What to answer when the same request comes again.
  result jsonb,
  problem text,
  at timestamptz not null default now(),
  unique (business_id, key)
);
create index uses_recent on uses (at);
alter table uses enable row level security;
create policy own on uses to rota_app using (business_id = this_business()) with check (business_id = this_business());
grant select, update (status, cost, posts, result) on uses to rota_app;

alter table settings add column writing_on boolean not null default true;
alter table settings add column writing_quality text not null default 'best' check (writing_quality in ('best','balanced','lowest'));
alter table settings add column writing_cents integer not null default 2000 check (writing_cents between 100 and 100000);
alter table settings add column asks_a_day integer not null default 20 check (asks_a_day between 1 and 200);
-- The month and limit the last warning email was about, so it goes out once.
alter table settings add column writing_told text not null default '';

alter table emails drop constraint emails_kind_check;
alter table emails add constraint emails_kind_check check (kind in ('code','reset','password_changed','email_changed','writing_limit'));
