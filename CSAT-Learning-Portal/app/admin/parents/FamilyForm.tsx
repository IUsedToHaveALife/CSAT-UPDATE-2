import { useRef, useState, type FormEvent } from 'react';
import { contactUrl } from '@/components/ContactLink';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { normalizeParentPhone } from '@/lib/parents';
import { childrenOf, describe, findAccount, type Account, type Student } from './family';
import { StudentPicker } from './StudentPicker';

export type Operation =
  | { mode: 'create' | 'edit' | 'identity' | 'add' | 'newChild' }
  | { mode: 'remove'; child: Student }
  | { mode: 'move'; child: Student; from?: Account };
const titles = {
  create: 'Thêm phụ huynh',
  edit: 'Sửa thông tin và quyền xem',
  identity: 'Đăng nhập Google',
  add: 'Thêm con',
  newChild: 'Tạo học sinh mới',
  move: 'Chuyển phụ huynh',
  remove: 'Gỡ liên kết',
};

export function FamilyForm({
  account,
  student,
  operation,
  phone: initial,
  busy,
  setBusy,
  setDirty,
  discard,
  show,
  cancel,
  existing,
  reload,
}: {
  account?: Account;
  student?: Student;
  operation: Operation;
  phone: string;
  busy: boolean;
  setBusy: (value: boolean) => void;
  setDirty: (value: boolean) => void;
  discard: () => Promise<boolean>;
  show: (op?: Operation, message?: string) => void;
  cancel: () => void;
  existing: (account: Account) => void;
  reload: (view: 'phone' | 'account', q: string, message: string) => Promise<void>;
}) {
  const { mode } = operation;
  const source = operation.mode === 'move' ? (operation.from ?? account) : account;
  const child = 'child' in operation ? operation.child : undefined;
  const [target, setTarget] = useState(operation.mode === 'move' && operation.from ? account : undefined);
  const [phone, setPhone] = useState(mode === 'move' ? '' : account?.phone || initial);
  const [verified, setVerified] = useState(false);
  const [name, setName] = useState(mode === 'newChild' ? '' : account?.display_name || student?.parent_name || '');
  const [contact, setContact] = useState(account ? account.contact_link || '' : student?.parent_link || '');
  const contactChanged = contact.trim() !== (account?.contact_link || '');
  const url = contactUrl(contact);
  const invalid = contactChanged && !!contact.trim() && (!url || url.href.length > 2000);
  const [birth, setBirth] = useState('');
  const [active, setActive] = useState(account?.active ?? true);
  const original = childrenOf(source);
  const [selected, setSelected] = useState(() => student && !original.some(s=>s.student_id===student.student_id) ? [...original,student] : original.filter((s) => s.student_id !== child?.student_id));
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const sending = useRef(false);
  const normalized = normalizeParentPhone(phone);
  const lookup = (mode === 'create' && !verified) || (mode === 'move' && !target);
  const choose = mode === 'create' || mode === 'add' || mode === 'edit';
  const changed =
    selected.length !== original.length ||
    selected.some((s) => !original.some((o) => o.student_id === s.student_id));
  const displayName = name.trim() || account?.display_name || 'Phụ huynh';
  const valid =
    mode === 'move'
      ? !!target
      : mode === 'newChild'
        ? name.trim().length >= 2 && !!birth
        : normalized &&
          (account
            ? contactChanged ||
              changed ||
              active !== account.active ||
              normalized !== account.phone ||
              displayName !== account.display_name
            : selected.length > 0);

  async function run(action: () => Promise<void>) {
    if (sending.current || busy) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa thực hiện được.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      if (lookup) {
        const found = await findAccount('phone', phone);
        if (mode === 'create') {
          if (found) existing(found);
          else {
            setVerified(true);
            setPhone(normalized!);
          }
        } else {
          if (!found || !found.active || found.parent_id === source?.parent_id)
            throw Error('Chọn số của phụ huynh khác đang hoạt động.');
          setTarget(found);
        }
        return;
      }
      if (invalid || !valid || !reason.trim() || conflict) return;
      const action =
        mode === 'move' && target
          ? {
              action: 'move',
              student: child?.student_id,
              target: target.parent_id,
              targetRevision: target.revision,
            }
          : mode === 'newChild'
            ? { action: 'newChild', name, birth }
            : {
                action: account ? 'update' : 'create',
                name: displayName,
                phone: normalized,
                ...(contactChanged ? { contactLink: url?.href || '' } : {}),
                active,
                studentIds: selected.map((s) => s.student_id),
              };
      const res = await fetch('/api/admin/parents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...action,
          parentId: source?.parent_id,
          revision: source?.revision,
          reason: reason.trim(),
        }),
      });
      if (!res.headers.get('content-type')?.includes('application/json'))
        throw Error('Kiểm tra kết nối và phiên đăng nhập.');
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.conflict === 'revision') setConflict(true);
        throw Error(data.error || 'Chưa lưu được hồ sơ.');
      }
      await reload(account ? 'account' : 'phone', account?.parent_id || normalized!, data.message);
    });
  }

  async function transfer(from: string, student: Student) {
    if (!account?.active) {
      setError('Chỉ có thể chuyển đến hồ sơ đang hoạt động.');
      return;
    }
    if (!(await discard())) return;
    await run(async () => {
      const owner = await findAccount('account', from);
      const linked = childrenOf(owner).find((s) => s.student_id === student.student_id);
      if (!owner || !linked) throw Error('Liên kết đã thay đổi. Hãy tìm lại học sinh.');
      show({ mode: 'move', child: linked, from: owner });
    });
  }

  return (
    <form
      onSubmit={submit}
      onChange={(e) => {
        if ((e.target as HTMLElement).id !== 'student-search') setDirty(true);
        if (!conflict) setError('');
      }}
    >
      <fieldset disabled={busy} className="grid min-w-0 gap-2.5 md:grid-cols-2 md:gap-4">
        {mode !== 'create' && <h3 className="text-base font-semibold md:col-span-2">{titles[mode]}</h3>}
        {mode === 'move' && (
          <div className="space-y-2">
            <strong>{child && describe(child)}</strong>
            <p>
              Từ {source?.display_name} · {source?.phone}
            </p>
            {target && (
              <p>
                Đến {target.display_name} · {target.phone}
              </p>
            )}
            {target && operation.mode === 'move' && !operation.from && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setTarget(undefined);
                  setReason('');
                }}
              >
                Đổi người nhận
              </Button>
            )}
          </div>
        )}
        {mode === 'remove' && (
          <p>
            Gỡ <strong>{child && describe(child)}</strong> khỏi gia đình này. Hồ sơ học sinh vẫn được giữ.
          </p>
        )}
        {(lookup || mode === 'edit' || mode === 'create') && (
          <label className={lookup ? "block font-medium md:col-span-2" : "block font-medium"}>
            {mode === 'move' ? 'Số điện thoại phụ huynh nhận' : 'Số điện thoại'}
            <Input
              id="parent-phone"
              className="mt-1 h-10"
              type="tel"
              required
              maxLength={30}
              value={phone}
              placeholder="0912 345 678"
              onChange={(e) => {
                if (student && mode === 'create' && normalized && normalizeParentPhone(e.target.value) !== normalized) {
                  setName('');
                  setContact('');
                }
                setPhone(e.target.value);
                setVerified(false);
              }}
            />
          </label>
        )}
        {!lookup && (
          <>
            {(mode === 'create' || mode === 'edit' || mode === 'newChild') && (
              <label className="block font-medium">
                {mode === 'newChild' ? 'Họ tên học sinh' : 'Tên phụ huynh'}
                <Input
                  id="parent-name"
                  className="mt-1 h-10"
                  required={mode === 'newChild'}
                  placeholder={mode === 'newChild' ? undefined : account?.display_name || 'Phụ huynh'}
                  maxLength={mode === 'newChild' ? 200 : 150}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            {(mode === 'edit' || mode === 'create') && (
              <label className="block font-medium">
                Liên kết liên hệ <span className="font-normal text-muted-foreground">(không bắt buộc)</span>
                <Input
                  className="mt-1 h-10"
                  inputMode="url"
                  maxLength={2000}
                  value={contact}
                  placeholder="facebook.com/… hoặc liên kết khác"
                  onChange={(e) => setContact(e.target.value)}
                />
                {invalid && (
                  <span role="alert" className="text-destructive">
                    Nhập liên kết hợp lệ hoặc để trống.
                  </span>
                )}
                {contactChanged && account && (
                  <span className="text-xs">{url ? 'Cập nhật' : 'Xóa'} liên kết cho tất cả các con.</span>
                )}
              </label>
            )}
            {mode === 'edit' && (
              <div className="self-center space-y-1">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
                  Cho phép truy cập
                </label>
                {!normalized ? (
                  <p role="alert">Số di động không hợp lệ.</p>
                ) : (
                  (normalized !== account?.phone || !active) && (
                    <p className="text-amber-700 dark:text-amber-300">
                      Đổi số hoặc khóa truy cập sẽ khóa liên kết Google của cả gia đình đến khi xác minh lại.
                    </p>
                  )
                )}
              </div>
            )}
            {mode === 'newChild' && (
              <label className="block font-medium">
                Ngày sinh
                <Input
                  className="mt-1 h-10"
                  type="date"
                  required
                  value={birth}
                  max={new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })}
                  onChange={(e) => setBirth(e.target.value)}
                />
              </label>
            )}
            <div className="min-w-0 space-y-2 empty:hidden">
              {student && <p>Học sinh cần liên kết<br/><strong>{describe(student)}</strong></p>}
              {!student && mode === 'add' && account?.active && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={async () => {
                    if (await discard()) show({ mode: 'newChild' });
                  }}
                >
                  Tạo học sinh mới
                </Button>
              )}
              {!student && choose && (
                <div className="min-w-0">
                  <StudentPicker
                    selected={selected}
                    parentId={account?.parent_id}
                    transfer={transfer}
                    change={(list) => {
                      setSelected(list);
                      setDirty(true);
                    }}
                  />
                </div>
              )}
            </div>
            <div className="min-w-0 space-y-3">
              <section className="space-y-1 rounded-lg bg-muted/60 p-2.5 sm:p-4">
                <p className="font-semibold">Kiểm tra trước khi lưu</p>
                {mode === 'edit' && account && (
                  <>
                    {displayName !== account.display_name && (
                      <p>
                        {account.display_name} → {displayName}
                      </p>
                    )}
                    {normalized !== account.phone && (
                      <p>
                        {account.phone} → {normalized || phone}
                      </p>
                    )}
                    {active !== account.active && <p>{active ? 'Cho phép truy cập' : 'Khóa truy cập'}</p>}
                  </>
                )}
                {mode === 'create' && (
                  <p>
                    {displayName} · {phone}
                  </p>
                )}
                {mode === 'move' && (
                  <p>
                    {target?.display_name} sẽ xem được{' '}
                    {[...childrenOf(target), ...(child ? [child] : [])].map(describe).join(', ')}.
                  </p>
                )}
                <p>{mode === 'move' ? source?.display_name : 'Gia đình'} sau khi lưu</p>
                <ul className="list-inside list-disc">
                  {selected.map((s) => (
                    <li key={s.student_id}>{describe(s)}</li>
                  ))}
                  {mode === 'newChild' && (
                    <li>
                      {name || 'Học sinh mới'} · {birth.split('-').reverse().join('/')}
                    </li>
                  )}
                </ul>
                {choose &&
                  original
                    .filter((s) => !selected.some((x) => x.student_id === s.student_id))
                    .map((s) => (
                      <p key={s.student_id}>
                        Gỡ {describe(s)}{' '}
                        <button
                          type="button"
                          className="text-primary underline"
                          onClick={() => setSelected([...selected, s])}
                        >
                          Hoàn tác
                        </button>
                      </p>
                    ))}
                {!selected.length && mode !== 'newChild' && (
                  <p className="font-medium text-destructive">
                    {account
                      ? 'Không còn học sinh. Phụ huynh sẽ mất quyền xem tất cả các con.'
                      : 'Chọn ít nhất một học sinh.'}
                  </p>
                )}
              </section>
              <label className="block font-medium">
                Lý do và căn cứ xác minh
                <Input
                  className="mt-1 h-10"
                  required
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <div data-admin-actions className="flex flex-wrap justify-end gap-2 border-t md:col-span-2 [&_button]:min-h-10">
          <Button type="button" variant="outline" onClick={cancel}>
            {mode === 'remove' ? 'Hoàn tác' : 'Hủy'}
          </Button>
          {lookup && (
            <Button type="submit" disabled={busy || !phone.trim()}>
              {busy ? 'Đang kiểm tra…' : 'Kiểm tra số'}
            </Button>
          )}
          {conflict && account ? (
            <Button
              type="button"
              onClick={async () => {
                if (await discard())
                  await reload('account', account.parent_id, 'Đã tải lại. Vui lòng đối chiếu trước khi sửa.');
              }}
            >
              Tải lại hồ sơ
            </Button>
          ) : (
            !lookup && (
              <Button type="submit" disabled={busy || invalid || !valid || !reason.trim()}>
                {busy ? 'Đang lưu…' : mode === 'edit' ? 'Lưu thay đổi' : titles[mode]}
              </Button>
            )
          )}
        </div>
      </fieldset>
    </form>
  );
}
