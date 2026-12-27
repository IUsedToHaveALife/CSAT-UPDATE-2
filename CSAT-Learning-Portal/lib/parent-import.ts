import { normalizeParentPhone } from './parents';
export interface ParentSource {
  student_id: string;
  name: string;
  parent_name: string | null;
  parent_number: string | null;
}
export interface ExistingParent {
  parent_id: string;
  display_name: string;
  phone: string;
  active: boolean;
  parent_student_links: { student_id: string }[];
}
export interface ParentImportRow extends ParentSource {
  phone: string | null;
  status: 'ready' | 'existing' | 'review';
  reason: string;
}
export function previewParentImport(students: ParentSource[], parents: ExistingParent[]): ParentImportRow[] {
  const linked = new Map(
    parents.flatMap((p) => p.parent_student_links.map((link) => [link.student_id, p.parent_id] as const)),
  );
  const studentsByPhone = new Map<string, Set<string>>();
  for (const s of students) {
    const phone = normalizeParentPhone(s.parent_number || '');
    if (phone) {
      const set = studentsByPhone.get(phone) || new Set<string>();
      set.add(s.student_id);
      studentsByPhone.set(phone, set);
    }
  }
  return students.map((s) => {
    const phone = normalizeParentPhone(s.parent_number || ''),
      name = (s.parent_name || '').trim() || 'Phụ huynh',
      parent = parents.find((p) => p.phone === phone);
    if (parent?.active && linked.get(s.student_id) === parent.parent_id && parent.display_name.trim() === name)
      return { ...s, phone, status: 'existing', reason: 'Học sinh đã liên kết đúng hồ sơ.' };
    const reason = !phone
      ? 'Thiếu số điện thoại hoặc có nhiều nội dung cần đối chiếu.'
      : (studentsByPhone.get(phone)?.size || 0) > 1
        ? 'Số điện thoại xuất hiện ở nhiều học sinh. Đối chiếu và thêm từng con trong hồ sơ gia đình.'
        : parent && !parent.active
          ? 'Hồ sơ đang khóa; không tự mở lại.'
          : parent && parent.display_name.trim() !== name
            ? 'Tên khác hồ sơ đang có; cần kiểm tra.'
            : (parent || linked.has(s.student_id)) && linked.get(s.student_id) !== parent?.parent_id
              ? 'Cần xác minh liên kết trong hồ sơ gia đình.'
              : '';
    return {
      ...s,
      phone,
      status: reason ? 'review' : parent ? 'existing' : 'ready',
      reason: reason || (parent ? 'Học sinh đã liên kết đúng hồ sơ.' : 'Tạo hồ sơ và liên kết học sinh.'),
    };
  });
}
