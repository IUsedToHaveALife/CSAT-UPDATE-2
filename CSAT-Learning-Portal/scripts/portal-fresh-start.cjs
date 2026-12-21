// One-time authorised fresh start. No startup hook, historical reset, CASCADE,
// trigger disable, backup, Storage SQL delete or Auth SQL delete.
const {createHash}=require('node:crypto');
const quote=x=>'"'+x.replaceAll('"','""')+'"';
const resetPublic=['announcements','attendance_fee_verifications','billing_adjustments','billing_items','billing_periods','billing_sessions','business_audit_events','class_change_log','class_enrollments','class_fee_history','class_program_history','class_students','class_tutor_history','classes','consultation_email_outbox','consultation_requests','consultation_status_history','email_reconciliations','learning_history','learning_records','oj_class_organizations','oj_connection_operations','oj_session_contests','parent_accounts','parent_identity_links','parent_lookup_limits','parent_lookup_sessions','parent_student_links','payment_events','payments','registration_receipt_outbox','review_corrections','review_email_outbox','review_email_runs','session_attendance','session_roster_verifications','sessions','student_fee_history','student_oj_accounts','student_reviews','students'];
const resetInternal=['account_removal_context','account_removal_operations','auth_attempts','curriculum_migration_snapshots','legacy_payments','oj_request_budget','operation_results','parent_auth_provisioning'];
const keepPublic=['learning_defaults','learning_templates','parent_portal_settings'];
const mixedPublic=['tutors','tutor_public_profiles','tutor_avatar_assets'];
const tables=[...resetPublic,...keepPublic,...mixedPublic].map(t=>'public.'+t).concat(resetInternal.map(t=>'csat_internal.'+t),'csat_internal.schema_migrations').sort();
const full=x=>x.split('.').map(quote).join('.');
async function inventory(db){
 const actual=(await db.query("select schemaname||'.'||tablename name from pg_tables where schemaname in ('public','csat_internal') order by 1")).rows.map(x=>x.name);
 if(JSON.stringify(actual)!==JSON.stringify(tables))throw Error('unclassified_tables');
 const counts=[];
 for(const name of tables){const r=(await db.query(`select count(*)::int count from ${full(name)}`)).rows[0];counts.push({name,...r});}
 return counts;
}
async function protectedState(db,admin){
 const users=(await db.query("select id from auth.users where raw_app_meta_data->>'role'='admin' order by id")).rows;
 if(users.length!==1||users[0].id!==admin)throw Error('admin_changed');
 const tutor=(await db.query('select tutor_id from public.tutors where auth_uid=$1',[admin])).rows;
 if(tutor.length!==1)throw Error('admin_tutor_required');
 const tid=tutor[0].tutor_id;
 const queries={
  admin:['select to_jsonb(u) data from auth.users u where id=$1 and (banned_until is null or banned_until<=now())',[admin]],
  // Sessions/tokens legitimately rotate during maintenance, identities must remain.
  identities:['select to_jsonb(i) data from auth.identities i where user_id=$1 order by id',[admin]],
  tutor:['select to_jsonb(t) data from public.tutors t where tutor_id=$1',[tid]],
  profile:['select to_jsonb(p) data from public.tutor_public_profiles p where tutor_id=$1',[tid]],
  assets:['select to_jsonb(a) data from public.tutor_avatar_assets a where tutor_id=$1 order by path',[tid]],
  settings:['select to_jsonb(s) data from public.parent_portal_settings s order by singleton',[]],
  templates:['select to_jsonb(t) data from public.learning_templates t order by template_id',[]],
  defaults:['select to_jsonb(d) data from public.learning_defaults d order by program',[]],
  registry:['select to_jsonb(m) data from csat_internal.schema_migrations m order by version',[]],
 };
 const digests={};
 for(const [key,[sql,args]] of Object.entries(queries)){
  const rows=(await db.query(sql,args)).rows;
  if(['admin','tutor','settings'].includes(key)&&rows.length!==1)throw Error('protected_row_missing');
  if(key==='identities'&&rows.length<1)throw Error('admin_identity_missing');
  if(key==='templates'&&rows.length!==4||key==='defaults'&&rows.length!==2)throw Error('curriculum_incomplete');
  digests[key]=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
 }
 return {admin,tutor:tid,digests};
}
async function preview(db,admin){
 const counts=await inventory(db),protectedRows=await protectedState(db,admin);
 const users=(await db.query('select id from auth.users order by id')).rows.map(x=>x.id);
 const objects=(await db.query("select bucket_id,name from storage.objects where bucket_id='tutor-avatars' order by name")).rows;
 const keepPaths=(await db.query('select path from public.tutor_avatar_assets where tutor_id=$1 order by path',[protectedRows.tutor])).rows.map(x=>x.path);
 // A retained object must be registered and vice versa, including retired assets.
 if(keepPaths.some(p=>!objects.some(o=>o.name===p)))throw Error('admin_avatar_missing');
 const snapshot={counts,protectedRows,users,objects,keepPaths};
 return {...snapshot,token:createHash('sha256').update(JSON.stringify(snapshot)).digest('hex')};
}
async function cleanPortal(db,approved){
 await db.query('begin');
 try{
  await db.query("set local lock_timeout='5s'");
  await db.query("set local statement_timeout='120s'");
  await db.query('select pg_advisory_xact_lock(20260908,1),pg_advisory_xact_lock(7100030),pg_advisory_xact_lock(7100032)');
  for(const name of tables)await db.query(`lock table ${full(name)} in access exclusive mode`);
  await db.query('lock table auth.users,auth.identities,storage.objects in share mode');
  const before=await preview(db,approved.protectedRows.admin);
  if(before.token!==approved.token)throw Error('preview_changed');
  const reset=[...resetPublic.map(t=>'public.'+t),...resetInternal.map(t=>'csat_internal.'+t)];
  await db.query('truncate table '+reset.map(full).join(',')+' continue identity restrict');
  await db.query('delete from public.tutor_public_profiles where tutor_id<>$1',[before.protectedRows.tutor]);
  await db.query('delete from public.tutor_avatar_assets where tutor_id<>$1',[before.protectedRows.tutor]);
  await db.query('delete from public.tutors where tutor_id<>$1',[before.protectedRows.tutor]);
  // Any delete audits belong to the old dataset, as explicitly authorised.
  await db.query('truncate table public.business_audit_events continue identity restrict');
  const after=await protectedState(db,before.protectedRows.admin);
  if(JSON.stringify(after)!==JSON.stringify(before.protectedRows))throw Error('protected_data_changed');
  const counts=await inventory(db);
  if(counts.some(x=>reset.includes(x.name)&&x.count!==0))throw Error('cleanup_incomplete');
  for(const name of mixedPublic){
   const expected=name==='tutors'?1:name==='tutor_public_profiles'?(await db.query('select count(*)::int n from public.tutor_public_profiles where tutor_id=$1',[after.tutor])).rows[0].n:before.keepPaths.length;
   if(counts.find(x=>x.name==='public.'+name).count!==expected)throw Error('unexpected_retained_rows');
  }
  await db.query('commit');return {counts,protectedRows:after};
 }catch(e){await db.query('rollback');throw e;}
}
// Temporary boundary covers already-parsed RPCs (including SECURITY DEFINER),
// direct REST writes, Auth signups/promotions and direct avatar uploads.
// Only the maintenance database owner can modify application rows while frozen.
async function freezeWrites(db,admin,keepPaths){
 if(!/^[0-9a-f-]{36}$/.test(admin)||keepPaths.some(p=>!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/.test(p)))throw Error('invalid_protected_identity');
 await db.query(`create function csat_internal.fresh_start_write_guard() returns trigger language plpgsql security definer set search_path='' as $$
 begin if session_user<>'postgres' and not (session_user='supabase_auth_admin' and pg_trigger_depth()>1 and TG_OP in ('UPDATE','DELETE')) then raise exception 'Portal maintenance' using errcode='55000'; end if; return null; end $$`);
 await db.query('revoke all on function csat_internal.fresh_start_write_guard() from public,anon,authenticated,service_role');
 for(const name of tables)await db.query(`create trigger fresh_start_write_guard before insert or update or delete or truncate on ${full(name)} for each statement execute function csat_internal.fresh_start_write_guard()`);
 await db.query(`create function csat_internal.fresh_start_auth_guard() returns trigger language plpgsql security definer set search_path='' as $$
 begin
  if TG_OP='INSERT' then raise exception 'Portal maintenance' using errcode='55000'; end if;
  if OLD.id='${admin}'::uuid and (TG_OP='DELETE' or NEW.id is distinct from OLD.id or NEW.raw_app_meta_data is distinct from OLD.raw_app_meta_data or NEW.banned_until is distinct from OLD.banned_until) then
   raise exception 'Protected admin' using errcode='42501'; end if;
  if TG_OP='UPDATE' and (NEW.id is distinct from OLD.id or NEW.raw_app_meta_data->>'role'='admin' and OLD.id<>'${admin}'::uuid) then raise exception 'Identity inventory frozen' using errcode='55000'; end if;
  if TG_OP='DELETE' then return OLD; end if; return NEW;
 end $$`);
 await db.query('revoke all on function csat_internal.fresh_start_auth_guard() from public,anon,authenticated,service_role');
 await db.query('create trigger fresh_start_auth_guard before insert or update or delete on auth.users for each row execute function csat_internal.fresh_start_auth_guard()');
 const paths=keepPaths.length?'ARRAY['+keepPaths.map(p=>"'"+p+"'").join(',')+']::text[]':"'{}'::text[]";
 await db.query(`create function csat_internal.fresh_start_storage_guard() returns trigger language plpgsql security definer set search_path='' as $$
 begin
  if TG_OP='DELETE' then
   if OLD.bucket_id='tutor-avatars' and (coalesce(auth.jwt()->>'role','')<>'service_role' or OLD.name=any(${paths})) then raise exception 'Portal avatar maintenance' using errcode='55000'; end if;
   return OLD;
  end if;
  if NEW.bucket_id='tutor-avatars' or (TG_OP='UPDATE' and OLD.bucket_id='tutor-avatars') then raise exception 'Portal avatar maintenance' using errcode='55000'; end if;
  return NEW;
 end $$`);
 await db.query('revoke all on function csat_internal.fresh_start_storage_guard() from public,anon,authenticated,service_role');
 await db.query('create trigger fresh_start_storage_guard before insert or update or delete on storage.objects for each row execute function csat_internal.fresh_start_storage_guard()');
 await db.query('revoke usage,create on schema public from public,anon,authenticated,service_role');
 // GoTrue's FK actions retain its existing (previously PUBLIC-inherited) access.
 // API clients remain blocked. Caller cannot choose this database session user.
 await db.query('grant usage on schema public to supabase_auth_admin');
 for(const role of ['anon','authenticated','service_role']){
  if((await db.query("select has_schema_privilege($1,'public','USAGE') ok",[role])).rows[0].ok)throw Error('maintenance_not_effective');
 }
}
async function unfreezeWrites(db,schemaGrants){
 for(const name of tables)await db.query(`drop trigger fresh_start_write_guard on ${full(name)}`);
 await db.query('drop trigger fresh_start_auth_guard on auth.users');
 await db.query('drop trigger fresh_start_storage_guard on storage.objects');
 for(const name of ['write','auth','storage'])await db.query(`drop function csat_internal.fresh_start_${name}_guard()`);
 for(const g of schemaGrants){
  if(g.nspname==='public'&&['PUBLIC','anon','authenticated','service_role'].includes(g.grantee)){
   if(!['USAGE','CREATE'].includes(g.privilege_type)||g.is_grantable)throw Error('unsupported_schema_grant');
   await db.query(`grant ${g.privilege_type} on schema public to ${g.grantee==='PUBLIC'?'PUBLIC':quote(g.grantee)}`);
  }
 }
 if(!schemaGrants.some(g=>g.grantee==='supabase_auth_admin'&&g.privilege_type==='USAGE'))await db.query('revoke usage on schema public from supabase_auth_admin');
}
module.exports={inventory,protectedState,preview,cleanPortal,tables,freezeWrites,unfreezeWrites};
