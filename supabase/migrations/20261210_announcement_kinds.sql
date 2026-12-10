-- Two more announcement kinds: greetings (Lebaran, hari raya) and reminders (baca Quran, dsb).
alter table public.announcements drop constraint announcements_kind_check;
alter table public.announcements
    add constraint announcements_kind_check
    check (kind = any (array['update', 'info', 'maintenance', 'greeting', 'reminder']));
