import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatVND } from '@/lib/format';
import type { Session } from '@/types/database';

type Props = {
  classId: string;
  sessions: Session[];
  counts?: Map<string, number>;
  busy: boolean;
  open: (mode: 'cancel' | 'bulk', button: HTMLElement, session: Session) => void;
};

export function TutorSessionList({ classId, sessions, counts, busy, open }: Props) {
  const router = useRouter();
  const link = 'inline-flex min-h-11 items-center text-sm underline';
  return <Card>
    <CardHeader><CardTitle>Lịch Sử Buổi Học</CardTitle></CardHeader>
    <CardContent>
      <Table className="max-md:block">
        <TableHeader className="max-md:sr-only"><TableRow>
          <TableHead>Ngày</TableHead><TableHead>Thời Gian</TableHead>
          <TableHead>Phí trung tâm/buổi</TableHead><TableHead>Trạng Thái</TableHead>
          <TableHead className="text-right">Thao tác</TableHead>
        </TableRow></TableHeader>
        <TableBody className="max-md:block">
          {sessions.map(s => {
            const href = `/tutor/classes/${classId}/session/${s.session_id}?section=`;
            const count = counts?.get(s.session_id);
            return <TableRow key={s.session_id} className="max-md:grid max-md:grid-cols-2 max-md:py-2">
              <TableCell className="max-md:px-0">
                <time dateTime={s.date}>{s.date}</time>
                {s.planned_content && <p className="max-w-64 whitespace-normal text-xs text-muted-foreground [overflow-wrap:anywhere]">{s.planned_content}</p>}
              </TableCell>
              <TableCell className="max-md:px-0 max-md:text-right">{s.start_time.slice(0,5)} - {s.end_time.slice(0,5)}</TableCell>
              <TableCell className="text-xs text-muted-foreground max-md:px-0 max-md:whitespace-normal">
                <span className="block md:hidden">Phí trung tâm/buổi</span>
                {s.csat_fee_snapshot != null ? formatVND(s.csat_fee_snapshot) : '—'}
              </TableCell>
              <TableCell className="max-md:px-0 max-md:text-right">
                {s.status === 'completed' ? <span className="font-medium text-green-500">Đã dạy</span>
                  : s.status === 'cancelled' ? <span className="block max-w-56 whitespace-normal text-destructive [overflow-wrap:anywhere]">Đã hủy
                    {s.cancellation_reason && <span className="block text-xs">{s.cancellation_reason}</span>}</span>
                  : <span className="font-medium text-blue-500">Sắp tới</span>}
                {s.billing_period && <span className="block text-xs">Đã chốt sổ</span>}
              </TableCell>
              <TableCell className="max-md:col-span-2 max-md:px-0">
                {s.status !== 'cancelled' && <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="outline" size="sm" />} disabled={busy} aria-label={'Thao tác buổi học '+s.date}>Thao tác</DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => { router.push(href+'attendance'); }}>Điểm danh</DropdownMenuItem>
                    {process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1' && <DropdownMenuItem onClick={() => { router.push(href+'oj'); }}>CSATOJ{count ? ' · '+count : ''}</DropdownMenuItem>}
                    {s.status === 'scheduled' && !s.billing_period && <>
                      <DropdownMenuItem disabled={busy} onClick={e=>open('bulk',e.currentTarget,s)}>Cập nhật loạt</DropdownMenuItem>
                      <DropdownMenuItem disabled={busy} variant="destructive" onClick={e=>open('cancel',e.currentTarget,s)}>Hủy lẻ</DropdownMenuItem>
                    </>}
                  </DropdownMenuContent>
                </DropdownMenu>}
              </TableCell>
            </TableRow>;
          })}
          {!sessions.length && <TableRow><TableCell colSpan={5} className="py-4 text-center text-muted-foreground">Chưa có buổi học nào</TableCell></TableRow>}
        </TableBody>
      </Table>
    </CardContent>
  </Card>;
}
