-- Deleting what we keep, when someone asks us to or asks through Instagram or Facebook.

-- Who signed in there, as that platform numbers people for us. Their request names this person, not the Page or account.
alter table connections add column person_id text;
create index connections_person on connections (platform, person_id) where person_id is not null;

create table deletion_requests (
  -- What they are given to look it up with. Nobody can guess one.
  code text primary key,
  came_from text not null check (came_from in ('form','account','instagram','facebook')),
  status text not null default 'asked' check (status in ('asked','done','nothing','refused')),
  demo boolean not null default false,
  -- Who it is about. Both are wiped the moment it is settled.
  email text check (email = lower(email)),
  person_id text,
  -- When the platform says they asked. Anything connected after that isn't part of it.
  before timestamptz,
  -- The link we emailed. Kept, so opening it again shows the answer instead of an error.
  link_hash bytea unique,
  link_until timestamptz,
  -- Whether our email went out. Empty when none was needed.
  emailed boolean,
  -- The platform's own message, so the same one sent twice is one request.
  signed_hash bytea unique,
  asked_at timestamptz not null default now(),
  done_at timestamptz,
  check ((status = 'asked') = (done_at is null)),
  check (status = 'asked' or (email is null and person_id is null))
);
create index deletion_requests_new on deletion_requests (asked_at desc) where not demo;
create index deletion_requests_open on deletion_requests (email) where status = 'asked';
-- Only the system's own work reads it. An owner's requests can't.
alter table deletion_requests enable row level security;

-- What a deleted business's writing cost still counts towards the month's limit, with nothing left to say whose it was.
alter table uses alter column business_id drop not null;
alter table uses drop constraint uses_business_id_fkey;
alter table uses add constraint uses_business_id_fkey foreign key (business_id) references businesses on delete set null;

alter table emails drop constraint emails_kind_check;
alter table emails add constraint emails_kind_check check (kind in ('code','reset','password_changed','email_changed','writing_limit','post_problem','account_out','delete_link'));
