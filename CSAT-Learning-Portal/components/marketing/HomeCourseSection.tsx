import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Clock3, Users } from 'lucide-react';
import { enrollmentHref, publicCourses } from '@/lib/public-courses';
import { CoursePosterPreview } from './CoursePosterPreview';
import { HomeCourseCarousel } from './HomeCourseCarousel';
import './home-courses.css';

export function HomeCourseSection() {
  return <HomeCourseCarousel>
    {[-1, 0, 1].flatMap(copy => publicCourses.map(course => <article
      className="csat-course" data-course={course.code} data-copy={copy}
      aria-label={`Lớp ${course.code} — ${course.name}`} key={`${copy}-${course.code}`}
      inert={copy !== 0} aria-hidden={copy !== 0 ? true : undefined}
    >
      <div className="csat-course-top">
        <div><strong className="csat-course-rank" aria-hidden="true">{course.code}</strong><p className="csat-course-label">{course.label}</p></div>
        <CoursePosterPreview code={course.code} className="csat-course-poster" sizes="(max-width:400px) 120px, 144px" />
      </div>
      <div className="csat-course-body">
        <h3 className="csat-course-name"><span className="sr-only">Lớp {course.code} — </span>{course.name}</h3>
        <div className="csat-course-facts"><span><Clock3 aria-hidden="true" />{course.duration}</span><span><Users aria-hidden="true" />{course.size}</span></div>
        <div className="csat-course-audience"><h4>Đối tượng</h4><p>{course.audience}</p></div>
        <div className="csat-course-learning">
          <p className="csat-course-scope">{course.scope}</p>
          <h4>{course.code === 'E' || course.code === 'K' ? 'Các bước trao đổi' : 'Hướng phát triển'}</h4>
          <ol>{course.steps.map((step, index) => <li key={step.title}><span aria-hidden="true">0{index + 1}</span><div><h4>{step.title}</h4><p>{step.description}</p></div></li>)}</ol>
        </div>
        <div className="csat-course-knowledge"><h4>{course.code === 'E' || course.code === 'K' ? 'Định hướng & hình thức' : 'Nội dung học'}</h4><ul className="csat-course-tags">{course.tags.map(tag => <li key={tag}>{tag}</li>)}</ul></div>
        <div className="csat-course-bottom">
          <p className="csat-course-price"><strong>{course.price || 'Trao đổi học phí'}</strong><span>{course.price ? '/ buổi' : 'Cùng đội ngũ CSAT'}</span></p>
          <Link className="csat-course-cta" href={enrollmentHref(course.code)}>Đăng ký lớp {course.code}<ArrowUpRight aria-hidden="true" /></Link>
          <Link className="csat-course-detail" href={`/roadmap/${course.code.toLowerCase()}`}>Xem chi tiết lớp {course.code}<ArrowRight aria-hidden="true" /></Link>
        </div>
      </div>
    </article>))}
  </HomeCourseCarousel>;
}
