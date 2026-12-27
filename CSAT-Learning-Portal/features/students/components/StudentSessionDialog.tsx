'use client';
import {AdminAssignment} from '@/components/oj/AdminAssignment';

import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SessionReconciliation } from '@/features/attendance/SessionReconciliation';
import { date, post, type Data } from './studentModel';

type Lesson = {
  start: string;
  finish: string;
  active: boolean;
  charge: boolean;
  locked: boolean;
  over: boolean;
  content: string | null;
};

export function StudentSessionDialog({
  entry,
  name,
  onClose,
}: {
  entry: Data['attendance'][number];
  name: string;
  onClose: () => void;
}) {
  const { room, session } = entry;
  const [lesson, setLesson] = useState<Lesson>();
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab,setTab]=useState('attendance');
  const [contest, showContest] = useState(false);

  useEffect(() => {
    let live = true;
    post<Lesson>({ op: 'session', room, sid: session }, 'teaching')
      .then((data) => {
        if (!live) return;
        setLesson(data);
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [room, session]);


  const title =
    date(entry.day) + (lesson ? ' · ' + lesson.start.slice(0, 5) + '–' + lesson.finish.slice(0, 5) : '');
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-4xl">
        <DialogHeader className="pr-8">
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>{title}</DialogDescription>
        </DialogHeader>
        {!lesson ? (
          <p role="status">{error || 'Đang tải buổi học…'}</p>
        ) : (
          <Tabs
            value={tab}
            className="min-h-0 min-w-0"
            onValueChange={(value) => {
              if(busy)return;
              setTab(value);
              if (value === 'contest') showContest(true);
            }}
          >
            <TabsList className={`grid w-full shrink-0 grid-cols-2 ${busy?"pointer-events-none":""}`}>
              <TabsTrigger value="attendance">Điểm danh</TabsTrigger>
              <TabsTrigger value="contest">Contest</TabsTrigger>
            </TabsList>
            <TabsContent keepMounted value="attendance" className="min-h-0 overflow-y-auto p-1">
              {lesson.locked || !lesson.over ? (
                <div className="space-y-2">
                  <p>{lesson.locked ? 'Buổi đã chốt sổ. Điều chỉnh tại Kế toán.' : 'Buổi học chưa kết thúc.'}</p>
                  <p>
                    {entry.status === 'attended' ? 'Có mặt' : 'Vắng'} · {entry.notes}
                  </p>
                </div>
              ) : (
                <SessionReconciliation
                  embedded
                  classId={room}
                  sessionId={session}
                  chargeUnexcused={lesson.charge}
                  lesson={{ title, active: lesson.active }}
                  onBusy={setBusy}
                  onSaved={onClose}
                />
              )}
            </TabsContent>
            <TabsContent keepMounted value="contest" className="min-h-0 overflow-y-auto px-1 pb-1">
              {contest && <AdminAssignment title="Giao bài cho buổi học" room={room} session={session} onBusy={setBusy}/>}
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
