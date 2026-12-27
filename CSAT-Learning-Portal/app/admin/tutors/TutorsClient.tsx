'use client';
import { CreateTutorAccount } from '@/features/tutors/CreateTutorAccount';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AccountRemovalActions, AccountRemovalRecovery } from '@/components/admin/AccountRemovalActions';

export interface TutorsClientProps {
  initialTutors: any[];
  totalTutors: number;
  totalPages: number;
  currentPage: number;
}

export function TutorsClient({
  initialTutors,
  totalTutors,
  totalPages,
  currentPage: initialPage,
}: TutorsClientProps) {
  const router = useRouter();
  const [currentPage, setCurrentPage] = useState(initialPage);

  // Đồng bộ props với state khi data thay đổi (server re-render)
  useEffect(() => {
    setCurrentPage(initialPage);
  }, [initialTutors, initialPage]);

  // Cập nhật URL parameters khi chuyển trang
  useEffect(() => {
    const params = new URLSearchParams();
    if (currentPage > 1) params.set('page', currentPage.toString());
    router.replace(`/admin/tutors?${params.toString()}`, { scroll: false });
  }, [currentPage, router]);

  return (
    <div className="space-y-6">
      <AccountRemovalRecovery kind="tutor" onComplete={() => router.refresh()} />
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <h2 className="text-3xl font-bold tracking-tight text-foreground">Quản lý Gia Sư</h2>{' '}
      </div>

      <CreateTutorAccount onComplete={() => router.refresh()} />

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
                {initialTutors.map((t) => (
                  <TableRow
                    key={t.tutor_id}
                    className="hover:bg-secondary/50 cursor-pointer transition-colors"
                    onClick={() => router.push(`/admin/tutors/${t.tutor_id}`)}
                  >
                    <TableCell className="font-medium">{t.name}</TableCell>
                    <TableCell>{t.email}</TableCell>
                    <TableCell>
                      {t.status === 'inactive' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20">
                          Ngừng hoạt động
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                          Đang hoạt động
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/admin/tutors/${t.tutor_id}`}>
                          <Button variant="outline" size="sm">
                            Chi tiết
                          </Button>
                        </Link>
                        <AccountRemovalActions
                          kind="tutor"
                          id={t.tutor_id}
                          name={t.name}
                          onComplete={() => router.refresh()}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {initialTutors.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-4">
                      Chưa có dữ liệu
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <div className="flex flex-col sm:flex-row justify-between items-center mt-4 pt-4 border-t gap-4">
              <span className="text-sm text-muted-foreground">
                Hiển thị {initialTutors.length} trên tổng {totalTutors} kết quả (Trang {currentPage} /{' '}
                {totalPages})
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                >
                  Trước
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === totalPages || totalPages === 0}
                  onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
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
