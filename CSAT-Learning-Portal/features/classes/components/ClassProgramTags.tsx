'use client';
import {CLASS_TYPES,classProgramOptions,programFilters} from '@/lib/class-programs';

export function ClassProgramFields({kind,code,onKind,onCode,disabled,filter=false}:{
  kind:string;code:string;onKind:(value:string)=>void;onCode:(value:string)=>void;disabled?:boolean;filter?:boolean;
}){
 const style='mt-1 block min-h-11 w-full rounded-lg border border-input bg-background p-2';
 return <fieldset disabled={disabled} className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">
  <label>Loại lớp<select required={!filter} className={style} value={kind} onChange={e=>onKind(e.target.value)}>
   <option value="">{filter?'Tất cả':'Chọn loại lớp'}</option>
   {CLASS_TYPES.map(x=><option key={x}>{x}</option>)}
  </select></label>
  <label>Chương trình học<select required={!filter} className={style} value={code} onChange={e=>onCode(e.target.value)}>
   <option value="">{filter?'Tất cả':'Chọn chương trình'}</option>
   {(filter?programFilters:classProgramOptions).map(p=><option key={p.value} value={p.value}>{p.label}</option>)}
  </select></label>
 </fieldset>;
}
