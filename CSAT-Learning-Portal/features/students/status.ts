export const studentStatuses = ['Đang học', 'Đã nghỉ', 'Tạm dừng', 'Hoàn thành'] as const;
export type StudentStatus = (typeof studentStatuses)[number];
export const statusColor: Record<StudentStatus, string> = {
  'Đang học': 'light-dark(#08754c, #70dfaa)',
  'Đã nghỉ': 'light-dark(#be2536, #ff959c)',
  'Tạm dừng': 'light-dark(#a34905, #ffb47e)',
  'Hoàn thành': 'light-dark(#205ac1, #9ebfff)',
};
