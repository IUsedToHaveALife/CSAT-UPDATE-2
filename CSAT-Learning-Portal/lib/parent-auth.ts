import 'server-only';
import { redirect } from 'next/navigation';
import { portalRole, portalHome } from '@/lib/auth-routing';
import { createClient } from '@/lib/supabase/server';
export async function parentSession() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  if (portalRole(user) !== 'parent') redirect(portalHome(portalRole(user)));
  const result = await supabase.rpc('parent_access');
  if (result.error) throw new Error('Không đọc được quyền phụ huynh.');
  const access = result.data as { state: 'active' | 'unlinked' | 'blocked'; student_id?: string; children?: {student_id:string;name:string}[]; parent_id?: string; revision?: number; contact_revision?: number };
  return { supabase, user, access };
}

export function familyRevision(a:NonNullable<Awaited<ReturnType<typeof parentSession>>>['access']){
  return {id:a.parent_id,contact:a.contact_revision,identity:a.revision,
    ids:a.children?.map(c=>c.student_id)??(a.student_id?[a.student_id]:[])};
}
