export function verifiedOJProfile(
  student: { profile: number; pending?: boolean; issue?: string } | undefined,
  judge: { users: number[] } | null | undefined,
) {
  if (!student?.profile || student.pending || student.issue) return null;
  return judge?.users.includes(student.profile) ? student.profile : null;
}
