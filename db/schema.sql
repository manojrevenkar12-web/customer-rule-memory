create table if not exists customer_memory (
  customer   text primary key,
  snapshot   jsonb not null,
  version    integer not null,
  updated_at timestamptz not null default now()
);
-- append-only: every proposal, activation, narrowing, retirement and decision, per rule
create table if not exists rule_events (
  customer text not null,
  entry    text not null,
  seq      integer not null,
  week     integer not null,
  what     text not null,
  detail   text,
  at       timestamptz not null default now(),
  primary key (customer, entry, seq)
);
