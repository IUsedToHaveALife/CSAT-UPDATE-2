'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useViewState } from '@/components/layout/ViewState';
import { CLASS_TYPES, PROGRAM_CODES, classKind, classProgramLabel } from '@/lib/class-programs';
import { percentage, paceLabel } from '@/lib/course-progress';
import { date } from '@/features/students/components/studentModel';
import { classPage, stats, text, type Open, type State } from './teachingModel';
import { ClassMenu, ClassName, DirectoryHeader, FixedWeek, type ClassOption } from './ClassDirectoryParts';
import ui from './ClassDirectory.module.css';

const empty = { search: '', status: '', flag: '', tutor: '', kind: '', program: '' };
const quick = ['Thiếu điểm danh', 'Chưa có lịch tiếp theo', 'Sắp kết thúc'];
const flags = [...quick, 'Thiếu gia sư', 'Chưa liên kết OJ', 'Thiếu chương trình', 'Có tạm dừng'];
const statuses = ['Đang hoạt động', 'Đã kết thúc'];
const label = (s: string) => s === quick[1] ? 'Chưa có buổi tiếp theo' : s;

export function ClassListLink() {
  const [saved] = useViewState('classes.filters', empty);
  return <Link className="text-muted-foreground hover:text-primary"
    href={saved.program ? '/admin/classes?program=' + encodeURIComponent(saved.program) : '/admin/classes'}>
    ← Lớp học
  </Link>;
}

