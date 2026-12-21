'use server';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
type ActionResult = { success: true; data: null } | { success: false; error: string };

export async function updateClassStatus(classId: string, status: 'active' | 'inactive' | 'archived'): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc('manage_class', {
      p_action: 'set_status',
      p_class_id: classId,
      p_data: { status },
      p_request_id: crypto.randomUUID(),
    });
    if (error) throw error;
    revalidatePath('/admin/classes');
    revalidatePath('/admin/classes/' + classId);
    return { success: true, data: null };
  } catch (error) { return { success: false, error: (error as Error).message }; }
}
