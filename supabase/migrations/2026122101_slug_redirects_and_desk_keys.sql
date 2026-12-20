create table if not exists article_slug_redirects (
  old_slug text primary key,
  article_id uuid not null references articles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists article_slug_redirects_article_id_idx
  on article_slug_redirects (article_id);

alter table article_slug_redirects enable row level security;

create table if not exists desk_api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  key_prefix text not null,
  key_hash text not null unique,
  created_by uuid,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_used_at timestamptz
);

alter table desk_api_keys enable row level security;
