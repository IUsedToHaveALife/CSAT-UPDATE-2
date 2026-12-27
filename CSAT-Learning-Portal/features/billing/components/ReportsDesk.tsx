'use client';
import { useViewState } from '@/components/layout/ViewState';
import { useSearchParams } from 'next/navigation';
import { useState, useEffect } from 'react';
import { ChevronDown, RefreshCw } from 'lucide-react';
import { currentDay } from '@/features/classes/components/deskModel';
import { post } from '@/features/students/components/studentModel';
import {
  emptyView,
  filtered,
  mon,
  prev,
  reportKeys,
  sections,
  tables,
  type Report,
  type View,
} from './reportModel';
import { ReportExport } from './ReportExport';
import { Highlights, Details } from './ReportInsights';
import s from './Reports.module.css';
import css from './Operations.module.css';

export function ReportsDesk() {
  const params = useSearchParams();
  const key = params.get('tab');
  const tab = key === 'oj' ? 2 : Math.max(0, reportKeys.indexOf(key || ''));
  const latest = currentDay().slice(0, 7);
  const validMonth = (value: string | null) =>
    value && /^20\d\d-(0[1-9]|1[0-2])$/.test(value) && value <= latest ? value : '';
  const month = validMonth(params.get('month')) || latest;
  const compare = validMonth(params.get('compare')) || prev(month);
  function period(nextMonth: string, nextCompare = prev(nextMonth)) {
    const next = new URLSearchParams(params);
    next.set('month', nextMonth);
    next.set('compare', nextCompare);
    window.history.replaceState(null, '', '?' + next);
  }
  const [showPeriod, setShowPeriod] = useState(false);
  const [views, setViews] = useViewState<Record<number, View>>('reports.views', {});
  const view = views[tab] ?? {
    ...emptyView,
    chart: tab === 1 ? 'cash' : 'students',
    table: key === 'oj' ? 1 : 0,
  };
  function clearCashAnchor() {
    if (window.location.hash === '#cash')
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  function change(patch: Partial<View>) {
    if (patch.table !== undefined) clearCashAnchor();
    setViews((all) => ({ ...all, [tab]: { ...view, ...patch } }));
  }
  function navigate(n: number) {
    const next = new URLSearchParams(params);
    next.set('tab', reportKeys[n]);
    next.set('month', month);
    next.set('compare', compare);
    window.history.pushState(null, '', '?' + next);
  }
  function select(label: string, owner = '') {
    clearCashAnchor();
    const target = tab === 0 ? (label === 'open' ? 0 : label === 'behind' ? 4 : 2) : tab;
    const table =
      label === 'open'
        ? tab === 1
          ? 4
          : 1
        : ['inactive', 'unknown', 'sync', 'noSync'].includes(label)
          ? 1
          : 0;
    setViews((all) => ({
      ...all,
      [target]: {
        ...emptyView,
        chart: all[target]?.chart ?? (target === 1 ? 'cash' : 'students'),
        table,
        owner,
        mode: label === 'open' ? '' : label,
      },
    }));
    if (target !== tab) navigate(target);
    requestAnimationFrame(() => {
      const section = document.getElementById('report-details');
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: 'start' });
    });
  }
  const [revision, refresh] = useState(0),
    [loaded, set] = useState<{ period: string; data: Report }>(),
    [error, warn] = useState('');
  const id = month + '/' + compare + '/' + revision;
  const data = loaded?.period === id ? loaded.data : undefined;
  useEffect(() => {
    let active = true;
    warn('');
    set(undefined);
    post<Report>({ op: 'journal', action: 'reports', month, compare }, 'operations')
      .then((d) => {
        if (active) set({ period: id, data: d });
      })
      .catch((e) => {
        if (active) warn(e.message);
      });
    return () => {
      active = false;
    };
  }, [month, compare, id]);
  useEffect(() => {
    if (!data || tab !== 1 || window.location.hash !== '#cash') return;
    if (view.table !== 0) {
      setViews((all) => ({ ...all, 1: { ...emptyView, chart: 'cash' } }));
      return;
    }
    const focus = document.querySelector<HTMLElement>('[data-report-return="true"]');
    (focus ?? document.getElementById('report-details'))?.scrollIntoView({
      block: focus ? 'center' : 'start',
    });
    focus?.focus({ preventScroll: true });
  }, [data, tab, setViews, view.table]);
  const result = data ? filtered(tables(data, tab, month, compare), view) : [];
  const props = data ? { d: data, tab, month, compare, view, change, select } : null;
  return (
    <main className={css.root + ' ' + s.desk}>
      <header className={css.row}>
        <div>
          <h1>Báo cáo vận hành</h1>
        </div>
        <div className={css.actions + ' ' + s.exportActions}>
          <button
            className={css.btn}
            onClick={() => refresh((n) => n + 1)}
            aria-label="Tải lại"
            title="Tải lại"
          >
            <RefreshCw size={16} />
            <span>Tải lại</span>
          </button>
          <ReportExport
            key={id + '/' + tab + '/' + Number(!!data)}
            data={data}
            tab={tab}
            month={month}
            compare={compare}
            view={view}
            result={result}
          />
        </div>
      </header>
      <button
        className={css.btn + ' ' + s.periodToggle}
        aria-expanded={showPeriod}
        onClick={() => setShowPeriod(!showPeriod)}
      >
        Tháng {mon(month)} · So với {mon(compare)} <ChevronDown size={14} />
      </button>
      <div className={s.period} data-hidden={!showPeriod}>
        <label>
          Tháng báo cáo
          <input
            type="month"
            aria-label="Tháng báo cáo"
            className={css.input}
            value={month}
            max={latest}
            min="2000-02"
            onChange={(e) => {
              if (e.target.value) {
                period(e.target.value);
              }
            }}
          />
        </label>
        <label>
          So sánh với
          <input
            type="month"
            aria-label="Tháng so sánh"
            className={css.input}
            value={compare}
            max={latest}
            min="2000-01"
            onChange={(e) => {
              if (e.target.value) period(month, e.target.value);
            }}
          />
        </label>
        <button
          className={css.btn}
          onClick={() => {
            period(latest);
          }}
        >
          Tháng này
        </button>
        <button
          className={css.btn}
          onClick={() => {
            period(prev(latest));
          }}
        >
          Tháng trước
        </button>
      </div>
      <nav aria-label="Trang báo cáo" className={s.tabs}>
        {[0, 2, 3, 4, 1].map((n) => (
          <button key={n} aria-pressed={tab === n} onClick={() => navigate(n)}>
            {sections[n]}
          </button>
        ))}
      </nav>
      {error && (
        <p role="alert" className={css.danger}>
          {error}
        </p>
      )}
      {!data && !error && <p>Đang tổng hợp dữ liệu…</p>}
      {props && (
        <>
          <Highlights {...props} />
          <Details {...props} result={result} />
        </>
      )}
    </main>
  );
}
