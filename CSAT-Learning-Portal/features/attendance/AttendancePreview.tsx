import type { AttendanceStudent, buildAttendancePayload } from './form';

export function AttendancePreview({marks,students}:{
  marks:ReturnType<typeof buildAttendancePayload>;
  students:AttendanceStudent[];
}){
  return <>
      {marks.map(m=><div key={m.student_id} className="border-t pt-2 text-sm break-words">
        <b>{students.find(r=>r.student_id===m.student_id)?.name}</b> · {m.status==='attended'?'Có mặt':
          m.absence_reason==='excused'?'Vắng có phép':m.absence_reason==='unexcused'?'Vắng không phép':'Vắng chưa rõ lý do'}
        {m.notes && <p className="whitespace-pre-wrap text-muted-foreground">{m.notes}</p>}
      </div>)}
  </>;
}
