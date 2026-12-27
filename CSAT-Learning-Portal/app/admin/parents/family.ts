import { normalizeParentPhone, type ParentStudent } from '@/lib/parents';

export interface Account {
  link_details?: {
    email: string | null;
    accounts: Record<string, { username: string; profile_id: number; state: string }> | null;
  };
  revision: number;
  parent_identity_links: { auth_uid: string; state: string; revision: number } | null;
  parent_id: string;
  display_name: string;
  phone: string;
  contact_link?: string | null;
  active: boolean;
  parent_student_links: Array<{ student_id: string; students: StudentInfo | null }>;
}
type StudentInfo = {
  parent_name?: string | null;
  parent_link?: string | null;
  name: string;
  date_of_birth?: string | null;
  class_students?: { status: string; classes: { name: string; status: string } | null }[];
};
export type Student = ParentStudent &
  StudentInfo & {
    parent_number?: string | null;
    parent_student_links?: { parent_id: string } | { parent_id: string }[] | null;
  };
export function studentInfo(child: StudentInfo) {
  const classes = child.class_students
    ?.filter((c) => c.status === 'active' && c.classes?.status === 'active')
    .map((c) => c.classes?.name);
  return [child.date_of_birth?.split('-').reverse().join('/'), classes?.join(', ')].filter(Boolean).join(' · ');
}
export function describe(child: StudentInfo) {
  return [child.name, studentInfo(child)].filter(Boolean).join(' · ');
}
export function ownerId(child: Student) {
  const links = child.parent_student_links;
  const owner = Array.isArray(links) ? links[0] : links;
  return owner?.parent_id;
}

export function childrenOf(account?: Account): Student[] {
  return (
    account?.parent_student_links.map((link) => ({
      ...link.students,
      student_id: link.student_id,
      name: link.students?.name || 'Học sinh không còn hiển thị',
    })) ?? []
  );
}

export async function readDirectory(params: Record<string, string>, signal?: AbortSignal) {
  const res = await fetch('/api/admin/parents?' + new URLSearchParams(params), { signal, cache: 'no-store' });
  if (!res.headers.get('content-type')?.includes('application/json'))
    throw Error('Kiểm tra kết nối và phiên đăng nhập.');
  const data = await res.json();
  if (!res.ok) throw Error(data.error || 'Không tải được dữ liệu.');
  return data as { parents: Account[]; total: number; students: Student[] };
}

export async function findAccount(view: 'phone' | 'account', value: string) {
  const q = view === 'phone' ? normalizeParentPhone(value) : value;
  if (!q) throw Error('Nhập đúng số di động Việt Nam.');
  const { parents, total } = await readDirectory({ view, q });
  if (!parents.length && !total && view === 'phone') return;
  if (total !== 1 || parents.length !== 1 || (view === 'phone' ? parents[0].phone : parents[0].parent_id) !== q)
    throw Error('Không xác định được hồ sơ. Hãy tải lại để kiểm tra.');
  return parents[0];
}
