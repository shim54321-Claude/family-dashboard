-- 13.12.2026 — לוח מבחנים, הגשות, ימי הולדת והערות + מונה שינויים לנקודות
-- board_items: פריט לכל ילד (מבחן / הגשה / קריאה / יום הולדת / הערה)
-- board_versions: מונה שהמסד מעלה לבד בכל שינוי בנקודות. הלוח קורא אותו כל דקה
--                 ומושך את מעשי הנקודות רק כשהוא השתנה.

create table if not exists public.board_items (
  id          bigserial primary key,
  kid_id      integer not null references public.kids(id) on delete cascade,
  kind        text    not null check (kind in ('exam','submission','reading','birthday','note')),
  title       text    not null,
  due_date    date    not null,
  prep_days   integer check (prep_days is null or (prep_days between 0 and 30)),  -- מבחן: כמה ימים לפני להציג "להתכונן"
  done_at     timestamptz,                                                       -- הגשה/קריאה: מתי סומן שבוצע
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists board_items_due_idx on public.board_items (due_date);

alter table public.board_items enable row level security;
drop policy if exists fd_read  on public.board_items;
drop policy if exists fd_write on public.board_items;
create policy fd_read  on public.board_items for select using ((select public.fd_can_read()));
create policy fd_write on public.board_items for all to authenticated
  using ((select public.fd_is_parent())) with check ((select public.fd_is_parent()));

create table if not exists public.board_versions (
  key        text primary key,
  v          bigint not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.board_versions(key, v) values ('points', 1) on conflict (key) do nothing;

alter table public.board_versions enable row level security;
drop policy if exists fd_read on public.board_versions;
create policy fd_read on public.board_versions for select using ((select public.fd_can_read()));
-- אין מדיניות כתיבה: רק הטריגר (security definer) מעלה את המונה

create or replace function public.board_bump_points() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.board_versions set v = v + 1, updated_at = now() where key = 'points';
  return null;
end $$;

drop trigger if exists board_bump_points on public.point_events;
drop trigger if exists board_bump_points on public.point_goals;
drop trigger if exists board_bump_points on public.point_actions;
create trigger board_bump_points after insert or update or delete or truncate on public.point_events
  for each statement execute function public.board_bump_points();
create trigger board_bump_points after insert or update or delete or truncate on public.point_goals
  for each statement execute function public.board_bump_points();
create trigger board_bump_points after insert or update or delete or truncate on public.point_actions
  for each statement execute function public.board_bump_points();

revoke all on function public.board_bump_points() from public, anon, authenticated;
