import { captchaPresentation } from '@/lib/turnstile';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { publicCourseDescriptions, publicPageMetadata, publicPrivateRobots } from '@/lib/public-seo';
import { courseStructuredData } from '@/lib/public-structured-data';
import { PublicStructuredData } from '@/components/marketing/PublicStructuredData';
import { ArrowRight, ArrowUpRight, Clock3, Users, UserRound, Compass, BookOpen } from 'lucide-react';
import curriculum from '@/lib/learning-curriculum-20260922.json';
import { PublicShell } from '@/components/marketing/PublicShell';
import { PublicConsultation } from '@/components/marketing/PublicConsultation';
import '@/components/marketing/roadmap-experience.css';
import '@/components/marketing/roadmap-detail-base.css';
import { enrollmentHref, publicCourses } from '@/lib/public-courses';
import { publicRoadmapContent } from '@/lib/public-roadmap-content';
import { CoursePoster } from '@/components/marketing/RoadmapCourseSection';
import { CourseCurriculum, CoursePathway, CourseSpecialDirection, CourseOutcomes } from '@/components/marketing/CourseDetailContent';
import '@/components/marketing/roadmap-editorial.css';
import '@/components/marketing/course-detail.css';

const aliases: Record<string, string> = { 'nang-cao': 'c', advanced: 'c', custom: 'k', 'tuy-chinh': 'k' };
const overviewAliases = ['co-ban', 'basic'];
const enrollmentAliases = ['hsgqg', 'voi', 'prevoi'];

function resolveCourse(program: string) {
  const slug = Object.hasOwn(aliases, program) ? aliases[program] : program;
  return publicCourses.find(course => course.code.toLowerCase() === slug);
}

