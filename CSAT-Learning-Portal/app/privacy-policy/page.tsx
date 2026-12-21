import Link from 'next/link';
import type { Metadata } from 'next';
import { PublicShell } from '@/components/marketing/PublicShell';
import { publicZaloUrl } from '@/lib/public-contact';
import { privacyPolicy } from '@/lib/public-privacy';
import { publicPageMetadata } from '@/lib/public-seo';
import styles from './privacy.module.css';
import { CookiePreferencesButton } from '@/components/CookiePreferences';

export const metadata: Metadata = publicPageMetadata({
  path: '/privacy-policy',
  title: `${privacyPolicy.title} — CSAT Tutor`,
  description: privacyPolicy.introduction,
});

export default function PrivacyPolicyPage() {
  return <PublicShell>
    <div className={`wrap ${styles.page}`}>
      <header className={styles.header}>
        <Link href="/" className={styles.back}>Về trang chủ CSAT</Link>
        <h1>{privacyPolicy.title}</h1>
        <p className={styles.introduction}>{privacyPolicy.introduction}</p>
        <p className={styles.updated}>Cập nhật ngày <time dateTime="2026-11-04">{privacyPolicy.updatedAt}</time></p>
      </header>
      <div className={styles.layout}>
        <nav className={styles.contents} aria-label="Mục lục chính sách">
          <h2>Trong chính sách này</h2>
          <ol>{privacyPolicy.sections.map(section => <li key={section.id}>
            <a href={`#${section.id}`}>{section.title}</a>
          </li>)}<li><a href="#registration">Đơn đăng ký trên website</a></li><li><a href="#portal-cookies">Cookie trên website và Portal</a></li></ol>
          <a className={styles.contactLink} href="#contact">Liên hệ về dữ liệu</a>
        </nav>
        <article className={styles.article} aria-label="Nội dung chính sách quyền riêng tư">
          {privacyPolicy.sections.map((section, index) => <section id={section.id} key={section.id} className={styles.section} aria-labelledby={`${section.id}-heading`}>
            <h2 id={`${section.id}-heading`}><span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>{section.title}</h2>
            {section.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
            {section.id === 'recipients' && <p><a href="https://www.facebook.com/privacy/policy/" target="_blank" rel="noopener noreferrer">Đọc chính sách quyền riêng tư của Meta (mở tab mới)</a></p>}
          </section>)}
          <section id="registration" className={styles.section} aria-labelledby="registration-heading">
            <h2 id="registration-heading">Đơn đăng ký trên website</h2>
            <p>CSAT dùng mã tạo từ địa chỉ IP để giới hạn lượt gửi và cho phép quản trị viên chặn tạm thời các đơn đến từ cùng một mạng. Portal không lưu địa chỉ IP gốc vào đơn hoặc gửi địa chỉ này qua email.</p>
          </section>
          <section id="portal-cookies" className={styles.section} aria-labelledby="portal-cookies-heading">
            <h2 id="portal-cookies-heading">Cookie trên website và Portal</h2>
            <p>Website sử dụng cookie và bộ nhớ trình duyệt để giữ phiên đăng nhập Supabase, xác minh bảo mật và các cài đặt phục vụ vận hành. Từ chối cookie tùy chọn không đăng xuất tài khoản hoặc tắt bảo vệ đăng nhập.</p>
            <p>Nhóm cần thiết luôn bật, bao gồm Vercel Analytics để đo lượt truy cập trang công khai. Vercel Analytics không sử dụng cookie theo dõi; việc xếp nhóm ở đây là cách tổ chức cài đặt của website. Nhóm tùy chọn gồm Vercel Speed Insights để đo hiệu năng trang công khai.</p>
            <p>Cả hai nhóm mặc định bật, kể cả khi bạn chưa chọn. Nút Từ chối chỉ tắt nhóm tùy chọn; nút Đồng ý lưu trạng thái công tắc đang chọn. Cửa sổ chỉ tự hiện trong lần truy cập đầu trên trình duyệt này; lựa chọn và dấu đã hiển thị được lưu đến khi bạn xóa dữ liệu website.</p>
            <p>Đo lường không được gửi từ trang đăng nhập hoặc khu vực riêng của Portal. Địa chỉ trang gửi đi không chứa phần truy vấn hoặc mã neo. Đổi nhóm tùy chọn tại đây: <CookiePreferencesButton />.</p>
            <p>Nếu trình duyệt chặn cookie hoặc bộ nhớ, website không thể tự cấp quyền thay cho bạn và có thể không nhớ được lựa chọn sau khi đóng hoặc tải lại trang. Mục này cập nhật ngày 14/11/2026, độc lập với phạm vi tư vấn Messenger bên trên.</p>
          </section>
          <section id="contact" className={styles.contact} aria-labelledby="contact-heading">
            <h2 id="contact-heading">Liên hệ về dữ liệu</h2>
            <p>Gửi yêu cầu trực tiếp đến CSAT Tutor qua email hoặc Zalo.</p>
            <div className={styles.actions}>
              <a href={`mailto:${privacyPolicy.email}`}>{privacyPolicy.email}</a>
              <a href={publicZaloUrl} target="_blank" rel="noopener noreferrer">Zalo: 0917 791 599 <span className={styles.srOnly}>(mở tab mới)</span></a>
            </div>
          </section>
        </article>
      </div>
    </div>
  </PublicShell>;
}
