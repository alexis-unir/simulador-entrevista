-- Grupo de demostración para las pruebas de integración.
insert into groups (id, code, name, interview_minutes, max_turns, active)
values ('00000000-0000-4000-8000-000000000001', 'DEMO-ROSARIO', 'Grupo de demostración', 15, 25, true)
on conflict (code) do nothing;
