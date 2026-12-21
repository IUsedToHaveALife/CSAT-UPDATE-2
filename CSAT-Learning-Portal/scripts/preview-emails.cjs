// Local-only rendering with synthetic data, using the exact database renderer.
// Does not load .env, connect to Supabase or send mail.
const fs=require('node:fs'),path=require('node:path');
const {portalDB,value}=require('../database/tests/portal-upgrade-helper.cjs');
async function main(){
 const root=path.resolve(__dirname,'..'),out=path.join(root,'scratch/email-preview');
 const templates=JSON.parse(fs.readFileSync(path.join(root,'content/emails/templates.json'),'utf8'));
 const db=await portalDB('20261107_37');
 try{
  await db.exec('reset role');fs.mkdirSync(out,{recursive:true});
  const vars={name:'Nguyễn Minh Anh (minh họa)',month:'2026-11',snapshot_at:'28/11/2026 08:00',details:'- Lớp B · Nhóm 01\n- Lớp K · Học riêng'};
  const links=[];
  for(const [key,template] of Object.entries(templates)){
   const context={...vars};
   if(key==='registration_staff')context.details='Mã đơn: DEMO-ONLY\nThời gian: 07/11/2026 09:00 (Việt Nam)\nTên liên hệ: Phụ huynh minh họa\nĐiện thoại: 0900000000\nEmail: parent@example.test\nKhóa quan tâm: B — Thi đấu cơ bản\nLời nhắn: Mong được tư vấn lộ trình cho con.\nĐây là dữ liệu giả, không phải đơn đăng ký thật.';
   if(key==='monthly_admin')context.details='Lớp B · Nhóm 01: đã công bố 2, nháp 1, chưa viết 1.\nGia sư minh họa: nhà cung cấp đã tiếp nhận thư.\nAdmin đối chiếu và chốt sổ thủ công.';
   const url=key==='registration_staff'?'https://portal.csatoj.vn/admin/consultations':key==='monthly_admin'?'https://portal.csatoj.vn/admin/learning':'https://portal.csatoj.vn/tutor/classes';
   const payload=await value(db,'select csat_internal.render_portal_email($1,$2,$3)',[JSON.stringify(template),JSON.stringify(context),url]);
   fs.writeFileSync(path.join(out,key+'.html'),payload.html);
   fs.writeFileSync(path.join(out,key+'.txt'),'Tiêu đề: '+payload.subject+'\n\n'+payload.text+'\n');
   links.push(`<li><a href="${key}.html">${payload.subject}</a> · <a href="${key}.txt">Văn bản</a></li>`);
  }
  fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><html lang="vi"><meta charset="utf-8"><title>Duyệt email CSAT</title><body style="font:18px/1.7 Arial;max-width:850px;margin:40px auto;padding:20px"><h1>Mẫu email CSAT Tutor</h1><p>Bản xem trước bằng dữ liệu giả. Sửa nội dung tại <code>content/emails/templates.json</code>, rồi chạy lại <code>node scripts/preview-emails.cjs</code>. Không có thư nào được gửi.</p><ul>${links.join('')}</ul></body></html>`);
  console.log('Email previews: '+path.join(out,'index.html'));
 }finally{await db.close();}
}
main().catch(()=>{console.error('Không tạo được bản xem trước. Kiểm tra mẫu email và dependency database/tests.');process.exitCode=1;});
