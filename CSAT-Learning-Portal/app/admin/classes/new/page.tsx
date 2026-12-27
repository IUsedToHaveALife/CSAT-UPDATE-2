'use client';
import { localOJ } from '@/components/oj/AdminLinks';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';
import { format, addDays, parseISO } from 'date-fns';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { Combobox } from '@/components/ui/combobox';
import { useAlert, useConfirm } from '@/components/ui/use-dialog';
import { CLASS_PROGRAMS, type ClassProgramCode } from '@/lib/class-programs';
import { getVietnamDate } from '@/lib/calendar';
import { formatVND } from '@/lib/format';
import { changeStart, planWeek, type DraftSlot } from '@/lib/class-creation';
import { ClassProgramFields } from '@/features/classes/components/ClassProgramTags';
import { CreationRoster, type Candidate, type Member } from '@/features/classes/components/CreationRoster';

type Clash = {
  day: string;
  start_time: string;
  end_time: string;
  room: string;
  tutor: boolean;
  students: string[];
};
const days = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const field = 'mt-1 block h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm';
const validFee = (value: string) => /^\d+$/.test(value) && Number(value) < 100000000;
const dateLabel = (day: string) => day.split('-').reverse().join('/');

export default function NewClassPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const request = useRef<{ fingerprint: string; id: string } | null>(null);
  const inFlight = useRef(false);
  const { alert: showAlert, AlertDialog } = useAlert();
  const { confirm, ConfirmDialog } = useConfirm();
  const [directory, setDirectory] = useState<{
    tutors: { tutor_id: string; name: string }[];
    students: Candidate[];
  } | null>(null);
  const [failure, setFailure] = useState(false);
  const [retry, reload] = useState(0);
  const [mode, setMode] = useState('new');
  const [slug, setSlug] = useState('');
  const [orgName, setOrgName] = useState('');
  const [className, setClassName] = useState('');
  const [classType, setClassType] = useState('');
  const [kind, setKind] = useState('Thông thường');
  const [individual, setIndividual] = useState(false);
  const [tutorId, setTutorId] = useState('');
  const [csatFee, setCsatFee] = useState('0');
  const [common, setCommon] = useState('');
  const [selected, setSelected] = useState<Member[]>([]);
  const [today] = useState(() => getVietnamDate());
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(() => format(addDays(parseISO(today), 30), 'yyyy-MM-dd'));
  const [rows, setRows] = useState<DraftSlot[]>([]);
  const [checked, setChecked] = useState<{ key: string; clashes: Clash[]; failed?: boolean }>();
  const dirty = !!(
    className ||
    classType ||
    tutorId ||
    kind !== 'Thông thường' ||
    individual ||
    csatFee !== '0' ||
    selected.length ||
    common ||
    mode !== 'new' ||
    slug ||
    orgName ||
    rows.length
  );
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    let ignore = false;
    const db = createClient();
    Promise.all([
      db
        .from('tutors')
        .select('tutor_id,name')
        .eq('status', 'active')
        .not('is_deleted', 'is', true)
        .order('name'),
      db.rpc('class_candidates'),
    ])
      .then(([t, s]) => {
        if (ignore) return;
        if (t.error || s.error || !Array.isArray(s.data)) {
          setFailure(true);
          return;
        }
        setDirectory({ tutors: t.data ?? [], students: s.data });
      })
      .catch(() => {
        if (!ignore) setFailure(true);
      });
    return () => {
      ignore = true;
    };
  }, [retry]);
  const plan = useMemo(() => planWeek(startDate, endDate, rows), [startDate, endDate, rows]);
  const students = selected.map((m) => ({
    student_id: m.id,
    tuition_fee_per_session: Number(m.fee ?? common),
  }));
  const key =
    step === 2 && !plan.error ? JSON.stringify({ tutor_id: tutorId, students, sessions: plan.sessions }) : '';
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await createClient()
          .rpc('class_conflicts', { p_data: JSON.parse(key) })
          .abortSignal(controller.signal);
        if (error || !Array.isArray(data)) throw Error();
        if (!controller.signal.aborted) setChecked({ key, clashes: data });
      } catch {
        if (!controller.signal.aborted) setChecked({ key, clashes: [], failed: true });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, retry]);
  const check = checked?.key === key ? checked : undefined;
  const ready = !!key && check && !check.failed && !check.clashes.length;
  const warn = (description: string) =>
    showAlert({ title: 'Kiểm tra thông tin', description, variant: 'warning' });
  async function next() {
    if (!className.trim() || !classType || !kind || !tutorId)
      return warn('Nhập tên lớp, chọn loại lớp, chương trình và gia sư.');
    if (!validFee(csatFee) || selected.some((m) => !validFee(m.fee ?? common)))
      return warn('Nhập mức phí bằng số nguyên từ 0 đến dưới 100 triệu đồng.');
    if (localOJ && mode !== 'later' && !/^[a-z0-9][a-z0-9_-]{1,63}$/.test(slug.trim()))
      return warn(
        'Mã tổ chức cần 2–64 ký tự chữ thường, số, gạch dưới hoặc gạch ngang, bắt đầu bằng chữ hoặc số.',
      );
    const organization = orgName.trim() || className.trim();
    if (localOJ && mode === 'new' && (organization.length < 2 || organization.length > 128))
      return warn('Tên tổ chức CSATOJ cần từ 2 đến 128 ký tự.');
    if (
      !Number(csatFee) &&
      !(await confirm({
        title: 'Phí trung tâm bằng 0 đồng',
        description: 'Lớp này sẽ không thu phí trung tâm mỗi buổi. Bạn muốn tiếp tục?',
        confirmText: 'Giữ mức 0 đồng',
        cancelText: 'Sửa phí',
      }))
    )
      return;
    setChecked(undefined);
    setStep(2);
  }
  async function save() {
    if (inFlight.current || !ready) return;
    inFlight.current = true;
    setSubmitting(true);
    try {
      const payload = {
        action: 'create',
        name: className.trim(),
        class_type: kind,
        program_code: classType,
        program: CLASS_PROGRAMS[classType as ClassProgramCode].program,
        teaching_format: individual ? 'individual' : 'group',
        tutor_id: tutorId,
        csat_fee_per_session: Number(csatFee),
        students,
        start_date: startDate,
        end_date: endDate,
        sessions: plan.sessions,
        fixed_week: plan.week,
        ...(localOJ
          ? { ojPlan: { mode, label: slug.trim(), name: orgName.trim() || className.trim() } }
          : {}),
      };
      const fingerprint = JSON.stringify(payload);
      if (request.current?.fingerprint !== fingerprint)
        request.current = { fingerprint, id: crypto.randomUUID() };
      const res = await fetch('/api/admin/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, requestId: request.current.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.data?.class_id) throw Error(data.error || 'Không thể tạo lớp. Hãy thử lại.');
      await showAlert({
        title: 'Tạo lớp thành công!',
        description: data.message || 'Lớp học và lịch đã được tạo.',
        variant: 'success',
      });
      router.push('/admin/classes/' + data.data.class_id);
    } catch (e) {
      inFlight.current = false;
      setSubmitting(false);
      await showAlert({
        title: 'Lỗi',
        description: e instanceof Error ? e.message : 'Không thể tạo lớp.',
        variant: 'error',
      });
    }
  }
  function update(index: number, value: DraftSlot) {
    setRows(rows.map((r, i) => (i === index ? value : r)));
  }
  if (failure)
    return (
      <div role="alert">
        Không tải được danh sách gia sư và học sinh.{' '}
        <Button
          onClick={() => {
            setFailure(false);
            reload((n) => n + 1);
          }}
        >
          Thử lại
        </Button>
      </div>
    );
  if (!directory) return <p className="p-6">Đang tải danh sách…</p>;
  const tutor = directory.tutors.find((t) => t.tutor_id === tutorId)?.name;
  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <AlertDialog />
      <ConfirmDialog />
      <header className="space-y-2">
        <Button
          variant="ghost" className="-ml-2 text-muted-foreground"
          size="sm"
          disabled={submitting}
          onClick={async () => {
            if (
              !dirty ||
              (await confirm({
                title: 'Thoát tạo lớp?',
                description: 'Thông tin chưa lưu sẽ bị mất.',
                confirmText: 'Thoát',
                cancelText: 'Tiếp tục nhập',
                variant: 'destructive',
              }))
            )
              router.push('/admin/classes');
          }}
        >
          <ArrowLeft className="size-4" /> Quay lại danh sách lớp
        </Button>
        <h2 className="text-2xl font-bold tracking-tight">Tạo lớp học mới</h2>
      </header>
      {step === 1 ? (
        <Card>
          <CardHeader>
            <CardTitle>Bước 1 · Thông tin lớp và học sinh</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="min-w-0 sm:col-span-2">
                <ClassProgramFields kind={kind} onKind={setKind} code={classType} onCode={setClassType} />
              </div>
              <label>
                Tên lớp học *
                <Input
                  id="class-name"
                  required
                  className="mt-1 h-11"
                  placeholder="Ví dụ: TOAN_01"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                />
              </label>
              <label>
                Hình thức học
                <select
                  className={field}
                  value={individual ? 'individual' : 'group'}
                  onChange={(e) => {
                    if (e.target.value === 'individual' && selected.length > 1) {
                      void warn('Bỏ chọn bớt học sinh trước khi đổi sang lớp 1–1.');
                      return;
                    }
                    setIndividual(e.target.value === 'individual');
                  }}
                >
                  <option value="group">Học nhóm</option>
                  <option value="individual">Học 1–1</option>
                </select>
              </label>
              <label>
                Phí trung tâm / buổi (VND) *
                <Input
                  type="number"
                  min={0}
                  max={99999999}
                  className="mt-1 h-11"
                  value={csatFee}
                  onChange={(e) => setCsatFee(e.target.value)}
                />
              </label>
              <div className="min-w-0">
                Gia sư *
                <Combobox
                  triggerClassName="mt-1 h-11 rounded-lg"
                  options={directory.tutors.map((t) => ({ value: t.tutor_id, label: t.name }))}
                  value={tutorId}
                  onValueChange={setTutorId}
                  placeholder="Chọn gia sư"
                  searchPlaceholder="Tìm gia sư..."
                />
              </div>
            </div>
            <CreationRoster
              students={directory.students}
              selected={selected}
              onSelect={setSelected}
              individual={individual}
              fee={common}
              onFee={setCommon}
            />
            {localOJ && (
              <fieldset className="space-y-3 rounded-xl border bg-secondary/20 p-4">
                <legend className="px-2 font-semibold">Kết nối CSATOJ</legend>
                <select
                  aria-label="Thiết lập tổ chức"
                  className="rounded-md border bg-background p-2"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                >
                  <option value="new">Tạo tổ chức mới</option>
                  <option value="existing">Liên kết tổ chức đã có</option>
                  <option value="later">Thiết lập sau</option>
                </select>
                {mode !== 'later' && (
                  <label className="block text-sm">
                    Mã tổ chức
                    <Input
                      placeholder="csat_l015"
                      value={slug}
                      maxLength={64}
                      onChange={(e) => setSlug(e.target.value)}
                    />
                  </label>
                )}
                {mode === 'new' && (
                  <label className="block text-sm">
                    Tên tổ chức
                    <Input
                      placeholder={className || 'Dùng tên lớp'}
                      value={orgName}
                      maxLength={128}
                      onChange={(e) => setOrgName(e.target.value)}
                    />
                  </label>
                )}
                {mode !== 'later' && (
                  <p className="text-xs text-muted-foreground">
                    Tổ chức đóng. Học sinh và gia sư đủ điều kiện sẽ nhận quyền khi lớp có hiệu lực.
                  </p>
                )}
              </fieldset>
            )}
            <div className="flex justify-end">
              <Button onClick={next}>Tiếp tục Lên Lịch Dạy</Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Bước 2 · Lịch học và xác nhận</CardTitle>
          </CardHeader>
          <CardContent>
            <fieldset disabled={submitting} className="min-w-0 space-y-5 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <label>
                  Bắt đầu học từ ngày
                  <Input
                    className="mt-1 h-11"
                    type="date"
                    id="class-start-date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </label>
                <label>
                  Kết thúc ngày
                  <Input
                    className="mt-1 h-11"
                    type="date"
                    id="class-end-date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </label>
              </div>
              <div className="space-y-3">
                <h3 className="font-semibold">Lịch học hằng tuần</h3>
                <p className="text-xs text-muted-foreground">
                  Tối đa 93 ngày. Mỗi buổi mặc định 90 phút cho đến khi bạn sửa giờ kết thúc.
                </p>
                {rows.map((r, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-2 items-end gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"
                  >
                    <label className="col-span-2 sm:col-span-1">
                      Thứ
                      <select
                        className={field}
                        value={r.dayOfWeek}
                        onChange={(e) => update(i, { ...r, dayOfWeek: Number(e.target.value) })}
                      >
                        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                          <option key={d} value={d}>
                            {days[d]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="min-w-0">
                      Bắt đầu
                      <Input
                        type="time"
                        className="mt-1 h-11 px-1"
                        value={r.start_time}
                        onChange={(e) => update(i, changeStart(r, e.target.value))}
                      />
                    </label>
                    <label className="min-w-0">
                      Kết thúc
                      <Input
                        type="time"
                        className="mt-1 h-11 px-1"
                        value={r.end_time}
                        onChange={(e) => update(i, { ...r, end_time: e.target.value, manual: true })}
                      />
                    </label>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Xóa khung giờ"
                      onClick={() => setRows(rows.filter((_, j) => j !== i))}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                ))}
                <Button
                  variant="outline"
                  disabled={rows.length >= 21}
                  className="w-full border-dashed"
                  onClick={() => setRows([...rows, { dayOfWeek: 1, start_time: '18:00', end_time: '19:30' }])}
                >
                  + Thêm khung giờ
                </Button>
              </div>
              <section className="space-y-2">
                <h3 className="font-semibold">Xem trước · {plan.sessions.length} buổi</h3>
                {plan.error ? (
                  <p role="status" className="text-muted-foreground">
                    {plan.error}
                  </p>
                ) : (
                  <>
                    <div className="max-h-48 divide-y overflow-y-auto rounded-xl border">
                      {plan.sessions.map((s) => (
                        <div
                          key={s.date + s.start_time}
                          className="flex flex-wrap justify-between gap-1 px-3 py-2"
                        >
                          <span>
                            {days[parseISO(s.date).getDay()]}, {dateLabel(s.date)}
                          </span>
                          <span>
                            {s.start_time} – {s.end_time}
                          </span>
                        </div>
                      ))}
                    </div>
                    {!check ? (
                      <p role="status">Đang kiểm tra lịch…</p>
                    ) : check.failed ? (
                      <p role="alert">
                        Chưa kiểm tra được lịch.{' '}
                        <Button
                          variant="outline"
                          onClick={() => {
                            setChecked(undefined);
                            reload((n) => n + 1);
                          }}
                        >
                          Thử lại
                        </Button>
                      </p>
                    ) : check.clashes.length ? (
                      <div
                        role="alert"
                        className="max-h-56 overflow-auto rounded-xl border border-destructive/40 p-3 text-destructive"
                      >
                        <strong>Trùng lịch học</strong>
                        {check.clashes.map((c, i) => (
                          <p key={i}>
                            {[...(c.tutor ? ['Gia sư ' + tutor] : []), ...c.students].join(', ')} · {c.room} ·{' '}
                            {dateLabel(c.day)} · {c.start_time}–{c.end_time}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <p className="text-emerald-700 dark:text-emerald-400">
                        Không trùng lịch gia sư hoặc học sinh.
                      </p>
                    )}
                  </>
                )}
              </section>
              <section className="space-y-2 rounded-xl bg-secondary/50 p-4 wrap-anywhere">
                <h3 className="font-semibold">
                  {className} · {individual ? 'Học 1–1' : 'Học nhóm'} · {selected.length} học sinh
                </h3>
                <p>
                  {kind} · {CLASS_PROGRAMS[classType as ClassProgramCode].label} · Gia sư {tutor}
                </p>
                <p>Phí trung tâm mỗi buổi · {formatVND(Number(csatFee))}</p>
                {selected.length > 0 && (
                  <details>
                    <summary className="cursor-pointer">
                      Tổng học phí mỗi buổi ·{' '}
                      {formatVND(students.reduce((sum, m) => sum + m.tuition_fee_per_session, 0))}
                    </summary>
                    {selected.map((m, i) => (
                      <p key={m.id}>
                        {m.name} · {formatVND(students[i].tuition_fee_per_session)}
                      </p>
                    ))}
                  </details>
                )}
                {localOJ && (
                  <p>
                    CSATOJ ·{' '}
                    {mode === 'later'
                      ? 'Thiết lập sau'
                      : mode === 'existing'
                        ? 'Liên kết ' + slug
                        : 'Tạo ' + (orgName.trim() || className) + ' (' + slug + ')'}
                  </p>
                )}
              </section>
              <div className="flex flex-wrap justify-between gap-2">
                <Button variant="outline" onClick={() => setStep(1)}>
                  Quay lại
                </Button>
                <Button disabled={!ready || submitting} onClick={save}>
                  {submitting ? 'Đang xử lý...' : 'Hoàn tất & Tạo Lớp'}
                </Button>
              </div>
            </fieldset>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
