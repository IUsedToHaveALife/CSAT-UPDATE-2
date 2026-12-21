'use client';

import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';

/** Loop copies are hidden without JS; only one copy of each course is focusable. */
export function HomeCourseCarousel({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = rootRef.current!;
    const track = root.querySelector<HTMLElement>('.csat-course-track')!;
    const all = Array.from(track.children) as HTMLElement[];
    const cards = all.filter(card => card.dataset.copy === '0');
    const position = root.querySelector<HTMLElement>('.csat-course-position')!;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let moving = false;
    let width = 0;
    const count = cards.length;
    const step = () => cards[1].offsetLeft - cards[0].offsetLeft;
    const padding = () => parseFloat(getComputedStyle(track).paddingLeft);
    const logicalIndex = () => step() > 0 ? Math.round((track.scrollLeft - cards[0].offsetLeft + padding()) / step()) : null;
    const actions = (card: HTMLElement) => Array.from(card.querySelectorAll<HTMLElement>('a, button')).filter(item => !item.closest('dialog'));
    function moveFocus(from: HTMLElement, to?: HTMLElement) {
      if (!to || !from.contains(document.activeElement)) return;
      const index = actions(from).indexOf(document.activeElement as HTMLElement);
      to.inert = false;
      to.removeAttribute('aria-hidden');
      actions(to)[Math.max(0, index)]?.focus({ preventScroll: true });
    }
    function accessibleCopies() {
      const center = track.scrollLeft + track.clientWidth / 2;
      cards.forEach(card => {
        const group = all.filter(item => item.dataset.course === card.dataset.course);
        const active = group.find(item => item.contains(document.activeElement)) || group.reduce((best, item) =>
          Math.abs(item.offsetLeft + item.offsetWidth / 2 - center) < Math.abs(best.offsetLeft + best.offsetWidth / 2 - center) ? item : best);
        group.forEach(item => {
          item.inert = item !== active;
          if (item === active) item.removeAttribute('aria-hidden');
          else item.setAttribute('aria-hidden', 'true');
        });
      });
    }
    function normalize() {
      // Native poster dialogs retain their trigger until they close.
      if (track.querySelector('dialog[open]')) { moving = false; return; }
      const index = logicalIndex();
      if (index === null) { width = 0; moving = false; return; }
      const normalized = ((index % count) + count) % count;
      if (index !== normalized) {
        const from = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.csat-course');
        if (from && track.contains(from)) moveFocus(from, all.find(item => item.dataset.course === from.dataset.course &&
          Math.abs(item.offsetLeft - from.offsetLeft - (normalized - index) * step()) < 2));
        track.scrollTo({ left: track.scrollLeft + (normalized - index) * step(), behavior: 'instant' });
      }
      accessibleCopies();
      const text = `Lớp ${cards[normalized].dataset.course} · ${normalized + 1} / ${count}`;
      if (position.textContent !== text) position.textContent = text;
      moving = false;
    }
    function schedule() { clearTimeout(timer); timer = setTimeout(normalize, 180); }
    function shift(direction: number) {
      if (moving) return;
      const index = logicalIndex();
      if (index === null) return;
      moving = true;
      track.scrollTo({ left: cards[0].offsetLeft - padding() + (index + direction) * step(),
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      clearTimeout(timer); timer = setTimeout(normalize, 500);
    }
    function keydown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || (event.target as HTMLElement).closest('dialog')) return;
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      if (moving) return;
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      const from = (event.target as HTMLElement).closest<HTMLElement>('.csat-course');
      if (from) moveFocus(from, all[all.indexOf(from) + direction]);
      shift(direction);
    }
    function align() {
      if (track.querySelector('dialog[open]')) { width = 0; return; }
      if (!track.clientWidth || step() <= 0) { width = 0; return; }
      if (width === track.clientWidth) return;
      const index = logicalIndex();
      width = track.clientWidth;
      const from = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.csat-course');
      // Keep the selected course when resizing instead of resetting to A.
      const selected = from?.dataset.course || position.dataset.course || cards[0].dataset.course;
      const selectedIndex = cards.findIndex(card => card.dataset.course === selected);
      if (from) moveFocus(from, cards[selectedIndex]);
      track.scrollTo({ left: cards[0].offsetLeft - padding() + Math.max(0, selectedIndex) * step(), behavior: 'instant' });
      if (index !== null) normalize();
    }
    function scroll() {
      accessibleCopies();
      const index = logicalIndex();
      if (index !== null) position.dataset.course = cards[((index % count) + count) % count].dataset.course;
      schedule();
    }
    function closed() { align(); schedule(); }
    const prev = root.querySelector<HTMLButtonElement>('[data-course-prev]')!;
    const next = root.querySelector<HTMLButtonElement>('[data-course-next]')!;
    const previous = () => shift(-1);
    const following = () => shift(1);
    root.dataset.ready = 'true';
    prev.addEventListener('click', previous);
    next.addEventListener('click', following);
    track.addEventListener('scroll', scroll, { passive: true });
    track.addEventListener('focusout', schedule);
    track.addEventListener('close', closed, true);
    track.addEventListener('keydown', keydown);
    const observer = new ResizeObserver(align);
    observer.observe(track);
    align();
    return () => {
      observer.disconnect(); clearTimeout(timer);
      prev.removeEventListener('click', previous); next.removeEventListener('click', following);
      track.removeEventListener('scroll', scroll); track.removeEventListener('focusout', schedule);
      track.removeEventListener('close', closed, true); track.removeEventListener('keydown', keydown);
      delete root.dataset.ready;
      all.forEach(card => { card.inert = card.dataset.copy !== '0'; if (card.inert) card.setAttribute('aria-hidden', 'true'); else card.removeAttribute('aria-hidden'); });
    };
  }, []);

  return <section ref={rootRef} className="csat-courses section" id="courses" aria-labelledby="courses-title">
    <div className="csat-courses-heading wrap">
      <div><p className="eyebrow">Chọn hướng học tiếp</p><h2 id="courses-title">Từ bước đầu đến mục tiêu xa hơn</h2></div>
      <div className="csat-course-controls"><button type="button" data-course-prev aria-label="Khóa học trước"><ArrowLeft aria-hidden="true" /></button><button type="button" data-course-next aria-label="Khóa học tiếp theo"><ArrowRight aria-hidden="true" /></button></div>
    </div>
    <div className="csat-course-stage">
      <div className="csat-course-art" aria-hidden="true"><span>{'{ }'}</span><span>++</span><span>→</span></div>
      <div className="csat-course-track" role="region" aria-label="Lướt các khóa học" tabIndex={0}>{children}</div>
    </div>
    <p className="csat-course-position" aria-live="polite" aria-atomic="true" />
    <p className="csat-course-note">Lịch mở lớp được trao đổi theo đợt tuyển sinh. <Link href="/roadmap#choose-roadmap">Chưa rõ bắt đầu ở đâu?</Link></p>
  </section>;
}
