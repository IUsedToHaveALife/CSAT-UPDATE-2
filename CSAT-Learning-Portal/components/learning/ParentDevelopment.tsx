import { classProgramLabel } from '@/lib/class-programs';
import type { ParentLearningData } from '@/lib/parent-learning';

const directions = {
  basic: {
    name: 'Chương trình Cơ bản',
    milestones: [
      {
        label: 'Định hướng hiện tại',
        title: 'HSG Tỉnh lớp 9',
        content: 'Con học cách viết chương trình C++ từ ý tưởng giải bài, sau đó luyện vét cạn, thống kê, số học, sắp xếp, tìm kiếm và xử lý xâu.',
        next: 'Trọng tâm rèn luyện: đọc đúng yêu cầu, chọn cách giải phù hợp, tự kiểm tra kết quả và giải thích được ý tưởng.',
      },
      {
        label: 'Hướng phát triển tiếp theo',
        title: 'Chuyên Tin',
        content: 'Con luyện đề chuyên Tin, tập phân tích đề và kiểm tra các trường hợp dễ bỏ sót.',
        next: 'Gia sư đối chiếu bài làm và mục tiêu trường chuyên để chọn nội dung ôn luyện, củng cố phần còn thiếu trước khi tăng độ khó.',
      },
    ],
  },
  advanced: {
    name: 'Chương trình Nâng cao',
    milestones: [
      {
        label: 'Định hướng hiện tại',
        title: 'HSG Tỉnh cấp THPT',
        content: 'Chương trình C kết nối kỹ thuật trên mảng, cấu trúc dữ liệu, đệ quy, chia để trị, quay lui, tham lam, tìm kiếm trên đáp án, băm và quy hoạch động. Con luyện chọn thuật toán theo đặc điểm bài toán và giới hạn dữ liệu.',
        next: 'Trọng tâm rèn luyện: so sánh các cách giải, giải thích tính đúng đắn, đánh giá độ phức tạp và cải thiện chương trình từ kết quả kiểm thử.',
      },
      {
        label: 'Hướng học tiếp',
        title: 'HSG Quốc gia',
        content: 'Từ nền tảng Nâng cao, hướng tới việc phân tích bài toán sâu hơn, phối hợp nhiều kỹ thuật và rèn khả năng tự tìm lời giải. Gia sư cùng học sinh xem lại bài làm để xác định kiến thức cần củng cố và chuyên đề cần học tiếp.',
        next: 'Chương trình HSG Quốc gia sẽ được bổ sung và công bố riêng sau khi trung tâm duyệt. Chương trình C hiện tại là nền tảng để phát triển tiếp.',
      },
    ],
  },
} as const;

export function ParentDevelopment({ plans, entries }: { plans: ParentLearningData['plans']; entries?: ParentLearningData['directions'] }) {
  if (entries) return <section id="development" className="parent-card" aria-labelledby="development-heading">
    <h2 id="development-heading" className="parent-section-title parent-section-title--mint">Định hướng của lớp</h2>
    {entries.map(item => <div className="parent-development-program [overflow-wrap:anywhere]" key={item.code}>
      <h3>{classProgramLabel(item.code)}</h3>
      <p className="parent-development-classes">{item.classes.join(' · ')}</p>
      <p className="whitespace-pre-wrap leading-7">{item.description}</p>
    </div>)}
  </section>;
  // Only published class plans reach this view; never infer a goal from a class name or a student's grade.
  const groups = (['basic', 'advanced'] as const).map(program => ({
    program,
    classes: plans.filter(plan => plan.kind === 'class' && plan.body.program === program),
  })).filter(group => group.classes.length > 0);

  return <section id="development" className="parent-card" aria-labelledby="development-heading">
    <h2 id="development-heading" className="parent-section-title parent-section-title--mint">Định hướng của lớp</h2>
    <p className="parent-development-intro">Đây là mục tiêu chung của lớp.</p>
    {groups.map(({ program, classes }) => <div className="parent-development-program" key={program}>
      <h3>{directions[program].name}</h3>
      <p className="parent-development-classes">{classes.map(plan => plan.class_name).join(' · ')}</p>
      <ol className="parent-development-path">
        {directions[program].milestones.map(milestone => <li key={milestone.title}>
          <p className="parent-development-label">{milestone.label}</p>
          <h4>{milestone.title}</h4>
          <p>{milestone.content}</p>
          <p className="parent-development-next">{milestone.next}</p>
        </li>)}
      </ol>
    </div>)}
    {!groups.length && <p className="text-sm leading-7 text-muted-foreground">Gia sư và gia đình sẽ cùng xác nhận hướng phát triển sau khi chương trình lớp được công bố. Với lớp luyện thi tùy chỉnh, định hướng được trao đổi theo mục tiêu cụ thể.</p>}
  </section>;
}
