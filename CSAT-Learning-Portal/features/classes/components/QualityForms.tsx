'use client';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/use-dialog';
import { date } from '@/features/students/components/studentModel';
import { plus, roomName, student } from './teachingModel';
import { type Desk, type Rules, type Alert, type Follow, dayText, send } from './deskModel';
import { assigned, responsible, detailText } from './qualityModel';
import css from './Quality.module.css';

const fields = {
  absence: 'Vắng liên tiếp (buổi)',
  attendance: 'Chuyên cần dưới (%)',
  minimum: 'Số buổi tối thiểu để xét',
  homework: 'Chưa nộp BTVN liên tiếp (buổi)',
  decline: 'Kết quả giảm liên tiếp (buổi)',
  hold: 'Nhắc trước khi học lại (ngày)',
  ending: 'Nhắc cuối lớp (ngày)',
  due: 'Hạn nhận xét (0 = cuối tháng)',
  target: 'Mục tiêu tháng (buổi, 0 = bỏ qua)',
};
const boolFields = {
  requireHomework: 'Yêu cầu BTVN',
  requireReview: 'Yêu cầu nhận xét tháng',
};

type Modal = {
  close: () => void;
  saved: (message: string) => void;
  month: string;
  d: Desk;
  reload: () => void;
};
type RuleKey = keyof Rules;
const labels = { ...fields, ...boolFields };
const sections: [string, RuleKey[]][] = [
  ['Chuyên cần', ['absence', 'attendance', 'minimum']],
  ['Bài tập và kết quả', ['homework', 'decline', 'requireHomework']],
  ['Lịch và tiến độ', ['hold', 'ending', 'target']],
  ['Nhận xét tháng', ['due', 'requireReview']],
];
function useEditor({ month, saved, close }: Modal) {
  const { confirm, ConfirmDialog } = useConfirm();
  const [busy, wait] = useState(false),
    [error, fail] = useState('');
  const lock = useRef(false);
  async function discard(dirty: boolean) {
    if (lock.current) return false;
    return (
      !dirty ||
      (await confirm({
        title: 'Bỏ thay đổi chưa lưu?',
        description: 'Nội dung vừa nhập sẽ mất.',
        confirmText: 'Bỏ thay đổi',
        cancelText: 'Tiếp tục sửa',
        variant: 'destructive',
      }))
    );
  }
  async function save(input: object, message: string) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail('');
    try {
      await send({ op: 'confirm', month, input });
      saved(message);
    } catch (e) {
      fail((e as Error).message);
      lock.current = false;
      wait(false);
    }
  }
  return {
    busy,
    error,
    fail,
    save,
    ConfirmDialog,
    discard,
    exit: async (dirty: boolean) => {
      if (await discard(dirty)) close();
    },
  };
}
function Panel({
  title,
  description,
  children,
  actions,
  submit,
  editor,
  dirty,
  wide,
  open = true,
  reload,
}: {
  title: string;
  description: string;
  children: ReactNode;
  actions: ReactNode;
  submit: (e: FormEvent<HTMLFormElement>) => void;
  editor: ReturnType<typeof useEditor>;
  dirty: boolean;
  wide?: boolean;
  open?: boolean;
  reload: () => void;
}) {
  const { busy, error, exit, ConfirmDialog } = editor;
  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!v) void exit(dirty);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className={css.panel + ' ' + (wide ? 'sm:max-w-4xl' : 'sm:max-w-xl')}
        >
          <form onSubmit={submit} className={css.form}>
            <div className={css.heading}>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </div>
            <div className={css.body}>
              <fieldset disabled={busy}>{children}</fieldset>
            </div>
            <footer>
              {error && (
                <div role="alert">
                  {error}{' '}
                  <button type="button" className="underline" onClick={() => reload()}>
                    Tải lại dữ liệu
                  </button>
                </div>
              )}
              <div data-admin-actions className={css.actions}>
                <Button variant="outline" type="button" disabled={busy} onClick={() => void exit(dirty)}>
                  Đóng
                </Button>
                {actions}
              </div>
            </footer>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog />
    </>
  );
}

