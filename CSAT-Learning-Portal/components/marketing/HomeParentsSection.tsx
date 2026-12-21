import Link from 'next/link';
import { ArrowUpRight, CalendarDays, FileText, MessageCircle, Route, Users } from 'lucide-react';
import './home-parents.css';

const nodes = [
  { icon: CalendarDays, title: 'Buổi học', description: 'Nội dung & điểm danh', detail: 'Nhìn lại từng buổi học' },
  { icon: MessageCircle, title: 'Nhận xét gia sư', description: 'Ghi nhận việc học của con', detail: 'Hiểu phần cần củng cố' },
  { icon: Route, title: 'Lộ trình học tập', description: 'Biết nội dung đang học', detail: 'Cùng xác định bước tiếp theo' },
  { icon: FileText, title: 'Học phí rõ ràng', description: 'Theo dõi kỳ & thanh toán', detail: 'Thông tin trong cùng một cổng' },
];

export function HomeParentsSection() {
  return <section className="csat-parent-section section wrap" aria-labelledby="parents-title">
    <h2 id="parents-title">Đồng hành cùng con</h2>
    <p className="csat-parent-caption">Một lộ trình · Cùng đồng hành</p>
    <div className="csat-parent-map">
      {nodes.slice(0, 2).map(({ icon: Icon, title, description, detail }) => <div className="csat-parent-node" key={title}><Icon aria-hidden="true" /><h3>{title}</h3><p>{description}</p><span>{detail}</span></div>)}
      <div className="csat-parent-core"><span className="eyebrow">CSAT PORTAL</span><Users aria-hidden="true" /><strong>Cùng hiểu.<br />Cùng đồng hành.</strong><Link href="/parents">Theo dõi quá trình học<ArrowUpRight aria-hidden="true" /></Link></div>
      {nodes.slice(2).map(({ icon: Icon, title, description, detail }) => <div className="csat-parent-node" key={title}><Icon aria-hidden="true" /><h3>{title}</h3><p>{description}</p><span>{detail}</span></div>)}
    </div>
  </section>;
}
