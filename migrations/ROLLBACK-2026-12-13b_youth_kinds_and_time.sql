delete from board_items where kind in ('oz','bnei_akiva');
alter table board_items drop column if exists at_time;
alter table board_items drop constraint board_items_kind_check;
alter table board_items add constraint board_items_kind_check
  check (kind = any (array['exam','submission','reading','birthday','note']));