export function Settings(props: Modal & { room: string }) {
  const { d, room, reload } = props;
  const [key, choose] = useState(room || 'all'),
    [sid, lesson] = useState('');
  const editor = useEditor(props);
  const [reason, explain] = useState(''),
    [reset, inherit] = useState(false);
  const [preview, check] = useState(false);
  const [values, change] = useState<Partial<Record<RuleKey, string | boolean>>>({});
  const [requirement, setRequirement] = useState('');
  const [baseline, restore] = useState(d);
  const c = baseline.classes.find((x) => x.id === key);
  const category = c?.classType ? 'type:' + c.classType : '';
  const higher = (category && baseline.rules[category]) || baseline.rules.all;
  const base = baseline.rules[key] || higher;
  const parent = sid ? base : higher;
  const source = category && baseline.rules[category] ? 'loại lớp ' + c?.classType : 'trung tâm';
  const scope = key === 'all' ? 'Toàn trung tâm' : c?.name || 'Loại lớp · ' + key.slice(5);
  const old = baseline.overrides[sid];
  const selected = requirement || (old == null ? 'auto' : old ? 'yes' : 'no');
  const dirty = !!(reason || reset || Object.keys(values).length || requirement);
  const updated = Object.fromEntries(
    (Object.keys(labels) as RuleKey[]).map((k) => [
      k,
      typeof base[k] === 'boolean' ? (values[k] ?? base[k]) : Number(values[k] ?? base[k]),
    ]),
  ) as Rules;
  const next = reset ? higher : updated;
  const body = sid ? (selected === 'auto' ? null : selected === 'yes') : reset ? null : updated;
  const before = sid ? (old ?? null) : (baseline.rules[key] ?? null);
  const session = baseline.sessions.find((s) => s.id === sid && s.room === key && s.status !== 'cancelled');
  const name = session ? scope + ' · ' + dayText(session) : scope;
  const effective = sid
    ? 'Theo lớp · ' + (base.requireHomework ? 'Bắt buộc' : 'Miễn BTVN')
    : 'Theo ' + source;
  const display = (v: unknown) => (typeof v === 'boolean' ? (v ? 'Có' : 'Không') : String(v));
  async function switchTo(target: string, id: string) {
    if (!(await editor.discard(dirty))) return;
    choose(target);
    lesson(id);
    restore(d);
    explain('');
    inherit(false);
    change({});
    setRequirement('');
    editor.fail('');
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (baseline !== d) return;
    if (sid && !session) {
      editor.fail('Buổi học không còn khả dụng. Chọn lại buổi học.');
      return;
    }
    if (!reason.trim()) {
      editor.fail('Cần ghi rõ lý do.');
      return;
    }
    if (!preview) {
      editor.fail('');
      check(true);
      return;
    }
    void editor.save(
      {
        kind: 'rules',
        key: sid ? 'lesson:' + sid : key,
        body,
        prior: before,
        ...(key === 'all' ? {} : { parent }),
        reason: reason.trim(),
      },
      'Đã cập nhật tiêu chí.',
    );
  }
  const options = ['Theo lớp', 'Bắt buộc', 'Miễn BTVN'];
  const hw = (v: unknown) => options[v == null ? 0 : v ? 1 : 2];
  return (
    <Panel
      wide
      editor={editor}
      title="Tiêu chí cảnh báo"
      description={
        preview ? 'Xem trước · ' + name : 'Quy định cho trung tâm, loại lớp, lớp hoặc một buổi học.'
      }
      {...{ submit, dirty, reload }}
      actions={
        <>
          {preview && (
            <Button type="button" variant="outline" disabled={editor.busy} onClick={() => check(false)}>
              Chỉnh lại
            </Button>
          )}
          <Button type="submit" disabled={editor.busy || baseline !== d}>
            {preview ? 'Xác nhận' : 'Xem trước'}
          </Button>
        </>
      }
    >
      {preview ? (
        <div className={css.flow}>
          <strong>
            {body === null ? 'Bỏ quy định riêng · ' + effective : 'Quy định áp dụng sau khi lưu'}
          </strong>
          {sid ? (
            <p>
              Giao BTVN · {hw(old)} → {hw(body)}
            </p>
          ) : (
            (Object.keys(labels) as RuleKey[]).map((k) => (
              <div key={k} className={css.diff}>
                <span>{labels[k]}</span>
                <span className={base[k] !== next[k] ? 'font-bold' : ''}>
                  {display(base[k])} → {display(next[k])}
                </span>
              </div>
            ))
          )}
          <p>Lý do · {reason}</p>
        </div>
      ) : (
        <div className={css.flow}>
          <div className={css.pair}>
            <label>
              Áp dụng cho
              <select value={key} onChange={(e) => void switchTo(e.target.value, '')}>
                <option value="all">Mặc định toàn trung tâm</option>
                {[...new Set(d.classes.map((x) => x.classType).filter(Boolean))].map((t) => (
                  <option key={t} value={'type:' + t}>
                    Loại lớp · {t}
                  </option>
                ))}
                {d.classes.map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            {c && (
              <label>
                Quy định từng buổi
                <select value={sid} onChange={(e) => void switchTo(key, e.target.value)}>
                  <option value="">Toàn lớp</option>
                  {d.sessions
                    .filter((s) => s.room === key && s.status !== 'cancelled')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {dayText(s)}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>
          {key !== 'all' && (
            <p className="text-muted-foreground">
              {before == null ? 'Đang kế thừa' : 'Có quy định riêng'} · {effective}
            </p>
          )}
          {sid ? (
            <label>
              Giao bài tập về nhà
              <select name="require" value={selected} onChange={(e) => setRequirement(e.target.value)}>
                <option value="auto">Theo lớp</option>
                <option value="yes">Bắt buộc</option>
                <option value="no">Miễn BTVN, ví dụ buổi kiểm tra</option>
              </select>
            </label>
          ) : (
            <>
              <div className={css.rules}>
                {sections.map(([title, keys]) => (
                  <fieldset disabled={reset} key={title}>
                    <legend>{title}</legend>
                    {keys.map((k) => (
                      <label key={k}>
                        {typeof base[k] === 'boolean' ? (
                          <>
                            <input
                              name={k}
                              type="checkbox"
                              checked={Boolean(values[k] ?? base[k])}
                              onChange={(e) => change({ ...values, [k]: e.target.checked })}
                            />{' '}
                            {labels[k]}
                          </>
                        ) : (
                          <>
                            {labels[k]}
                            <input
                              name={k}
                              type="number"
                              required
                              min={['due', 'target'].includes(k) ? 0 : k === 'decline' ? 2 : 1}
                              max={
                                k === 'target'
                                  ? 500
                                  : k === 'attendance'
                                    ? 100
                                    : k === 'due'
                                      ? 28
                                      : ['hold', 'ending'].includes(k)
                                        ? 90
                                        : 60
                              }
                              value={String(values[k] ?? base[k])}
                              onChange={(e) => change({ ...values, [k]: e.target.value })}
                            />
                          </>
                        )}
                      </label>
                    ))}
                  </fieldset>
                ))}
              </div>
              {key !== 'all' && (
                <label>
                  <input
                    type="checkbox"
                    name="reset"
                    checked={reset}
                    onChange={(e) => inherit(e.target.checked)}
                  />{' '}
                  Bỏ quy định riêng, dùng tiêu chí cấp trên
                </label>
              )}
            </>
          )}
          <label>
            Lý do
            <input
              name="reason"
              value={reason}
              required
              maxLength={500}
              onChange={(e) => explain(e.target.value)}
            />
          </label>
        </div>
      )}
      {baseline !== d && (
        <p>
          Đã tải lại. Hãy đối chiếu quy định mới trước khi xác nhận.{' '}
          <Button
            variant="outline"
            type="button"
            onClick={() => {
              restore(d);
              check(false);
              editor.fail('');
            }}
          >
            Cập nhật số liệu gốc
          </Button>
        </p>
      )}
    </Panel>
  );
}
type Entry = { cursor: string; body: Follow; stamp: string };
function History({ d, a }: { d: Desk; a: Alert }) {
  const [items, set] = useState<Entry[]>([]),
    [before, next] = useState<string | null>(),
    [loading, wait] = useState(false),
    [error, fail] = useState('');
  async function more() {
    if (loading || before === null) return;
    wait(true);
    fail('');
    try {
      const page = await send<{ entries: Entry[]; next: string | null }>({
        op: 'case-history',
        month: a.day.slice(0, 7),
        key: a.key,
        before,
      });
      set((list) => [...list, ...page.entries]);
      next(page.next);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !items.length) void more();
      }}
    >
      <summary>Lịch sử xử lý</summary>
      {items.map(({ body: x, stamp, cursor }) => (
        <article key={cursor} className="border-t py-2">
          <small>
            {new Date(stamp).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} ·{' '}
            {responsible(d, x.owner)} · {x.status === 'done' ? 'Đã xử lý' : 'Kiểm tra ' + date(x.due)}
          </small>
          {x.alert.fingerprint !== a.fingerprint && <p>Căn cứ trước đó · {detailText(x.alert)}</p>}
          <p>{x.reason}</p>
        </article>
      ))}
      {error && <p role="alert">{error}</p>}
      {loading ? (
        <p>Đang tải lịch sử…</p>
      ) : (
        before !== null && (
          <Button type="button" variant="outline" onClick={more}>
            {error ? 'Thử lại' : 'Xem thêm'}
          </Button>
        )
      )}
    </details>
  );
}
export function Track(props: Modal & { a: Alert; fromQueue: boolean; open: boolean; evidence: ReactNode }) {
  const { d, a, fromQueue, reload, open, evidence } = props;
  const [baseline, restore] = useState(d);
  const prev = baseline.cases[a.key],
    item = assigned(baseline, a);
  const [reason, explain] = useState(item?.reason || ''),
    [owner, choose] = useState(item?.owner || 'admin');
  const [status, set] = useState(item?.status || 'watch'),
    [due, plan] = useState(item?.due && item.due >= d.day ? item.due : plus(d.day, 3));
  const [dirty, mark] = useState(false),
    [copied, copy] = useState(false);
  const [reminder, write] = useState(
    'Nhờ thầy/cô kiểm tra ' +
      roomName(d, a.room) +
      (a.student ? ' cho ' + student(d, a.student) : '') +
      '. ' +
      a.title +
      ' · ' +
      detailText(a) +
      '. Thầy/cô cập nhật giúp trung tâm sau khi kiểm tra nhé.',
  );
  const editor = useEditor(props);
  const active = d.tutors.filter((t) => t.status === 'active');
  const retired = owner !== 'admin' && !active.some((t) => t.id === owner);
  const current = d.cases[a.key];
  const conflict = current?.revision !== prev?.revision;
  const period = a.day.slice(0, 7);
  const historical = !fromQueue && period !== props.month;
  const [older, read] = useState<Alert[]>();
  const [offline, failed] = useState(false);
  useEffect(() => {
    if (!historical) return;
    let live = true;
    failed(false);
    send<Desk>({ op: 'read', month: period })
      .then((snapshot) => {
        if (live) read(snapshot.alerts);
      })
      .catch(() => {
        if (live) failed(true);
      });
    return () => {
      live = false;
    };
  }, [historical, period, d]);
  const relevant = (historical ? older : d.alerts)?.find((x) => x.key === a.key);
  const mismatch = fromQueue
    ? relevant?.fingerprint !== a.fingerprint
    : current?.alert.fingerprint !== a.fingerprint;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!reason.trim()) {
      editor.fail('Cần ghi rõ hướng xử lý.');
      return;
    }
    if (retired || conflict || mismatch) return;
    void editor.save(
      {
        kind: 'track',
        key: a.key,
        alert: a,
        fromQueue,
        revision: prev?.revision || 0,
        reason: reason.trim(),
        owner,
        status,
        ...(status === 'watch' ? { due } : {}),
      },
      status === 'done' ? 'Đã đánh dấu xử lý.' : 'Đã lưu lịch kiểm tra lại.',
    );
  }
  return (
    <Panel
      editor={editor}
      title={a.title}
      description={[a.student && student(d, a.student), roomName(d, a.room), date(a.day)]
        .filter(Boolean)
        .join(' · ')}
      {...{ open, dirty, submit, reload }}
      actions={
        <Button type="submit" disabled={editor.busy || retired || conflict || mismatch}>
          {status === 'done' ? 'Đánh dấu đã xử lý' : 'Lưu theo dõi'}
        </Button>
      }
    >
      <div className={css.flow} onChange={() => mark(true)}>
        <div>
          <p>{detailText(a)}</p>
          {evidence}
        </div>
        {prev && item === undefined && <p>Căn cứ đã thay đổi. Lần xử lý trước được giữ trong lịch sử.</p>}
        {!fromQueue && (
          <p>
            Bản đã lưu ·{' '}
            {offline ? (
              <button type="button" className="underline" onClick={reload}>
                Chưa đối chiếu được. Tải lại
              </button>
            ) : historical && !older ? (
              'Đang đối chiếu…'
            ) : relevant?.fingerprint === a.fingerprint ? (
              'Cảnh báo còn hiệu lực.'
            ) : relevant ? (
              'Cảnh báo hiện tại đã thay đổi. ' + detailText(relevant)
            ) : (
              'Cảnh báo gốc không còn trong tháng ' + period + '.'
            )}
          </p>
        )}
        {prev && <History key={prev.revision} {...{ d, a }} />}
        {mismatch ? (
          <p role="alert">Căn cứ đã thay đổi. Giữ lại nội dung và mở lại việc mới trước khi lưu.</p>
        ) : (
          conflict &&
          current && (
            <div role="alert">
              Bản mới · {responsible(d, current.owner)} ·{' '}
              {current.status === 'done' ? 'Đã xử lý' : date(current.due)} · {current.reason}
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  restore(d);
                  editor.fail('');
                }}
              >
                Đã đối chiếu, giữ nội dung đang sửa
              </Button>
            </div>
          )
        )}
        <label>
          Hướng xử lý
          <textarea
            required
            rows={2}
            maxLength={500}
            name="reason"
            value={reason}
            onChange={(e) => explain(e.target.value)}
          />
        </label>
        <label>
          Người phụ trách
          <select name="owner" value={owner} onChange={(e) => choose(e.target.value)}>
            <option value="admin">Quản trị viên</option>
            {retired && (
              <option value={owner} disabled>
                {responsible(d, owner)} · Đã ngừng hoạt động
              </option>
            )}
            {active.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        {retired && <p role="alert">Hãy chọn lại người phụ trách.</p>}
        <div className={css.pair}>
          <label>
            Trạng thái
            <select value={status} onChange={(e) => set(e.target.value as Follow['status'])}>
              <option value="watch">Đang theo dõi</option>
              <option value="done">Đã xử lý</option>
            </select>
          </label>
          {status === 'watch' && (
            <label>
              Ngày kiểm tra lại
              <input
                type="date"
                name="due"
                required
                min={d.day}
                value={due}
                onChange={(e) => plan(e.target.value)}
              />
            </label>
          )}
        </div>
        <details>
          <summary>Soạn lời nhắc gia sư</summary>
          <label>
            Nội dung có thể chỉnh sửa
            <textarea
              rows={3}
              value={reminder}
              onChange={(e) => {
                write(e.target.value);
                copy(false);
              }}
            />
          </label>
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(reminder);
                copy(true);
              } catch {
                editor.fail('Chọn văn bản phía trên để sao chép.');
              }
            }}
          >
            {copied ? 'Đã sao chép' : 'Sao chép'}
          </Button>
        </details>
        <small>Chỉ lưu nội bộ. Không tự gửi tin nhắn cho gia sư.</small>
      </div>
    </Panel>
  );
}
