'use client';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { MAX_AVATAR_BYTES, type TutorProfile, profileSchema, workSchema } from '@/lib/tutor-profile';
import { TutorWorkFields, initialWork } from '@/features/classes/components/TutorWorkFields';
import css from '@/features/students/components/StudentAdmin.module.css';
import { Upload, Save } from 'lucide-react';
import { Avatar, TutorProfileCard } from './TutorProfileCard';

const schools = ['Chuyên Tin - THPT chuyên Phan Bội Châu', 'Chuyên Tin - THPT chuyên Đại học Vinh'];
function publication(p: TutorProfile) {
  const { school, cohort, major, university, achievements } = p;
  return { school, cohort, major, university, achievements };
}
export const emptyPublication = { school: '', cohort: '', major: '', university: '', achievements: '' };
type Publication = typeof emptyPublication;
export function useTutorAvatar(
  url: string | null | undefined,
  setError: (s: string) => void,
  setNotice?: (s: string) => void,
) {
  const [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState<string | null>(null);
  const [action, setAction] = useState<'keep' | 'remove' | 'replace'>('keep');
  const [pickerKey, clearPicker] = useState(0);
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  function selectFile(selected?: File) {
    if (!selected) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(selected.type) ||
      selected.size > MAX_AVATAR_BYTES
    ) {
      setError('Chọn ảnh JPG, PNG hoặc WebP, tối đa 3 MB.');
      clearPicker((n) => n + 1);
      return;
    }
    setFile(selected);
    setAction('replace');
    setError('');
    setNotice?.('');
  }

  const avatar = action === 'remove' ? null : action === 'replace' ? preview : url;
  return { file, setFile, action, setAction, avatar, pickerKey, clearPicker, selectFile };
}
export function PublicFields({
  profile,
  name,
  image,
  onChange,
  avatarPath,
  creating,
}: {
  profile: Publication;
  name: string;
  image: ReturnType<typeof useTutorAvatar>;
  onChange: (p: Publication) => void;
  avatarPath?: string | null;
  creating?: boolean;
}) {
  const { file, setFile, action, setAction, avatar, pickerKey, clearPicker, selectFile } = image;
  const [start = '', end = ''] = profile.cohort.split('-');
  const change = (key: keyof Publication, value: string) => onChange({ ...profile, [key]: value });
  const updateSchool = (school: string) =>
    onChange({ ...profile, school, cohort: school ? profile.cohort : '' });
  return (
    <>
      <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-muted/40 p-4">
        <Avatar key={avatar} url={avatar} name={name} />
        <div className="min-w-0 flex-1 basis-56 space-y-2">
          <h3 className="font-semibold">Ảnh đại diện</h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              key={pickerKey}
              id="tutor-avatar"
              hidden
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => selectFile(e.target.files?.[0])}
            />
            <Button
              type="button"
              variant="outline"
              className="min-h-10 bg-card"
              onClick={() => document.getElementById('tutor-avatar')?.click()}
            >
              <Upload aria-hidden /> {avatar ? 'Đổi ảnh' : 'Tải ảnh lên'}
            </Button>
            {(file || avatarPath) && action !== 'remove' && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setAction(avatarPath ? 'remove' : 'keep');
                  setFile(null);
                  clearPicker((n) => n + 1);
                }}
              >
                Gỡ ảnh
              </Button>
            )}
            {!creating && action !== 'keep' && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setFile(null);
                  setAction('keep');
                  clearPicker((n) => n + 1);
                }}
              >
                Giữ ảnh đã lưu
              </Button>
            )}
          </div>
          <p className="text-xs leading-5 text-muted-foreground">
            JPG, PNG hoặc WebP, tối đa 3 MB. Ảnh được cắt vuông và có đường dẫn công khai.
          </p>
        </div>
      </div>
      <div className="min-w-0 space-y-2">
        <div className="flex items-center justify-between">
          <label htmlFor="tutor-school" className="font-medium">
            Trường THPT
          </label>
          {profile.school && (
            <button
              type="button"
              className="text-xs text-muted-foreground hover:underline"
              onClick={() => updateSchool('')}
            >
              Bỏ chọn
            </button>
          )}
        </div>
        {creating ? (
          <select id="tutor-school" value={profile.school} onChange={(e) => updateSchool(e.target.value)}>
            <option value="">Chọn trường THPT</option>
            {schools.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        ) : (
          <Select value={profile.school || null} onValueChange={(value) => updateSchool(value ?? '')}>
            <SelectTrigger
              id="tutor-school"
              aria-label="Trường THPT"
              className="w-full min-h-11 whitespace-normal data-[size=default]:h-auto"
            >
              <SelectValue className="line-clamp-none" placeholder="Chọn trường THPT" />
            </SelectTrigger>
            <SelectContent
              align="start"
              alignItemWithTrigger={false}
              className="w-[var(--anchor-width)] min-w-0"
            >
              {schools.map((school) => (
                <SelectItem key={school} value={school} className="min-h-10 whitespace-normal">
                  {school}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {profile.school && (
        <fieldset className="grid min-w-0 grid-cols-2 gap-3">
          <legend className="mb-2 font-medium">Niên khóa THPT</legend>
          <label>
            Năm vào trường
            <Input
              inputMode="numeric"
              placeholder="2020"
              pattern="[12][0-9]{3}"
              maxLength={4}
              required={!creating && !!end}
              value={start}
              onChange={(e) => change('cohort', e.target.value || end ? e.target.value + '-' + end : '')}
            />
          </label>
          <label>
            Năm kết thúc
            <Input
              inputMode="numeric"
              placeholder="2023"
              pattern="[12][0-9]{3}"
              maxLength={4}
              required={!creating && !!start}
              value={end}
              onChange={(e) => change('cohort', start || e.target.value ? start + '-' + e.target.value : '')}
            />
          </label>
        </fieldset>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Trường đại học
          <Input
            maxLength={200}
            value={profile.university}
            onChange={(e) => change('university', e.target.value)}
          />
        </label>
        <label>
          Ngành học
          <Input maxLength={200} value={profile.major} onChange={(e) => change('major', e.target.value)} />
        </label>
      </div>
      <label className="block space-y-2 font-medium" htmlFor="tutor-achievements">
        Thành tích
      </label>
      <Textarea
        id="tutor-achievements"
        rows={5}
        placeholder="Mỗi thành tích hoặc chứng chỉ ghi trên một dòng"
        maxLength={4001}
        value={profile.achievements}
        onChange={(e) => change('achievements', e.target.value)}
      />
    </>
  );
}
export function TutorProfileEditor({
  tutorId,
  admin,
}: {
  tutorId?: string;
  admin?: { name: string; email: string; phone?: string; edit: () => void; refresh: () => void };
}) {
  const endpoint = tutorId ? `/api/admin/tutors/${tutorId}/profile` : '/api/tutor/profile';
  const [profile, setProfile] = useState<TutorProfile | null>(null);
  const [busy, setBusy] = useState(false),
    [conflict, setConflict] = useState(false);
  const [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const [original, setOriginal] = useState<TutorProfile | null>(null);
  const image = useTutorAvatar(profile?.avatar_url, setError, setNotice);
  const { file, action, setAction, setFile, clearPicker } = image;
  function reset(p: TutorProfile) {
    setOriginal(p);
    setProfile(p);
    setFile(null);
    setAction('keep');
    setConflict(false);
    setError('');
    clearPicker((n) => n + 1);
  }

  useEffect(() => {
    let alive = true;
    fetch(endpoint, { cache: 'no-store' })
      .then(async (r) => {
        const p = await r.json();
        if (!r.ok) throw Error(p.error);
        if (alive) reset(p.profile);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [endpoint]);
  const avatar = image.avatar;
  const work = initialWork(profile?.work);
  const changedWork = JSON.stringify(work) !== JSON.stringify(initialWork(original?.work));
  const changedPublic =
    action !== 'keep' ||
    (profile && original && JSON.stringify(publication(profile)) !== JSON.stringify(publication(original)));

  const dirty = !!changedPublic || changedWork;
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (!workSchema.safeParse(work).success) throw Error('Kiểm tra lại chuyên môn và các ca rảnh đã chọn.');
      const data = {
        revision: profile.revision,
        ...(changedPublic ? { ...publication(profile), avatar_action: action } : {}),
        ...(changedWork ? { work, work_revision: profile.work_revision } : {}),
      };
      if (!profileSchema.safeParse(data).success)
        throw Error('Kiểm tra tên trường và niên khóa. Năm kết thúc phải sau năm vào trường.');
      const form = new FormData();
      form.set('profile', JSON.stringify(data));
      if (file && action === 'replace') form.set('avatar', file);
      const r = await fetch(endpoint, { method: 'PUT', body: form });
      const p = await r.json();
      if (!r.ok) {
        if (r.status === 409) {
          setConflict(true);
          throw Error('Hồ sơ đã thay đổi ở phiên khác. Hãy sao chép nội dung cần giữ rồi tải lại trang.');
        }
        throw Error(p.error);
      }
      reset(p.profile);
      admin?.refresh();
      setNotice('Đã lưu hồ sơ. Các thay đổi có hiệu lực ngay.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa lưu được. Nội dung đang nhập được giữ nguyên.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5 [overflow-wrap:anywhere]">
      {!profile ? (
        <div>
          {error && <p role="alert">{error}</p>}
          <Button disabled={busy} onClick={() => window.location.reload()}>
            Tải lại hồ sơ
          </Button>
        </div>
      ) : (
        <form onSubmit={save} className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
          <fieldset disabled={busy} className="min-w-0 space-y-5">
            <section className="space-y-3 rounded-2xl border bg-card p-4 sm:p-6">
              <h2 className="text-lg font-bold">Thông tin liên hệ</h2>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {[
                  ['Họ tên', admin ? admin.name : profile.name],
                  ['Điện thoại', admin ? admin.phone : profile.phone],
                  ['Email', admin ? admin.email : profile.email],
                ].map(([label, value]) => (
                  <div key={label} className="last:col-span-full">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-semibold">{value || 'Chưa cập nhật'}</dd>
                  </div>
                ))}
              </dl>
              {admin ? (
                <button type="button" className="text-xs text-primary underline" onClick={admin.edit}>
                  Sửa thông tin liên hệ
                </button>
              ) : (
                !tutorId && (
                  <p className="text-xs text-muted-foreground">Liên hệ admin để thay đổi thông tin này</p>
                )
              )}
            </section>
            <section className="space-y-4 rounded-2xl border bg-card p-4 text-sm sm:p-6">
              <h2 className="text-lg font-bold">Hồ sơ hiển thị cho phụ huynh</h2>
              <PublicFields
                profile={profile}
                name={admin?.name ?? profile.name}
                image={image}
                avatarPath={profile.avatar_path}
                onChange={(values) => {
                  setProfile({ ...profile, ...values });
                  setNotice('');
                }}
              />
            </section>
            <section className={css.root}>
              <div className={css.workEditor}>
                <div>
                  <h2>Thông tin phân công lớp</h2>
                  <p className="text-sm text-muted-foreground">
                    Chỉ gia sư và Admin xem được. Thay đổi có hiệu lực ngay khi lưu.
                  </p>
                </div>
                <TutorWorkFields
                  busy={profile.busy}
                  work={work}
                  onChange={(next) => {
                    setProfile({ ...profile, work: next });
                    setNotice('');
                  }}
                />
              </div>
            </section>
          </fieldset>
          <aside className="min-w-0 space-y-3 self-start rounded-2xl border bg-card p-4 xl:sticky xl:top-20">
            <h2 className="font-bold">Xem trước</h2>
            <TutorProfileCard
              profile={{
                ...profile,
                name: admin?.name ?? profile.name,
                avatar_url: avatar,
              }}
            />
            <p className="text-xs text-muted-foreground">Các mục để trống sẽ không hiển thị cho phụ huynh.</p>
          </aside>
          <div className="sticky bottom-3 z-20 col-span-full flex flex-wrap items-center justify-end gap-3 rounded-2xl border bg-card p-3 shadow-md sm:px-5">
            {error ? (
              <p role="alert" className="mr-auto text-sm text-destructive">
                {error}
              </p>
            ) : notice ? (
              <p role="status" className="mr-auto text-sm">
                {notice}
              </p>
            ) : (
              dirty && (
                <span className="mr-auto hidden text-sm text-muted-foreground sm:block">
                  Có thay đổi chưa lưu
                </span>
              )
            )}
            <Button
              type="submit"
              className="h-12 w-full px-7 text-base font-semibold sm:w-auto"
              disabled={busy || conflict || !dirty}
            >
              <Save aria-hidden /> {busy ? 'Đang lưu…' : 'Lưu hồ sơ'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
