-- 13.12.2026: פעולות תנועות נוער בלוח המבחנים (עוז, בני עקיבא) + שעה אופציונלית לפריט
alter table board_items drop constraint board_items_kind_check;
alter table board_items add constraint board_items_kind_check
  check (kind = any (array['exam','submission','reading','birthday','note','oz','bnei_akiva']));
alter table board_items add column if not exists at_time time;
