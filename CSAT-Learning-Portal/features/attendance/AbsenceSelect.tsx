import type { AbsenceReason } from './form';

type Props = { name: string; value?: AbsenceReason; charge?: boolean; onChange: (value: AbsenceReason) => void };
export function AbsenceSelect({ name, value, charge, onChange }: Props) {
  return <label className="flex flex-col gap-1 text-sm">
    <span>Lý do vắng <span className="sr-only">của {name}</span></span>
    <select className="rounded-md border bg-background p-2" value={value ?? 'unknown'}
      onChange={event => onChange(event.target.value as AbsenceReason)}>
      <option value="unknown">Chưa rõ</option>
      <option value="excused">Có phép</option>
      <option value="unexcused">Không phép</option>
    </select>
    <span className="text-xs text-muted-foreground">{charge && value === 'unexcused' ? 'Tính học phí' : 'Không tính học phí'}</span>
  </label>;
}
