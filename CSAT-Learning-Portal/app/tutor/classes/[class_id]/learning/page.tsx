import { redirect } from 'next/navigation';

export default async function FormerLearningPage({ params }: { params: Promise<{ class_id: string }> }) {
  const { class_id } = await params;
  redirect('/tutor/classes/' + encodeURIComponent(class_id));
}
