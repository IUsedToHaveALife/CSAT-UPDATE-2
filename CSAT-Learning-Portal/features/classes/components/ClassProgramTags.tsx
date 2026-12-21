'use client';

import { CLASS_TAGS, CLASS_PROGRAMS, canSelectClassTag, type ClassTag } from '@/lib/class-programs';

export function ClassProgramTags({ value, onChange, mode = 'create', disabled = false }: {
  value: ClassTag[];
  onChange: (tags: ClassTag[]) => void;
  mode?: 'create' | 'search';
  disabled?: boolean;
}) {
  return <fieldset className="min-w-0 space-y-2" disabled={disabled}>
    <legend className="mb-2 text-sm font-medium">{mode === 'search' ? 'Lọc theo tag loại lớp' : 'Loại lớp'}</legend>
    <div className="flex flex-wrap gap-2">
      {CLASS_TAGS.map(tag => {
        const selected = value.includes(tag);
        const unavailable = !canSelectClassTag(value, tag);
        return <button key={tag} type="button" role="checkbox" aria-checked={selected}
          aria-label={CLASS_PROGRAMS[tag].label} disabled={disabled || unavailable}
          title={unavailable ? 'Bỏ các tag đang chọn để chọn loại lớp này.' : CLASS_PROGRAMS[tag].label}
          onClick={() => onChange(CLASS_TAGS.filter(t => t === tag ? !selected : value.includes(t)))}
          className={'min-h-11 min-w-11 rounded-full border px-4 py-2 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-35 ' + (selected ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background text-foreground hover:bg-secondary')}>
          {tag}
        </button>;
      })}
      {mode === 'search' && value.length > 0 && <button type="button" onClick={() => onChange([])} className="min-h-11 px-2 text-sm underline">Bỏ lọc loại lớp</button>}
    </div>
    <p className="text-xs leading-5 text-muted-foreground">{mode === 'search' ? 'Lọc lớp có bất kỳ tag đã chọn.' : 'Có thể gộp A, B, C. E và K chọn riêng.'}</p>
  </fieldset>;
}
