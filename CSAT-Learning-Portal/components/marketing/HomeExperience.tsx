import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Reveal } from './PublicMotion';
import { LearningValues, LessonTimeline } from './HomeLearningWidgets';
import { WhyCSAT } from './WhyCSAT';
import { TutorHero, TutorTeam } from './TutorShowcase';
import { HomeCourseSection } from './HomeCourseSection';
import { HomeParentsSection } from './HomeParentsSection';
import './home-experience.css';
export function HomeExperience() {
    return <div className="home-page home-overview"><noscript><style>{'.csat-public .home-page .value-panel[hidden]{display:block!important}.csat-public .home-page .value-tabs,.csat-public .home-page .lesson-controls{display:none}.csat-public .home-page .value-static-title{display:block}.csat-public .home-page .values-bulb img{opacity:1;transform:none}.csat-public .home-page .values-bulb:before{opacity:0}'}</style></noscript>
    <TutorHero />
    <LearningValues />
    <TutorTeam />
    <WhyCSAT />
    <HomeCourseSection />
    <LessonTimeline />
    <HomeParentsSection />
    <section className="home-final section wrap" aria-labelledby="final-title"><Reveal className="final-inner" tone="lime"><span className="final-mark" aria-hidden="true">{'{ }'}</span><p className="eyebrow">Mỗi người có một điểm khởi đầu</p><h2 id="final-title">Bắt đầu từ<br /><span>chính bạn.</span></h2><p>Bạn đang học đến đâu, muốn hiểu thêm điều gì?<br />Cùng CSAT tìm một hướng đi phù hợp.</p><Link className="btn" href="/roadmap#consultation">Chia sẻ mục tiêu với CSAT <ArrowUpRight /></Link><span className="final-pixel" aria-hidden="true"/></Reveal></section>
  </div>;
}