export function generateStaticParams() {
  const slugs = publicCourses.map(course => course.code.toLowerCase());
  return [...slugs, ...Object.keys(aliases), ...overviewAliases, ...enrollmentAliases].map(program => ({ program }));
}
export const dynamicParams = false;
export async function generateMetadata({ params }: { params: Promise<{ program: string }> }): Promise<Metadata> {
  const { program } = await params;
  if (overviewAliases.includes(program) || enrollmentAliases.includes(program)) return { robots: publicPrivateRobots };
  const course = resolveCourse(program);
  if (!course) notFound();
  return publicPageMetadata({ path: `/roadmap/${course.code.toLowerCase()}`, title: `Lớp ${course.code} — ${course.name} | CSAT`, description: publicCourseDescriptions[course.code] });
}
const contextValues: Record<string, Record<string, string>> = {
  level: { primary: 'Tiểu học', thcs: 'THCS', thpt: 'THPT' },
  goal: { undecided: 'Khám phá, cần tư vấn', start: 'Bắt đầu học lập trình', thcs: 'HSG cấp THCS', specialist: 'Chuyên Tin', province: 'HSG tỉnh cấp THPT' },
  background: { unsure: 'Chưa rõ, muốn trao đổi', new: 'Chưa học lập trình', syntax: 'Đang làm quen cú pháp', practice: 'Đã tự giải một số bài lập trình' },
};
export default async function CoursePage({ params, searchParams }: { params: Promise<{ program: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ program }, search] = await Promise.all([params, searchParams]);
  if (overviewAliases.includes(program)) permanentRedirect('/roadmap');
  if (enrollmentAliases.includes(program)) permanentRedirect('/enroll#details');
  if (Object.hasOwn(aliases, program)) {
    const preserved = new URLSearchParams();
    for (const [name, options] of Object.entries(contextValues)) {
      const value = search[name];
      if (typeof value === 'string' && Object.hasOwn(options, value)) preserved.set(name, value);
    }
    permanentRedirect(`/roadmap/${aliases[program]}${preserved.size ? `?${preserved}` : ''}`);
  }
  const course = resolveCourse(program);
  if (!course) notFound();
  const code = course.code;
  const template = curriculum.find(item => item.program === (code === 'C' ? 'advanced' : 'basic'))!;
  const stages = template.stages.filter(stage => code === 'C' || stage.part === code);
  const content = publicRoadmapContent[code];
  const query = new URLSearchParams();
  const context = [`${code} — ${course.name}`];
  for (const [name, options] of Object.entries(contextValues)) {
    const value = search[name];
    if (typeof value === 'string' && Object.hasOwn(options, value)) { query.set(name, value); context.push(options[value]); }
  }
  const linkTo = (code: string) => `/roadmap/${code}${query.size ? `?${query}` : ''}`;
  return <PublicShell><PublicStructuredData data={courseStructuredData(code)} /><div className={`roadmap-experience rm-course-page rm-detail-${program}`}>
    <header className="wrap rm-course-intro">
      <nav className="rm-course-switch" aria-label="Khám phá các lớp">{publicCourses.map(item => <Link href={linkTo(item.code.toLowerCase())} key={item.code} aria-current={code === item.code ? 'page' : undefined}><b>{item.code}</b>{item.name}<ArrowUpRight aria-hidden="true" size={16} /></Link>)}</nav>
      <nav className="rm-breadcrumb" aria-label="Đường dẫn"><Link href="/">Giới thiệu</Link><span aria-hidden="true">/</span><Link href="/roadmap">Lộ trình học tập</Link><span aria-hidden="true">/</span><span aria-current="page">{course.code}</span></nav>
      <div className="rm-course-hero"><div className="rm-detail-copy"><p className="eyebrow">Lớp {course.code} / {course.name}</p><h1>{content.headline[0]}<br /><em>{content.headline[1]}</em></h1><div className="rm-heading-facts"><span><Clock3 size={17} aria-hidden="true" />{course.duration}</span><span><Users size={17} aria-hidden="true" />{course.size}</span></div><p className="rm-course-lead">{content.introduction}</p><div className="rm-detail-enrollment"><Link className="btn" href={enrollmentHref(code)}>Đăng ký học lớp {course.code} <ArrowRight aria-hidden="true" size={18} /></Link><p className="rm-schedule-note">*Lịch học sắp xếp thuận tiện nhất cho học viên theo từng đợt tuyển sinh; trao đổi cụ thể cùng CSAT ngay bây giờ!</p></div></div><CoursePoster code={code} sizes="(max-width: 600px) 112px, (max-width: 900px) 28vw, 40vw" priority /></div>
      <div className="rm-course-facts"><div><UserRound aria-hidden="true" size={25} /><h2>ĐỐI TƯỢNG</h2><p>{course.audience}</p></div><div><Compass aria-hidden="true" size={25} /><h2>CÙNG CHỌN ĐIỂM BẮT ĐẦU</h2><p>{content.foundation}</p></div><div><BookOpen aria-hidden="true" size={25} /><h2>THÔNG TIN LỚP</h2>{course.price ? <><strong>{course.price}<small> / buổi</small></strong><p>{course.duration} · {course.size}.</p></> : <p>{code === 'E' ? '3–4 học sinh · 2 giờ / buổi. Thi tuyển đầu vào riêng từ lớp C; học phí trao đổi cùng đội ngũ.' : 'Trao đổi cụ thể cùng đội ngũ về nền tảng, thời lượng và học phí.'}</p>}</div></div>
    </header>
    <CoursePathway code={code} />
    {code === 'E' || code === 'K' ? <CourseSpecialDirection code={code} /> : <CourseCurriculum code={code} stages={stages} />}
    <CourseOutcomes code={code} />
    <section className="rm-consult-section" id="consultation"><div className="wrap rm-consult-layout"><div><p className="eyebrow">Cùng CSAT chọn bước tiếp theo</p><h2>Chia sẻ việc học.<br /><em>Cùng chọn hướng đi.</em></h2><p>Bạn đang quan tâm {course.name.toLowerCase()}? Hãy bắt đầu từ những điều đã học và mục tiêu muốn hướng tới.</p><div className="rm-consult-context"><span className="mono">NỘI DUNG QUAN TÂM</span><p>{context.join(' · ')}</p></div></div><PublicConsultation captcha={captchaPresentation('consultation_submit')} kind="consultation" context={context.join(' · ')} defaultCourse={code} /></div></section>
  </div></PublicShell>;
}
