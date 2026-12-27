'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, CircleCheck, LockKeyhole, Plus, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AccountRemovalRecovery } from '@/components/admin/AccountRemovalActions';
import { normalizeParentPhone } from '@/lib/parents';
import { type Account, childrenOf, readDirectory } from './family';
import styles from './directory.module.css';
import { FamilyPanel } from './FamilyPanel';

const columns = 'items-center gap-x-4 px-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_8rem_8rem_1.25rem]';
export default function ParentAccountsPage() {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [result, setResult] = useState<{ parents: Account[]; total: number }>({ parents: [], total: 0 });
  const [panel, setPanel] = useState<{ account?: Account }>();
  const opener = useRef<HTMLElement | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const savedId = useRef('');

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await readDirectory({ q: query, page: String(page) }, controller.signal);
        if (controller.signal.aborted) return;
        if (page && page * 25 >= data.total) {
          setPage(Math.max(0, Math.ceil(data.total / 25) - 1));
          return;
        }
        setResult(data);
        if (savedId.current && !data.parents.some((p) => p.parent_id === savedId.current))
          setNotice('Hồ sơ vừa lưu nằm ngoài trang kết quả hiện tại.');
        savedId.current = '';
        setError('');
        setLoading(false);
      } catch (e) {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : 'Không tải được hồ sơ.');
          setLoading(false);
        }
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, page, version]);

  function filter(value: string) {
    setQuery(value);
    setPage(0);
    setLoading(true);
    setNotice('');
    savedId.current = '';
    if (value === query && page === 0) setVersion((v) => v + 1);
  }
  function refresh(id = '') {
    savedId.current = id;
    setNotice('');
    setVersion((v) => v + 1);
  }
  function open(button: HTMLElement, account?: Account) {
    opener.current = button;
    setPanel({ account });
  }
  return (
    <div className={styles.directory + ' mx-auto max-w-6xl space-y-5'}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold">Hồ sơ phụ huynh</h1>
        <div className="flex flex-wrap gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="lg" />}>
              Công cụ <ChevronDown />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              <DropdownMenuItem render={<a href="/admin/parents/provisioning" />}>
                Đối soát liên hệ
              </DropdownMenuItem>
              <DropdownMenuItem render={<a href="/admin/parents/import" />}>
                Nhập hồ sơ từ danh sách học sinh
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button size="lg" onClick={(e) => open(e.currentTarget)}>
            <Plus />
            Thêm phụ huynh
          </Button>
        </div>
      </header>
      <AccountRemovalRecovery kind="parent" onComplete={() => refresh()} />
      <section aria-label="Danh sách phụ huynh" className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={search}
              id="account-search"
              aria-label="Tìm hồ sơ"
              className="h-10 px-10"
              placeholder="Tìm theo tên hoặc số điện thoại"
              value={query}
              onChange={(e) => filter(e.target.value)}
            />
            {query && (
              <Button
                aria-label="Xóa tìm kiếm"
                className="absolute right-1 top-1"
                variant="ghost"
                size="icon"
                onClick={() => {
                  filter('');
                  search.current?.focus();
                }}
              >
                <X />
              </Button>
            )}
          </div>
          {!loading && !error && <span className="text-sm text-muted-foreground">{result.total} hồ sơ</span>}
        </div>
        {notice && (
          <p role="status" className="px-4 pb-3 text-sm">
            {notice}
          </p>
        )}
        {loading ? (
          <p role="status" className="p-8 text-center">
            Đang tải hồ sơ…
          </p>
        ) : error ? (
          <div role="alert" className="space-y-3 p-6 text-center">
            <p>{error}</p>
            <Button
              variant="outline"
              onClick={() => {
                setLoading(true);
                refresh();
              }}
            >
              Thử lại
            </Button>
          </div>
        ) : !result.parents.length ? (
          <p className="border-t p-10 text-center text-sm text-muted-foreground">
            {query ? 'Không tìm thấy hồ sơ phù hợp.' : 'Chưa có hồ sơ phụ huynh.'}
          </p>
        ) : (
          <>
            <div
              className={
                columns + ' hidden border-y bg-muted/50 py-3 text-xs font-semibold text-muted-foreground md:grid'
              }
            >
              <span>Phụ huynh</span>
              <span>Học sinh</span>
              <span>Quyền xem</span>
              <span>Google</span>
            </div>
            <div className="divide-y">
              {result.parents.map((account) => {
                const kids = childrenOf(account);
                const google = account.parent_identity_links?.state;
                return (
                  <button
                    key={account.parent_id}
                    aria-label={'Chi tiết ' + account.display_name + ' ' + account.phone}
                    onClick={(e) => open(e.currentTarget, account)}
                    className={
                      columns +
                      ' grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_1.25rem] gap-y-2 py-3 text-left text-sm hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary'
                    }
                  >
                    <span className="col-span-2 min-w-0 md:col-span-1">
                      <strong className="block truncate font-semibold">{account.display_name}</strong>
                      <span className="text-xs tabular-nums text-muted-foreground">{account.phone}</span>
                    </span>
                    <span className="col-span-2 flex min-w-0 gap-1 md:col-span-1">
                      <span className="truncate">
                        {kids
                          .slice(0, 2)
                          .map((s) => s.name)
                          .join(', ') || 'Chưa có học sinh'}
                      </span>
                      {kids.length > 2 && <b>+{kids.length - 2}</b>}
                    </span>
                    <span
                      className={
                        'max-md:col-start-1 max-md:row-start-3 inline-flex w-fit items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ' +
                        (!account.active
                          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          : kids.length
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'bg-muted')
                      }
                    >
                      {!account.active ? (
                        <>
                          <LockKeyhole size={13} />
                          Đã khóa
                        </>
                      ) : kids.length ? (
                        <>
                          <CircleCheck size={13} />
                          Được xem
                        </>
                      ) : (
                        'Chưa có con'
                      )}
                    </span>
                    <span className="max-md:col-start-2 max-md:row-start-3 text-xs text-muted-foreground">
                      <span className="md:hidden">Google · </span>
                      {google === 'active' ? 'Đã liên kết' : google ? 'Đã khóa' : 'Chưa liên kết'}
                    </span>
                    <ChevronRight className="col-start-3 row-start-1 size-4 text-muted-foreground md:col-start-5" />
                  </button>
                );
              })}
            </div>
            {result.total > 25 && (
              <footer className="flex items-center justify-between border-t p-3 text-sm">
                <Button
                  variant="outline"
                  disabled={!page}
                  onClick={() => {
                    setLoading(true);
                    setPage(page - 1);
                  }}
                >
                  Trang trước
                </Button>
                {page + 1} / {Math.ceil(result.total / 25)}
                <Button
                  variant="outline"
                  disabled={(page + 1) * 25 >= result.total}
                  onClick={() => {
                    setLoading(true);
                    setPage(page + 1);
                  }}
                >
                  Trang sau
                </Button>
              </footer>
            )}
          </>
        )}
      </section>
      {panel && (
        <FamilyPanel
          account={panel.account}
          phone={normalizeParentPhone(query) || ''}
          refresh={refresh}
          close={() => {
            setPanel(undefined);
            requestAnimationFrame(() =>
              (opener.current?.isConnected ? opener.current : search.current)?.focus({ preventScroll: true }),
            );
          }}
        />
      )}
    </div>
  );
}
