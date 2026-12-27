'use client';
import {localOJ,OJLink,useAdminOJ} from '@/components/oj/AdminLinks';

import { useState, useEffect } from 'react';
import { ClassMenu, ClassName, DirectoryHeader, FixedWeek, type ClassOption } from './ClassDirectoryParts';
import ui from './ClassDirectory.module.css';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search } from 'lucide-react';
import { Combobox } from '@/components/ui/combobox';
import { useAlert, useConfirm } from '@/components/ui/use-dialog';
import { updateClassStatus } from '@/features/classes/actions';
import { ClassProgramFields } from './ClassProgramTags';

const STATUS_OPTIONS = [
  { value: 'Tất cả', label: 'Tất cả trạng thái' },
  { value: 'active', label: 'Hoạt động' },
  { value: 'inactive', label: 'Ngừng hoạt động' },
  { value: 'archived', label: 'Đã lưu trữ' },
];

interface ClassesClientProps {
  initialClasses: any[];
  totalClasses: number;
  totalPages: number;
  currentPage: number;
  searchTerm: string;
  statusFilter: string;
  classTypeFilter: string;
}

export function ClassesClient({
  initialClasses,
  totalClasses,
  totalPages,
  currentPage: initialPage,
  searchTerm: initialSearch,
  statusFilter: initialStatus,
  classTypeFilter: initialType,
}: ClassesClientProps) {
  const oj=useAdminOJ();
  const router = useRouter();
  const searchParams = useSearchParams();
  const classes = initialClasses;
  
  // Search & Filter
  const [localSearch, setLocalSearch] = useState(initialSearch);
  const statusFilter = initialStatus;
  const currentPage = initialPage;
  
  const { alert: showAlert, AlertDialog } = useAlert();
  const { confirm, ConfirmDialog } = useConfirm();

  useEffect(() => {
    setLocalSearch(initialSearch);
  }, [initialSearch]);

  function navigate(patch: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (!value || value === 'Tất cả' || (key === 'page' && value === '1')) params.delete(key);
      else params.set(key, value);
    }
    router.replace(`/admin/classes?${params.toString()}`, { scroll: false });
  }
  useEffect(() => {
    if (localSearch === initialSearch) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('page');
      if (localSearch.trim()) params.set('search', localSearch.trim());
      else params.delete('search');
      router.replace(`/admin/classes?${params.toString()}`, { scroll: false });
    }, 300);
    return () => clearTimeout(timer);
  }, [localSearch, initialSearch, searchParams, router]);

  async function handleArchiveClass(classId: string, name: string) {
    const ok = await confirm({
      title: 'Dừng dạy lớp ' + name + '?',
      description: 'Các lịch học sắp tới sẽ bị hủy và học sinh sẽ được đánh dấu đã nghỉ. Hành động này không thể hoàn tác.',
      confirmText: 'Dừng dạy',
      cancelText: 'Hủy bỏ',
      variant: 'destructive',
    });
    if (!ok) return;
    try {
      const result = localOJ ? await fetch('/api/admin/classes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'archive',class_id:classId})}).then(async r=>({success:r.ok,error:(await r.json()).error})) : await updateClassStatus(classId, 'archived');
      if (!result.success) throw new Error(result.error);
      await showAlert({ title: 'Thành công', description: 'Đã dừng dạy lớp.', variant: 'success' });
      router.refresh();
    } catch (err: any) {
      await showAlert({ title: 'Lỗi', description: err.message, variant: 'error' });
    }
  }

  return (
    <div className={ui.directory}>
      <AlertDialog />
      <ConfirmDialog />
      <DirectoryHeader local={localOJ}/>
      <div className={ui.panel}>
        <div className="grid gap-3 p-3 sm:grid-cols-[1fr_210px]">
          <div className="relative self-end">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/>
            <Input aria-label="Tìm theo tên lớp" placeholder="Tìm theo tên lớp…" className="pl-9"
              value={localSearch} onChange={e => setLocalSearch(e.target.value)}/>
          </div>
          <Combobox options={STATUS_OPTIONS} value={statusFilter}
            onValueChange={status => navigate({ status, page: '' })} placeholder="Trạng thái" searchPlaceholder="Tìm trạng thái…"/>
          <div className="sm:col-span-2">
            <ClassProgramFields filter kind={initialType === 'Tất cả' ? '' : initialType} code={searchParams.get('program') || ''}
              onKind={classType => navigate({ classType, page: '' })} onCode={program => navigate({ program, page: '' })}/>
          </div>
        </div>
        {classes.length ? <table className={ui.table}>
          <thead><tr><th>Lớp học</th><th>Gia sư</th><th>Lịch học cố định</th><th>Thao tác</th></tr></thead>
          <tbody>{classes.map(c => {
            const href = '/admin/classes/' + c.class_id;
            const active = c.status === 'active';
            const options: ClassOption[] = [{ label: 'Xem chi tiết', run: () => router.push(href) }];
            if (active) options.push({ label: 'Dừng dạy', destructive: true, run: () => void handleArchiveClass(c.class_id, c.name) });
            return <tr key={c.class_id} onClick={event => {
              if (event.target instanceof Element && !event.target.closest('a,button,[role=menu],td:last-child')) router.push(href);
            }}>
              <td>
                <ClassName name={c.name} href={href} kind={c.class_type} code={c.program_code} active={active}
                  status={STATUS_OPTIONS.find(o => o.value === c.status)?.label ?? c.status}/>
                <OJLink owner={c.class_id} status={oj[c.class_id]}/>
              </td>
              <td>{c.tutors?.name || 'Chưa phân công'}</td>
              <td><FixedWeek week={c.fixedWeek}/></td>
              <td><ClassMenu name={c.name} options={options}/></td>
            </tr>;
          })}</tbody>
        </table> : <p className={ui.empty}>Không tìm thấy lớp học nào phù hợp.</p>}
          <div className="flex flex-col sm:flex-row justify-between items-center mt-4 p-4 border-t gap-4">
            <span className="text-sm text-muted-foreground">
              Hiển thị {classes.length} trên tổng {totalClasses} kết quả (Trang {currentPage} / {totalPages})
            </span>
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                size="sm" 
                disabled={currentPage === 1} 
                onClick={() => navigate({ page: String(Math.max(1, currentPage - 1)) })}
              >
                Trước
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                disabled={currentPage >= totalPages}
                onClick={() => navigate({ page: String(Math.min(totalPages, currentPage + 1)) })}
              >
                Sau
              </Button>
            </div>
          </div>
      </div>
    </div>
  );
}
