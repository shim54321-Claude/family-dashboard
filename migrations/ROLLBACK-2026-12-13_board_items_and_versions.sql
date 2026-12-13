-- ביטול 2026-12-13_board_items_and_versions.sql
drop trigger if exists board_bump_points on public.point_events;
drop trigger if exists board_bump_points on public.point_goals;
drop trigger if exists board_bump_points on public.point_actions;
drop function if exists public.board_bump_points();
drop table if exists public.board_versions;
drop table if exists public.board_items;
