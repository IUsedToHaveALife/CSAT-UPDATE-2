'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { createClient } from '@/lib/supabase/client';
import { AccountRemovalActions, AccountRemovalRecovery } from '@/components/admin/AccountRemovalActions';
import { useAlert } from '@/components/ui/use-dialog';

export interface TutorsClientProps {
  initialTutors: any[];
  totalTutors: number;
  totalPages: number;
  currentPage: number;
  archivedView: boolean;
}

export function TutorsClient({
  initialTutors,
  totalTutors,
  totalPages,
  currentPage: initialPage,
  archivedView,
}: TutorsClientProps) {
  const router = useRouter();
  const [tutors, setTutors] = useState<any[]>(initialTutors);
  const [currentPage, setCurrentPage] = useState(initialPage);

  const { alert: showAlert, AlertDialog } = useAlert();

  
  // form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Đồng bộ props với state khi data thay đổi (server re-render)
  useEffect(() => {
    setTutors(initialTutors);
    setCurrentPage(initialPage);
  }, [initialTutors, initialPage]);

  // Cập nhật URL parameters khi chuyển trang
  useEffect(() => {
    const params = new URLSearchParams();
    if (currentPage > 1) params.set('page', currentPage.toString());
    if (archivedView) params.set('view', 'archived');
    router.replace(`/admin/tutors?${params.toString()}`, { scroll: false });
  }, [currentPage, router, archivedView]);

  async function handleAddTutor(e: React.FormEvent) {
    e.preventDefault();
    if (!name || !email || !phone) return;
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/admin/tutors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', name, email, phone })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Có lỗi xảy ra');
      
      setName('');
      setEmail('');
      setPhone('');
      await showAlert({ title: 'Tạo tài khoản thành công', description: 'Đã cấp tài khoản gia sư. Mật khẩu đăng nhập là số điện thoại.', variant: 'success' });
      router.refresh();
    } catch (err: any) {
      await showAlert({ title: 'Lỗi', description: err.message, variant: 'error' });
    }
    setIsSubmitting(false);
  }

  return (
    <div className="space-y-6">
      <AlertDialog />
      <AccountRemovalRecovery kind="tutor" onComplete={() => router.refresh()} />
      <Button variant="outline" onClick={() => { setCurrentPage(1); router.push(archivedView ? '/admin/tutors' : '/admin/tutors?view=archived'); }}>
        {archivedView ? 'Xem gia sư hoạt động' : 'Xem gia sư đã lưu trữ'}
      </Button>
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <h2 className="text-3xl font-bold tracking-tight text-foreground">Quản lý Gia Sư</h2>
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>Thêm Gia Sư Mới (Cấp tài khoản)</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddTutor} className="flex flex-col sm:flex-row gap-4">
            <Input 
              placeholder="Họ & Tên..." 
              value={name} 
              onChange={(e) => setName(e.target.value)} 
              className="max-w-xs"
              required 
            />
            <Input 
              placeholder="Email..." 
              type="email"
              value={email} 
              onChange={(e) => setEmail(e.target.value)} 
              className="max-w-xs"
              required 
            />
            <Input 
              placeholder="Số điện thoại (dùng làm mật khẩu)..." 
              type="tel"
              value={phone} 
              onChange={(e) => setPhone(e.target.value)} 
              className="max-w-xs"
              required 
            />
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Đang tạo...' : 'Tạo Tài Khoản'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Danh Sách Gia Sư</CardTitle>
        </CardHeader>
        <CardContent>
          <div>
            <Table>
              <TableHeader className="bg-secondary/50">
                <TableRow>
                  <TableHead>Tên Gia Sư</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Trạng Thái</TableHead>
                  <TableHead className="text-right">Hành động</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {initialTutors.map(t => (
                  <TableRow
                    key={t.tutor_id}
                    className="hover:bg-secondary/50 cursor-pointer transition-colors"
                    onClick={() => router.push(`/admin/tutors/${t.tutor_id}`)}
                  >
                    <TableCell className="font-medium">{t.name}</TableCell>
                    <TableCell>{t.email}</TableCell>
                    <TableCell>
                      {t.status === 'inactive' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20">{t.is_deleted ? 'Đã lưu trữ' : 'Ngừng hoạt động'}</span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">Đang hoạt động</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/admin/tutors/${t.tutor_id}`}>
                          <Button variant="outline" size="sm">Chi tiết</Button>
                        </Link>
                        <AccountRemovalActions kind="tutor" id={t.tutor_id} name={t.name} archived={t.is_deleted} onComplete={() => router.refresh()} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {initialTutors.length === 0 && (
                  <TableRow>
                      <TableCell colSpan={4} className="text-center py-4">Chưa có dữ liệu</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <div className="flex flex-col sm:flex-row justify-between items-center mt-4 pt-4 border-t gap-4">
              <span className="text-sm text-muted-foreground">
                Hiển thị {initialTutors.length} trên tổng {totalTutors} kết quả (Trang {currentPage} / {totalPages})
              </span>
              <div className="flex gap-2">
                <Button 
                  variant="outline" 
                  size="sm" 
                  disabled={currentPage === 1} 
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                >
                  Trước
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  disabled={currentPage === totalPages || totalPages === 0} 
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                >
                  Sau
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
