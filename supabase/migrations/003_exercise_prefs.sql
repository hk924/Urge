-- Per-exercise preference: 'like' = more of it, 'dislike' = take it out for a while.
-- Dislikes expire in code (see src/utils/preferences.js), the row keeps updated_at.

create table if not exists exercise_prefs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_id text not null,
  pref text not null check (pref in ('like', 'dislike')),
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);

alter table exercise_prefs enable row level security;

create policy "own prefs select" on exercise_prefs for select using (auth.uid() = user_id);
create policy "own prefs insert" on exercise_prefs for insert with check (auth.uid() = user_id);
create policy "own prefs update" on exercise_prefs for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own prefs delete" on exercise_prefs for delete using (auth.uid() = user_id);
