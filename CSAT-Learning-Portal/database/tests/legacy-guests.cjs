// Minimal pre-retirement checkpoint for upgrade tests only.
module.exports = async db => db.exec(`
 create table csat_internal.makeups(original uuid, replacement uuid primary key);
 create table csat_internal.lesson_guests(original uuid references sessions, host uuid references sessions,student uuid references students,
 mode text not null,fee numeric not null,content text not null,primary key(host,student));
 revoke all on csat_internal.lesson_guests,csat_internal.makeups from public,anon,authenticated,service_role;
 -- A guest belongs only to this specific session. Never create a regular enrollment for a makeup.
 alter function csat_internal.session_roster(uuid) rename to regular_session_roster;
 create function csat_internal.session_roster(sid uuid) returns table(student_id uuid)
 language sql stable security definer set search_path='' as $$
 select r.student_id from csat_internal.regular_session_roster(sid) r where not exists(
  select from csat_internal.lesson_guests g where g.host=sid and g.mode='makeup')
 union select g.student from csat_internal.lesson_guests g where g.host=sid
 $$;
 revoke all on function csat_internal.session_roster(uuid) from public,anon,authenticated,service_role;
 do $patch$
 declare definition text:=pg_get_functiondef('public.take_attendance_safe(uuid,jsonb)'::regprocedure);
 part text:='IF NOT EXISTS(SELECT 1 FROM public.class_students WHERE class_id=s.class_id AND student_id=student) AND';
 begin
 if strpos(definition,part)=0 then raise exception 'Unexpected attendance guard'; end if;
 execute replace(definition,part,'IF NOT EXISTS(SELECT FROM csat_internal.lesson_guests g WHERE g.host=p_session_id AND g.student=(x->>''student_id'')::uuid) AND '||substr(part,4));
 end $patch$;
`);
