import {createClient} from '@/lib/supabase/client';

export type Course = {
 id:string|null; type:string|null; code:string|null; revision:number; started:string|null;
 topics:string[]|null; defaults:string[]|null; count:number|null;
 history:{stats?:{percent:number|null};code:string;started:string;closed:string;taught:string[];topics:string[];sessions:number;reviews:number}[];
};
export async function classCourse<T=Course>(classId:string,action='read',input:Record<string,unknown>={}){
 const {data,error}=await createClient().rpc('class_course',{p_class:classId,p_input:{action,...input}});
 if(error||!data)throw Error(error?.message||'Chưa tải được khóa học. Hãy tải lại trang.');
 return data as T;
}
