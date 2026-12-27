import type { Student } from '@/types/database';
import type { StudentReview } from '@/lib/student-reviews';

type Named = { name: string | null };
export interface StudentDetail {
  student: Student & { parent_linked?: boolean };
  enrolledClasses: { class_id: string; status: string; tuition_fee_per_session: number | null; classes: Named & { class_id: string; status: string; tutors: Named } }[];
  attendance: { attendance_id: string; status: string; notes: string | null; tuition_fee_snapshot: number | null; sessions: { date: string; start_time: string; end_time: string; status: string; classes: Named } }[];
  payments: { payment_id: string; billing_period: string; amount: number; adjustment_amount: number; balance: number; classes: Named }[];
  reviews: (StudentReview & { created_at: string; tutors: Named; classes: Named })[];
}
