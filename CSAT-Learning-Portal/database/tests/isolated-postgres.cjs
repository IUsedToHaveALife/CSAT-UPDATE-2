const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net');
const {randomUUID}=require('node:crypto'),{execFileSync}=require('node:child_process');
const {Client}=require('pg');
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function isolatedPostgres(check){
 const runtime=fs.mkdtempSync(path.join(os.tmpdir(),'csat-isolated-pg-')),dataDir=path.join(runtime,'data');
 assert(path.resolve(runtime).startsWith(path.resolve(os.tmpdir())+path.sep));
 const binaries=await import('@embedded-postgres/windows-x64'),native=path.join(runtime,'native');
 fs.cpSync(path.resolve(path.dirname(binaries.postgres),'..'),native,{recursive:true});
 const bin=path.join(native,'bin'),passwordFile=path.join(runtime,'password');
 const config={host:'127.0.0.1',port:await port(),user:'postgres',password:randomUUID(),database:'postgres'};
 fs.writeFileSync(passwordFile,config.password);const clients=[];let started=false;
 const connect=async()=>{const c=new Client(config);await c.connect();clients.push(c);c.exec=s=>c.query(s);c.close=async()=>{};return c;};
 try{
  execFileSync(path.join(bin,'initdb.exe'),['-D',dataDir,'-U',config.user,'--pwfile='+passwordFile,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'],{windowsHide:true,stdio:'pipe'});
  execFileSync(path.join(bin,'pg_ctl.exe'),['-D',dataDir,'-l',path.join(runtime,'server.log'),'-o','-h 127.0.0.1 -p '+config.port,'-w','-t','30','start'],{windowsHide:true,stdio:'ignore',timeout:40000});started=true;
  await check(connect);
 }finally{
  for(const c of clients)await c.end();
  if(started)execFileSync(path.join(bin,'pg_ctl.exe'),['-D',dataDir,'-m','fast','-w','-t','30','stop'],{windowsHide:true,stdio:'ignore',timeout:40000});
  assert.equal(path.dirname(path.resolve(runtime)),path.resolve(os.tmpdir()));
  fs.rmSync(runtime,{recursive:true,force:true,maxRetries:3});
 }
}
const native={timeout:120000,skip:process.platform!=='win32'};
module.exports={isolatedPostgres,native};
