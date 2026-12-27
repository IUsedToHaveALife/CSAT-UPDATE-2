const fs=require('node:fs'),path=require('node:path');
const {setup,as,id,value}=require('./accounting.test.cjs');
const dir=path.join(__dirname,'../migrations');
async function portalDB(last='20261031_31',existing,{skipLegacyOJ=false}={}) {
 const db=await setup(existing);await db.exec('reset role');
 await db.exec('alter table auth.users add column phone text, add column banned_until timestamptz; create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id));');
 try {
  for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.sql')&&n>'20260908_06_atomic_billing.sql'&&n.slice(0,11)<=last&&(!skipLegacyOJ||!n.startsWith('20261023_28'))).sort()){
   if(name.startsWith('20261109_39_')){
    await db.exec("update public.learning_defaults d set template_id=t.template_id from public.learning_templates t where t.program=d.program and t.version=2 and d.program in ('basic','advanced')");
    await db.exec("alter table public.learning_history disable trigger immutable_learning_history; alter table csat_internal.curriculum_migration_snapshots disable trigger immutable_curriculum_snapshots; delete from public.learning_history h using public.learning_templates t where t.version=1 and strpos(to_jsonb(h)::text,t.template_id::text)>0; delete from csat_internal.curriculum_migration_snapshots s using public.learning_templates t where t.version=1 and strpos(to_jsonb(s)::text,t.template_id::text)>0; alter table public.learning_history enable trigger immutable_learning_history; alter table csat_internal.curriculum_migration_snapshots enable trigger immutable_curriculum_snapshots");
   }
   await db.exec(fs.readFileSync(path.join(dir,name),'utf8'));
  }
  await as(db);return db;
 } catch(e) {await db.close();throw e;}
}
async function parent(db,n=80){
 await db.exec('reset role');
 await db.query("insert into auth.users(id,email,raw_app_meta_data) values($1,$2,'{\"provider\":\"google\",\"providers\":[\"google\"]}') on conflict do nothing",[id(n),`parent${n}@example.test`]);
 await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'authenticated',sub:id(n)})]);await db.exec('set role authenticated');
}
async function localPortalDB(last='99999999_99'){
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});
 try {
  await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
  for(const file of fs.readdirSync(dir).filter(n=>n>='20261109_39'&&n.slice(0,11)<=last&&n.endsWith('.sql')).sort())
   await db.exec(fs.readFileSync(path.join(dir,file),'utf8'));
  return db;
 }catch(e){await db.close();throw e;}
}
// Signed local checkpoints through version 88 predate published review editing.
async function upgradeReviewCheckpoint(db){
 const versions = new Set((await db.query('SELECT version FROM csat_internal.schema_migrations')).rows.map(row=>row.version));
 for(const [version,file] of [
  ['20270115_89_review_edit','20270115_89_review_edit.sql'],
  ['20270116_90','20270116_90_review_publication.sql'],
 ]){
  if(!versions.has(version)) await db.exec(fs.readFileSync(path.join(dir,file),'utf8'));
 }
}
module.exports={localPortalDB,portalDB,parent,as,id,value,upgradeReviewCheckpoint};
