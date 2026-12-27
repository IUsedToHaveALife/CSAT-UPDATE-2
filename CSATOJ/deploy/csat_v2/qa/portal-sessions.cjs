// Local fixtures only. The URL selects a page, never an identity.
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const lifetime=8*3600;
const key='sb-127-auth-token';
function sessions(local,origin,viewers){
  const entries=new Map(), tokens=new Map(), active=new Map();
  function launch(filename,endpoint,role,home,title){
    const ticket=randomUUID();
    entries.set(endpoint,{ticket,role,home});
    fs.writeFileSync(path.join(local,filename+'.html'),`<!doctype html><meta charset="utf-8"><title>${title}</title><form action="${origin}${endpoint}" method="post"><input type="hidden" name="ticket" value="${ticket}"><button>${title}</button></form><script>document.forms[0].submit()</script>`);
  }
  function install(){
    launch('phu-huynh','/qa-parent','parent','/parents','Cổng phụ huynh');
    launch('gia-su','/qa-teacher','tutor','/tutor/dashboard','Cổng gia sư');
    launch('quan-tri','/qa-admin','admin','/admin/dashboard','Cổng quản trị');
    launch('gia-su-oj','/qa-tutor','tutor','/tutor/oj','Giao bài');
    launch('quan-tri-oj','/qa-access','admin','/admin/oj/access','Quản lý kết nối');
  }
  function revoke(s){
    if(s){tokens.delete('Bearer '+s.token);active.delete(s.sid)}
  }
  function valid(s){
    if(s&&s.exp*1000>Date.now())return s;
    revoke(s);
  }
  function resolve(req){
    const id=req.headers.cookie?.split(/; */).find(v=>v.startsWith('qaSession='))?.slice(10);
    return valid(active.get(id));
  }
  function bearer(req){return valid(tokens.get(req.headers.authorization))}
  function issue(role){
    for(const s of active.values())valid(s);
    const user=viewers[role],sid=randomUUID();
    const iat=Math.floor(Date.now()/1000),exp=iat+lifetime;
    const token=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user.id,aud:user.aud,exp,iat})+'.'+randomUUID();
    const cookie=key+'=base64-'+encode({user,access_token:token,token_type:'bearer',expires_at:exp,expires_in:lifetime,refresh_token:'fixture'});
    const session={role,user,sid,token,cookie,exp};
    active.set(sid,session);tokens.set('Bearer '+token,session);
    return session;
  }
  async function handle(req,res,session){
    const entry=entries.get(req.url);
    const parentLogout=req.url==='/api/parents/logout';
    if(!entry&&!parentLogout&&req.url!=='/api/auth/signout')return false;
    function deny(){res.writeHead(403);res.end();return true}
    if(req.method!=='POST')return deny();
    if(entry){
      let body='';for await(const chunk of req){body+=chunk;if(body.length>150)return deny()}
      if(new URLSearchParams(body).get('ticket')!==entry.ticket)return deny();
    }else if(req.headers.origin!==origin||!session||parentLogout&&session.role!=='parent')return deny();
    revoke(session);
    const next=entry&&issue(entry.role);
    const flags='; Path=/; SameSite=Lax'+(next?'':'; Max-Age=0');
    res.setHeader('Set-Cookie',['qaSession='+(next?.sid||'')+'; HttpOnly'+flags,(next?.cookie||key+'=')+flags]);
    res.setHeader('Cache-Control','no-store');
    if(parentLogout){res.writeHead(200,{'Content-Type':'application/json'});res.end('{}')}
    else{res.writeHead(303,{Location:entry?.home||'/login?role=tutor'});res.end()}
    return true;
  }
  // One synthetic parent session for the local scheduler, renewed only on expiry.
  let worker;
  function parentCookie(){
    worker=valid(worker)||issue('parent');
    return 'qaSession='+worker.sid;
  }
  return {install,resolve,bearer,handle,parentCookie};
}
module.exports={sessions};
