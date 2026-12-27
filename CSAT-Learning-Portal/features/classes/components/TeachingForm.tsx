'use client';
import { Slots, TutorWorkFields, initialWork } from './TutorWorkFields';
import { emptyPublication, PublicFields, useTutorAvatar } from '@/components/tutors/TutorProfileEditor';
import { TutorProfileCard } from '@/components/tutors/TutorProfileCard';
import { profileSchema, workSchema } from '@/lib/tutor-profile';
import { UserRound } from 'lucide-react';
import { useState, useLayoutEffect, useRef, type FormEvent } from 'react';
import { post, date, money } from '@/features/students/components/studentModel';
import css from '@/features/students/components/StudentAdmin.module.css';
import {
  titles,
  teacher,
  dayNo,
  stats,
  plus,
  assignPage,
  type State,
  type Slot,
  type Action,
  type Impact,
} from './teachingModel';
type Reply = { ids: string[]; warning?: string };
export function TeachingForm({
  d,
  a,
  close,
  saved,
}: {
  d: State;
  a: Action;
  close: () => void;
  saved: (s: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  const { kind } = a;
  const [room, choose] = useState(a.room || '');
  const c = d.classes.find((x) => x.id === room),
    t = d.tutors.find((x) => x.id === a.tutor);
  const info = c ? stats(d, c) : null;
  const [mode, setMode] = useState(a.batch?'until':'count');
  const last = info?.live.at(-1);
  const initial = info?.plans.length ? info.plans : info?.done.slice(-6) || [];
  const patterns = [
    ...new Map(
      initial
        .slice(-10)
        .map((x) => [
          dayNo(x.day) + '/' + x.start,
          { weekday: dayNo(x.day), start: x.start, finish: x.finish },
        ]),
    ).values(),
  ];
  const [slots, setSlots] = useState<Slot[]>(a.batch?.length?a.batch:patterns);
  const [work, setWork] = useState(() => initialWork(t?.card));
  const [error, fail] = useState(''),
    [busy, wait] = useState(false);
  const [check, show] = useState<{
    input: Record<string, unknown>;
    v: Impact;
  }>();
  const [profile, setProfile] = useState(emptyPublication);
  const image = useTutorAvatar(null, fail);
  const hasProfile = !!image.file || Object.values(profile).some((v) => v.trim());
  const change = kind === 'transfer';
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    wait(true);
    fail('');
    try {
      if (check) {
        const r = await post<Reply>({ op: 'confirm', input: check.input, token: check.v.token }, 'teaching');
        if (check.input.contests && r.ids.length) {
          const first = (info?.live.length || 0) + 1;
          window.location.assign(
            assignPage(room, r.ids[0]) + '&range=1&first=' + first + '&last=' + (first + r.ids.length - 1),
          );
          return;
        }
        saved(r.warning || 'Đã lưu thay đổi.');
        return;
      }
      const form = new FormData(e.currentTarget);
      const get = (key: string) => String(form.get(key) || '');
      const input: Record<string, unknown> = { kind, reason: get('reason') };
      if (kind === 'card') {
        if (!workSchema.safeParse(work).success)
          throw Error('Kiểm tra lại chuyên môn và các ca rảnh đã chọn.');
        input.workChanged = !t;
        if (t) input.previousEmail = t.email || '';
        input.card = {
          name: get('name'),
          email: get('email'),
          phone: get('phone'),
          ...work,
          revision: t?.card.revision ?? 0,
        };
        input.tutor = a.tutor;
        if (!t && hasProfile) {
          if (!profileSchema.safeParse({ ...profile, revision: 0, avatar_action: image.action }).success)
            throw Error('Kiểm tra niên khóa. Năm kết thúc phải sau năm vào trường.');
          input.publication = profile;
          if (image.file) {
            const file = image.file;
            input.avatar = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(Error('Không đọc được ảnh.'));
              reader.readAsDataURL(file);
            });
          }
        }
      } else {
        input.room = room;
        if (change) input.tutor = get('tutor');
        if (get('date')) input.date = get('date');
        if (get('until')) input.until = get('until');
        if (kind === 'extend')
          Object.assign(input, {
            count: Number(get('count')),
            slots,
            contests: form.has('contests'),
          });
      }
      const v = await post<Impact>({ op: 'preview', input }, 'teaching');
      show({ input, v });
      ref.current?.scrollTo(0, 0);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const v = check?.v;
  return (
    <dialog
      className={kind === 'card' ? css.tutorForm : undefined}
      data-tutor-create={kind === 'card' && !t && !v || undefined}
      data-extend={kind === 'extend' && !v || undefined}
      aria-labelledby="teaching-dialog-title"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit} className={css.stack}>
        <h2 id="teaching-dialog-title">
          {kind === 'card' && <UserRound aria-hidden size={20} />}
          {v ? 'Xác nhận · ' : ''}
          {kind === 'card' ? (t ? 'Sửa thông tin liên hệ' : 'Thêm gia sư') : titles[kind]}{' '}
          {c ? ' · ' + c.name : ''}
        </h2>
        <fieldset hidden={!!v} disabled={!!v}>
          {kind === 'card' && (
            <>
              {!t && (
                <p className={css.tutorNote}>
                  Tài khoản mẫu chỉ dùng trên máy thử. Hệ thống không gửi email hay cấp mật khẩu thật.
                </p>
              )}
              <div className={css.tutorContact}>
                {[
                  { key: 'name', label: 'Họ tên', value: t?.name, required: true, hint: 'Nhập họ tên' },
                  {
                    key: 'email',
                    label: t?.connected ? 'Email đăng nhập Portal' : 'Email',
                    value: t?.email,
                    required: !!t?.connected && !!t.email,
                    hint: 'name@example.com',
                  },
                  {
                    key: 'phone',
                    label: 'Điện thoại',
                    value: t?.card.phone,
                    required: false,
                    hint: 'Số điện thoại',
                  },
                ].map(({ key, label, value, required, hint }) => (
                  <label key={key}>
                    {label}
                    {required && <span aria-hidden="true"> *</span>}
                    <input
                      autoComplete={key === 'phone' ? 'tel' : key}
                      placeholder={hint}
                      name={key}
                      type={key === 'email' ? 'email' : 'text'}
                      required={required}
                      defaultValue={value || ''}
                    />
                  </label>
                ))}
              </div>
              {!t && (
                <>
                  <details className={css.publicProfile}>
                    <summary>Hồ sơ hiển thị cho phụ huynh</summary>
                    <div className={css.stack}>
                      <PublicFields creating name="" profile={profile} image={image} onChange={setProfile} />
                    </div>
                  </details>
                  <TutorWorkFields work={work} onChange={setWork} />
                </>
              )}
            </>
          )}
          {change && (
            <>
              {!a.room && (
                <label>
                  Lớp
                  <select required value={room} onChange={(e) => choose(e.target.value)}>
                    <option value="">Chọn lớp</option>
                    {d.classes
                      .filter((c) => c.status === 'active')
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <label>
                Gia sư mới
                <select name="tutor" required defaultValue={a.tutor || ''}>
                  <option value="">Chọn gia sư</option>
                  {d.tutors
                    .filter((t) => t.status === 'active' && t.connected)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} {t.card.accepting === false ? ' · Tạm ngừng nhận lớp' : ''}
                      </option>
                    ))}
                </select>
              </label>
            </>
          )}
          {['transfer', 'extend', 'close'].includes(kind) && (
            <label>
              {kind === 'close' ? 'Ngừng từ ngày' : 'Ngày bắt đầu'}
              <input
                key={kind}
                type="date"
                name="date"
                required
                min={d.day}
                defaultValue={
                  a.date || (kind === 'extend' && last && last.day >= d.day ? plus(last.day, 1) : d.day)
                }
              />
            </label>
          )}
          {kind === 'extend' && (
            <>
              <label>
                Cách gia hạn
                <select value={mode} onChange={(e) => setMode(e.target.value)}>
                  <option value="count">Theo số buổi</option>
                  <option value="until">Theo ngày kết thúc</option>
                </select>
              </label>
              {mode === 'count' && (
                <label>
                  Số buổi bổ sung
                  <input type="number" min="1" max="100" name="count" defaultValue="4" required />
                </label>
              )}
              {mode === 'until' && (
                <label>
                  Đến ngày
                  <input name="until" type="date" required min={d.day} />
                </label>
              )}
              <b>Lịch dự kiến</b>
              <small>Lấy các khung giờ gần nhất của lớp. Có thể sửa từng khung hoặc chọn lịch mới.</small>
              <div className={css.row}>
                <button type="button" onClick={() => setSlots(patterns)}>
                  Dùng lịch cũ
                </button>
                <button type="button" onClick={() => setSlots([])}>
                  Lịch mới
                </button>
              </div>
              <Slots slots={slots} set={setSlots} />
              <label>
                <input type="checkbox" name="contests" /> Giao bài theo lộ trình sau khi lưu
              </label>
            </>
          )}
          <label>
            {change ? 'Lý do đổi gia sư' : 'Lý do'}
            <textarea
              name="reason"
              rows={kind === 'card' ? 1 : kind === 'extend' ? 2 : 3}
              required
              maxLength={500}
              defaultValue={kind === 'card' ? (t ? 'Cập nhật liên hệ' : 'Thêm gia sư') : ''}
            />
          </label>
        </fieldset>
        {v && (
          <>
            <p>{[v.teacher, v.org, v.reason].filter(Boolean).join(' · ')}</p>
            {kind === 'card' && !t && hasProfile && (
              <>
                <b>Hồ sơ hiển thị cho phụ huynh</b>
                <TutorProfileCard profile={{ ...profile, name: v.teacher, avatar_url: image.avatar }} />
              </>
            )}
            {v.summary.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
            {typeof check?.input.date === 'string' ? <p>Hiệu lực · {date(check.input.date)}</p> : null}
            {!!v.items.length && (
              <>
                <b>{v.items.length} buổi liên quan</b>
                <div>
                  {v.items.map((s, i) => (
                    <p key={i}>
                      {date(s.day)} · {s.start}–{s.finish}{' '}
                      {s.tutor ? ' · ' + teacher(d, s.tutor) + ' · Phí trung tâm ' + money(s.rate) : ''}
                    </p>
                  ))}
                </div>
              </>
            )}
            {v.members.map((m, i) => (
              <p key={i}>{m}</p>
            ))}
            {[...v.warnings, ...v.blocked].map((w, i) => (
              <p key={i} className={css.warn}>
                {w}
              </p>
            ))}
          </>
        )}
        {error && (
          <p role="alert" className={css.warn}>
            {error}
          </p>
        )}
        <div data-admin-actions className={css.row}>
          <button type="button" disabled={busy} onClick={close}>
            Đóng
          </button>
          {v && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                show(undefined);
                fail('');
              }}
            >
              Chỉnh lại
            </button>
          )}
          <button className={css.primary} disabled={busy || !!v?.blocked.length} type="submit">
            {busy ? 'Đang xử lý…' : v ? 'Xác nhận' : 'Xem trước'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
