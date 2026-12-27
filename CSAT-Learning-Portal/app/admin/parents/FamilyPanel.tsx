import { ContactLink } from '@/components/ContactLink';
import { useRef, useState } from 'react';
import { ArrowLeft, Ellipsis, ExternalLink, Pencil, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useConfirm } from '@/components/ui/use-dialog';
import { ParentIdentityEditor } from '@/components/auth/ParentIdentityEditor';
import { AccountRemovalActions } from '@/components/admin/AccountRemovalActions';
import { childrenOf, studentInfo, findAccount, type Account, type Student } from './family';
import { StudentEditor } from '@/features/students/components/StudentAdmin';
import { post, type Data } from '@/features/students/components/studentModel';
import studentCss from '@/features/students/components/StudentAdmin.module.css';
import { FamilyForm, type Operation } from './FamilyForm';

export function FamilyPanel({
  account,
  student,
  phone,
  refresh,
  close,
}: {
  account?: Account;
  student?: Student;
  phone: string;
  refresh: (id?: string) => void;
  close: () => void;
}) {
  const [current, setCurrent] = useState(account);
  const [operation, setOperation] = useState<Operation | undefined>(account ? undefined : { mode: 'create' });
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [retry, setRetry] = useState<{ view: 'phone' | 'account'; q: string }>();
  const { confirm, ConfirmDialog } = useConfirm();
  const body = useRef<HTMLDivElement>(null);
  const kids = childrenOf(current);

  const [directory,setDirectory]=useState<Data>();
  function show(op?: Operation, message = '') {
    if(op?.mode==='newChild' && current && process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1'){
      setBusy(true);
      post<Data>({op:'read'}).then(setDirectory).catch(e=>setNotice(e.message)).finally(()=>setBusy(false));
      return;
    }
    setOperation(op);
    setDirty(false);
    setNotice(message);
    requestAnimationFrame(() => {
      body.current?.scrollTo(0, 0);
      const focus =
        body.current?.querySelector<HTMLElement>('input:not(:disabled), textarea') ??
        body.current?.querySelector('button');
      focus?.focus({ preventScroll: true });
    });
  }
  async function discard() {
    return (
      !busy &&
      (!dirty ||
        (await confirm({
          title: 'Bỏ thay đổi chưa lưu?',
          description: 'Dữ liệu vừa nhập sẽ bị mất.',
          confirmText: 'Bỏ thay đổi',
          cancelText: 'Tiếp tục sửa',
        })))
    );
  }
  async function exit(back = false) {
    if (!(await discard())) return;
    if (back && current) show();
    else close();
  }
  async function reload(view: 'phone' | 'account', q: string, message: string) {
    setBusy(true);
    show(undefined, message);
    setRetry({ view, q });
    try {
      const updated = await findAccount(view, q);
      if (!updated) throw Error();
      setCurrent(updated);
      setRetry(undefined);
      refresh(updated.parent_id);
    } catch {
      refresh();
    } finally {
      setBusy(false);
    }
  }

  if(directory&&current)return <div className={studentCss.root}>
    <StudentEditor d={directory} selected={[]} panel={{action:'profile',parent:current}}
      close={()=>setDirectory(undefined)}
      saved={()=>{setDirectory(undefined);void reload('account',current.parent_id,'Đã tạo học sinh và liên kết phụ huynh.')}}/>
  </div>;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) void exit();
      }}
    >
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 shadow-xl sm:max-w-[min(52rem,calc(100vw-3rem))]"
      >
        <header className="flex shrink-0 items-center gap-3 border-b px-4 py-4 sm:px-6">
          {operation && current && (
            <Button aria-label="Quay lại" variant="ghost" size="icon" disabled={busy} onClick={() => exit(true)}>
              <ArrowLeft />
            </Button>
          )}
          <div className="min-w-0 flex-1">
            <DialogTitle className="break-words text-lg">{current?.display_name || (student ? 'Liên kết phụ huynh cho ' + student.name : 'Thêm phụ huynh')}</DialogTitle>
            {current && (
              <p className="mt-1 text-sm text-muted-foreground">
                {current.phone} · {current.active ? 'Đang hoạt động' : 'Đã khóa'}
              </p>
            )}
          </div>
          <Button aria-label="Đóng" variant="ghost" size="icon" disabled={busy} onClick={() => exit()}>
            <X />
          </Button>
        </header>
        <div
          ref={body}
          className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:px-6 sm:py-5 has-[>form]:pb-0 sm:has-[>form]:pb-0 [overflow-wrap:anywhere]"
        >
          {notice && (
            <p role="status" className="rounded-lg bg-muted p-3">
              {notice}
            </p>
          )}
          {retry ? (
            busy ? (
              <p>Đang cập nhật…</p>
            ) : (
              <p role="alert">
                Chưa đọc lại được hồ sơ.{' '}
                <Button variant="outline" onClick={() => reload(retry.view, retry.q, notice)}>
                  Thử lại
                </Button>
              </p>
            )
          ) : operation?.mode === 'identity' && current ? (
            <ParentIdentityEditor
              parentId={current.parent_id}
              identity={current.parent_identity_links}
              onBusy={setBusy}
              onDirty={setDirty}
              onSaved={() => reload('account', current.parent_id, 'Đã cập nhật đăng nhập Google.')}
            />
          ) : operation ? (
            <FamilyForm
              key={operation.mode}
              student={operation.mode==='create'||(operation.mode==='add' && !account && !kids.some(k=>k.student_id===student?.student_id))?student:undefined}
              account={current}
              phone={phone}
              operation={operation}
              busy={busy}
              setBusy={setBusy}
              setDirty={setDirty}
              discard={discard}
              show={show}
              cancel={() => exit(true)}
              existing={(found) => {
                setCurrent(found);
                if(student && found.active) show({mode:'add'},'Đã tìm thấy phụ huynh. Kiểm tra thông tin trước khi liên kết.');
                else show(undefined,found.active?'Số này đã đăng ký. Chọn Thêm con để bổ sung học sinh.':'Hồ sơ này đang bị khóa.');
              }}
              reload={reload}
            />
          ) : (
            current && (
              <div className="grid gap-5 md:grid-cols-[1.35fr_1fr]">
                <div className="min-w-0 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold">Học sinh ({kids.length})</h3>
                    <Button onClick={() => show({ mode: 'add' })}>
                      <Plus />
                      Thêm con
                    </Button>
                  </div>
                  <ul className="divide-y rounded-lg border">
                    {!kids.length && (
                      <li className="p-4 text-muted-foreground">Phụ huynh chưa có học sinh để xem.</li>
                    )}
                    {kids.map((child) => {
                      const oj = current.link_details?.accounts?.[child.student_id];
                      return (
                        <li key={child.student_id} className="flex items-center justify-between gap-3 p-3">
                          <div>
                            <p className="font-semibold">{child.name}</p>
                            <p className="mt-1 text-xs leading-5 text-muted-foreground">{studentInfo(child)}</p>
                            {child.parent_link && child.parent_link !== current.contact_link && (
                              <p>
                                Phụ huynh · <ContactLink value={child.parent_link} />
                              </p>
                            )}
                            <p className="mt-1 text-xs">
                              OJ · {oj?.username || 'Chưa liên kết'}
                              {oj && oj.state !== 'active' && ' · Không hoạt động'}
                            </p>
                          </div>
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              aria-label={'Thao tác với ' + child.name}
                              render={<Button size="icon" variant="ghost" />}
                            >
                              <Ellipsis />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuItem onClick={() => show({ mode: 'move', child })}>
                                Chuyển phụ huynh
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => show({ mode: 'remove', child })}
                              >
                                Gỡ liên kết
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </li>
                      );
                    })}
                  </ul>
                  <a
                    className="inline-flex items-center gap-2 text-primary hover:underline"
                    href="/admin/oj/access?kind=student"
                  >
                    Mở quản lý OJ <ExternalLink size={14} />
                  </a>
                </div>
                <div className="min-w-0 space-y-4 md:border-l md:pl-5">
                  <section className="space-y-3">
                    <h3 className="text-base font-semibold">Liên hệ và quyền xem</h3>
                    {current.contact_link && (
                      <div>
                        <ContactLink value={current.contact_link} />
                      </div>
                    )}
                    <Button variant="outline" onClick={() => show({ mode: 'edit' })}>
                      <Pencil />
                      Sửa thông tin và quyền xem
                    </Button>
                  </section>
                  <section className="space-y-3 border-t pt-5">
                    <h3 className="text-base font-semibold">Đăng nhập Google</h3>
                    <p className="text-muted-foreground">
                      {current.link_details?.email ||
                        'Phụ huynh đăng nhập Google rồi nhập số điện thoại đã đăng ký.'}
                    </p>
                    <Button variant="outline" onClick={() => show({ mode: 'identity' })}>
                      Quản lý đăng nhập
                    </Button>
                  </section>
                  <details className="border-t pt-3">
                    <summary className="mb-3 cursor-pointer text-muted-foreground">Xóa tài khoản</summary>
                    <AccountRemovalActions
                      kind="parent"
                      id={current.parent_id}
                      name={current.display_name}
                      revision={current.revision}
                      onComplete={() => {
                        refresh();
                        close();
                      }}
                    />
                  </details>
                </div>
              </div>
            )
          )}
        </div>
        <ConfirmDialog />
      </DialogContent>
    </Dialog>
  );
}
