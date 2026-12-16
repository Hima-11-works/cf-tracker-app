-- Dynamic problem solutions attached or customized via /admin.
create table if not exists public.problem_solutions (
  problem_id uuid primary key references public.problems(id) on delete cascade,
  idea text not null default '',
  approach jsonb not null default '[]'::jsonb,
  time_complexity text not null default '',
  space_complexity text not null default '',
  pitfalls jsonb not null default '[]'::jsonb,
  code_cpp text not null default '',
  code_java text not null default '',
  code_python text not null default '',
  review_note text,
  updated_at timestamptz not null default now()
);

alter table public.problem_solutions enable row level security;

revoke all on table public.problem_solutions from public, anon, authenticated;
grant select, insert, update, delete on table public.problem_solutions to service_role;
