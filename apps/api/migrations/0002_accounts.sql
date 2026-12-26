-- Confirmed emails, profiles, what a business is about, and a record of every email we send.

alter table businesses drop constraint businesses_kind_check;
alter table businesses add constraint businesses_kind_check check
  (kind in ('furniture','fashion','food','beauty','software','services','health','education','property','events','other'));
-- `about` takes over from `sells`, which stays so the server before this one keeps working.
alter table businesses add column about text not null default '';
update businesses set about = sells;
alter table businesses add column website text not null default '';
-- Empty until the owner has introduced the business.
alter table businesses add column goal text check (goal in ('sell','bookings','signups','known'));
grant update (name, kind, goal, about, website) on businesses to rota_app;

alter table users add column name text not null default '' check (length(name) <= 80);
alter table users add column verified_at timestamptz;
alter table users add column photo bytea check (length(photo) <= 100000);
alter table users add column photo_at timestamptz;

-- An admin confirms each new device with a code. Devices already signed in are left alone.
alter table sessions add column confirmed_at timestamptz;
update sessions s set confirmed_at = s.created_at from users u where u.id = s.user_id and u.role = 'admin';

-- Only a link we emailed proves who owns the address. One an admin passed on by hand does not.
alter table password_links add column emailed boolean not null default false;

-- The newest code for each person. `email` is the address being confirmed, which becomes theirs once the code is right.
create table email_codes (
  user_id uuid primary key references users on delete cascade,
  email text not null check (email = lower(email)),
  code_hash bytea not null,
  tries integer not null default 0,
  expires_at timestamptz not null,
  sent_at timestamptz not null default now()
);

-- One line for each email, written before it is sent. The words are never kept.
create table emails (
  id bigint generated always as identity primary key,
  user_id uuid not null references users on delete cascade,
  kind text not null check (kind in ('code','reset','password_changed','email_changed')),
  status text not null default 'sending' check (status in ('sending','sent','failed')),
  provider_id text,
  problem text,
  at timestamptz not null default now()
);
create index emails_user on emails (user_id, id desc);
create index emails_failed on emails (at desc) where status = 'failed';
