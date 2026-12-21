import { authorize, databaseError, json } from '@/lib/review-access';
import { z } from 'zod';
import { isSameOrigin } from '@/lib/parents';
import { saveReviewSchema, scopeSchema, snapshotReviewTags, validReviewScope } from '@/lib/student-reviews';

const querySchema = scopeSchema.extend({
  class_id: z.string().uuid(), student_id: z.string().uuid(),
  month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/).optional(),
}).refine(query => validReviewScope(query, query.month));
const reviewColumns = 'review_id,student_id,tutor_id,class_id,month_year,review_period,period_start,session_id,summary_done,summary_blocker,summary_next,general_assessment,learning_attitude,logical_thinking,review_context,review_tags,review_status,created_at,updated_at';
export async function GET(request: Request) {
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return json({ error: 'Lớp hoặc học sinh không hợp lệ.' }, 400);
  try {
    const access = await authorize(parsed.data.class_id, parsed.data.student_id);
    if (access.response) return access.response;
    const { data: reviews, error } = await access.supabase.from('student_reviews').select(reviewColumns)
      .eq('class_id', parsed.data.class_id).eq('student_id', parsed.data.student_id)
      .order('updated_at', { ascending: false }).limit(30);
    if (error) return databaseError(error);
    let selected = null;
    if (parsed.data.month) {
      const query = access.supabase.from('student_reviews').select(reviewColumns)
        .eq('class_id', parsed.data.class_id).eq('student_id', parsed.data.student_id)
        .eq('month_year', parsed.data.month).eq('review_period', parsed.data.review_period);
      if (parsed.data.period_start) query.eq('period_start', parsed.data.period_start);
      if (parsed.data.session_id) query.eq('session_id', parsed.data.session_id);
      const result = await query.maybeSingle();
      if (result.error) return databaseError(result.error);
      selected = result.data;
    }
    return json({ student: access.student, class: access.classInfo, tutorId: access.tutor.tutor_id, reviews: selected ? [selected, ...(reviews || []).filter(r => r.review_id !== selected.review_id)] : reviews || [] });
  } catch { return json({ error: 'Không tải được thông tin nhận xét. Vui lòng thử lại.' }, 500); }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return json({ error: 'Yêu cầu không hợp lệ.' }, 403);
  let body: unknown;
  try { body = await request.json(); } catch { return json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400); }
  const parsed = saveReviewSchema.safeParse(body);
  if (!parsed.success) return json({ error: parsed.error.issues[0].message, issues: parsed.error.issues.map(issue => ({ path: issue.path, message: issue.message })) }, 400);
  try {
    const review = parsed.data;
    const access = await authorize(review.class_id, review.student_id);
    if (access.response) return access.response;
    // User-scoped client: the database repeats ownership and enrollment checks in this transaction.
    const { data, error } = await access.supabase.rpc('save_student_review', {
      p_review_id: review.review_id, p_student_id: review.student_id, p_class_id: review.class_id,
      p_expected_updated_at: review.expected_updated_at, p_month_year: review.month_year,
      p_context: review.review_context, p_general: review.general_assessment,
      p_attitude: review.learning_attitude, p_logical: review.logical_thinking,
      p_status: review.review_status, p_tags: snapshotReviewTags(review.tags),
      p_review_period: review.review_period, p_period_start: review.period_start, p_session_id: review.session_id,
      p_summary_done: review.summary_done, p_summary_blocker: review.summary_blocker, p_summary_next: review.summary_next,
    });
    if (error) return databaseError(error);
    return json({ review: data });
  } catch { return json({ error: 'Chưa lưu được nhận xét. Nội dung đang nhập được giữ nguyên.' }, 500); }
}
