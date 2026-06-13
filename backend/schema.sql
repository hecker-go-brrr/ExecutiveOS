create table if not exists debates (
  id uuid primary key,
  idea text not null,
  score integer not null,
  used_groq boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists debate_messages (
  id uuid primary key,
  debate_id uuid not null references debates(id) on delete cascade,
  agent text not null,
  line text not null,
  reasoning_summary text,
  turn_index integer not null,
  created_at timestamptz not null default now()
);