export function ClassDirectory({ d, open }: { d: State; open: Open }) {
  const router = useRouter();
  const params = useSearchParams();
  const [saved, save] = useViewState('classes.filters', empty);
  const [anchor, remember] = useViewState('classes.anchor', { id: '', top: 0 });
  const [returnTo] = useState(anchor);
  const [draft, edit] = useState<typeof empty>();
  const search = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState('');
  const all = useMemo(() => d.classes.map(c => {
    const row = stats(d, c);
    const keywords = text([c.id, c.name, c.tutor, ...row.people.map(p => p.name)].join(' '));
    return { ...row, keywords };
  }), [d]);
  const codes = Array.from(new Set<string>([...PROGRAM_CODES, ...d.classes.map(c => c.program).filter(k => classProgramLabel(k))]));
  const program = codes.find(k => k === params.get('program')) || '';
  const filters = { ...saved, program };
  const initialVisit = useRef(true);
  const needle = text(filters.search.trim());
  const base = all.filter(({ c, flags, keywords }) =>
    keywords.includes(needle) && (!filters.status || flags.includes(filters.status)) &&
    (!filters.tutor || c.lead === filters.tutor) &&
    (!filters.kind || classKind(c.classType, c.program) === filters.kind) &&
    (!filters.program || c.program === filters.program));
  const rows = filters.flag ? base.filter(row => row.flags.includes(filters.flag)) : base;

  useLayoutEffect(() => {
    // Next updates search params after pushState. Only reconcile on URL changes.
    const entering = initialVisit.current;
    initialVisit.current = false;
    save(current => {
      if (entering && !returnTo.id && program) return { ...empty, program };
      return current.program === program ? current : { ...current, program };
    });
  }, [program, save, returnTo]);
  useLayoutEffect(() => {
    if (!returnTo.id) return;
    const el = document.getElementById('room-' + returnTo.id);
    if (el) {
      el.querySelector('a')?.focus({ preventScroll: true });
      window.scrollBy({ top: el.getBoundingClientRect().top - returnTo.top, behavior: 'instant' });
    } else search.current?.focus();
    remember({ id: '', top: 0 });
  }, [returnTo, remember]);

  useLayoutEffect(() => {
    if (editing && !document.getElementById('room-' + editing) && document.activeElement === document.body) {
      search.current?.focus();
    }
  }, [d, editing]);

  function editClass(room: string, kind: 'transfer' | 'extend' | 'close' | 'cancel') {
    setEditing(room);
    open({ kind, room });
  }

  function update(patch: Partial<typeof empty>) {
    const next = { ...filters, ...patch };
    if (next.program !== (params.get('program') ?? '')) {
      const url = new URL(window.location.href);
      if (next.program) url.searchParams.set('program', next.program);
      else url.searchParams.delete('program');
      url.searchParams.delete('page');
      window.history.pushState(null, '', url);
    }
    save({ ...next, program });
  }
  function field(key: Exclude<keyof typeof empty, 'search'>, title: string, values: string[],
    display: (key: string) => string = label, dialog = true) {
    return <select aria-label={title} value={(dialog && draft ? draft : filters)[key]}
      onChange={e => dialog && draft ? edit({ ...draft, [key]: e.target.value }) : update({ [key]: e.target.value })}>
      <option value="">{title}</option>
      {values.map(v => <option key={v} value={v}>{display(v)}</option>)}
    </select>;
  }
  const tutorNames = new Map(d.tutors.map(t => [t.id, t.name]));
  const commonFields = <>
    {field('status', 'Trạng thái', statuses, label, false)}
    {field('program', 'Chương trình', codes, code => classProgramLabel(code, code), false)}
  </>;
  const chips = [
    ['status', filters.status], ['program', filters.program], ['kind', filters.kind],
    ['tutor', tutorNames.get(filters.tutor) || ''], ['flag', label(filters.flag)],
  ].filter(([, v]) => v);
  const total = filters.flag ? rows.length + '/' + base.length : base.length;

  return <div className={ui.directory}>
    <DirectoryHeader local/>
    <div className={ui.panel}>
      <div className={ui.toolbar}>
        <label className={ui.search}>
          <Search size={17} aria-hidden/>
          <input type="search" aria-label="Tìm lớp" placeholder="Tìm lớp…" title="Mã, tên lớp, học sinh, gia sư"
            ref={search} value={filters.search} onChange={e => update({ search: e.target.value })}/>
        </label>
        <div className={ui.desktop}>{commonFields}</div>
        <Dialog open={!!draft} onOpenChange={visible => edit(visible ? filters : undefined)}>
          <DialogTrigger className={ui.trigger}>
            <SlidersHorizontal size={16}/> Bộ lọc{chips.length ? ' · ' + chips.length : ''}
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader><DialogTitle>Bộ lọc lớp học</DialogTitle></DialogHeader>
            {draft && <div className={ui.fields}>
              <label>Trạng thái{field('status', 'Tất cả trạng thái', statuses)}</label>
              <label>Chương trình{field('program', 'Tất cả chương trình', codes, k => classProgramLabel(k, k))}</label>
              <label>Gia sư{field('tutor', 'Tất cả gia sư', [...tutorNames.keys()], k => tutorNames.get(k) || k)}</label>
              <label>Loại lớp{field('kind', 'Tất cả loại lớp', CLASS_TYPES)}</label>
              <label>Điều kiện theo dõi{field('flag', 'Tất cả điều kiện', flags)}</label>
            </div>}
            <DialogFooter className="flex-row flex-wrap">
              <Button variant="ghost" className="mr-auto" onClick={() => edit(empty)}>Đặt lại</Button>
              <Button variant="outline" onClick={() => edit(undefined)}>Hủy</Button>
              <Button onClick={() => { if (draft) update(draft); edit(undefined); }}>Xem kết quả</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <button className={ui.reset} aria-label="Đặt lại" title="Đặt lại" onClick={() => update(empty)}>
          <RotateCcw size={16}/><span>Đặt lại</span>
        </button>
      </div>
      <div className={ui.summary}>
        <strong role="status">{total} lớp</strong>
        {chips.map(([key, value]) => <button className={ui.chip} key={key} aria-label={'Bỏ lọc ' + value}
          onClick={() => update({ [key]: '' })}>{value}<X size={13}/></button>)}
        <div className={ui.quick}>
          {quick.map(k => <button key={k} aria-pressed={filters.flag === k}
            title={k === quick[2] ? 'Còn tối đa 2 buổi theo lịch hoặc còn tối đa 14 ngày đến hạn' : undefined}
            onClick={() => update({ flag: filters.flag === k ? '' : k })}>
            {label(k)} <b>{base.filter(row => row.flags.includes(k)).length}</b>
          </button>)}
        </div>
      </div>

      {!rows.length ? <div className={ui.empty}>
        {all.length ? <>Không có lớp phù hợp. <button onClick={() => update(empty)}>Xóa bộ lọc</button></>
          : <>Chưa có lớp học. <Link href="/admin/classes/new">Tạo lớp</Link></>}
      </div> : <table className={ui.table}>
        <thead><tr><th>Lớp học</th><th>Gia sư và sĩ số</th><th>Lịch học cố định</th><th>Tiến độ</th><th>Thao tác</th></tr></thead>
        <tbody>{rows.map(({ c, done, live, people, active }) => {
          const href = classPage(c.id);
          const schedule = '?tab=schedule' + (filters.flag === quick[0] ? '&status=missing' : '');
          function mark() {
            const el = document.getElementById('room-' + c.id);
            if (el) remember({ id: c.id, top: el.getBoundingClientRect().top });
          }
          function go(tab = '') {
            mark();
            router.push(href + tab);
          }
          const options: ClassOption[] = [
            { label: 'Xem chi tiết', run: () => go() },
            { label: 'Buổi học', run: () => go(schedule) },
            { label: 'Học sinh', run: () => go('?tab=students') },
          ];
          if (active) options.push(
            { label: 'Đổi gia sư', run: () => editClass(c.id, 'transfer') },
            { label: 'Gia hạn', run: () => editClass(c.id, 'extend') },
            { label: c.stop ? 'Hủy lịch kết thúc' : 'Kết thúc lớp', destructive: true,
              run: () => editClass(c.id, c.stop ? 'cancel' : 'close') },
          );
          const pace = c.pace;
          return <tr key={c.id} id={'room-' + c.id} onClickCapture={e => {
            if (!e.ctrlKey && !e.metaKey && (e.target as Element).closest('a')) mark();
          }}>
            <td><ClassName name={c.name} kind={c.classType} code={c.program} href={href}
              status={active ? 'Đang hoạt động' : 'Đã kết thúc'} active={active}/>
              {c.stop && <small>Ngừng từ {date(c.stop.day)} {c.stop.error}</small>}
            </td>
            <td>{c.tutor || 'Chưa phân công'}<small>{people.length} học sinh</small></td>
            <td><FixedWeek week={c.fixedWeek}/></td>
            <td>
              <div>{live.length ? 'Đã học ' + done.length + '/' + live.length + ' buổi' : 'Chưa xếp lịch'}</div>
              <Link href={href + '?tab=program'} className={ui.progress}>
                {!c.program ? 'Chưa gắn chương trình' : pace?.percent == null ? 'Chưa có tiến độ' : 'Chương trình ' + percentage(pace.percent)}
                {pace && <>
                  <small>{paceLabel({ ...pace, review: pace.phase === 'review' })}</small>
                  {!!pace.pending && <small>{pace.pending} chờ duyệt</small>}
                  {!!pace.missing && <small>{pace.missing} chưa chốt</small>}
                </>}
              </Link>
            </td>
            <td><ClassMenu name={c.name} options={options}/></td>
          </tr>;
        })}</tbody>
      </table>}
    </div>
  </div>;
}
