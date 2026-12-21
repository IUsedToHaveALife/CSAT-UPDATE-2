import { getReviewTag, REVIEW_LEVELS, tagReadiness, type ReviewTagInput } from '@/lib/student-reviews';

interface LocalSession {
  prompt: (text: string, options: { signal: AbortSignal }) => Promise<string>;
  destroy: () => void;
}
interface LocalModel {
  availability: () => Promise<string>;
  create: (options: { signal: AbortSignal }) => Promise<LocalSession>;
}

// Only approved catalog values can reach the model. Never interpolate free text,
// evidence, IDs, names, or the class/student records into the prompt.
export function reviewFacts(tags: ReviewTagInput[]) {
  return tags.flatMap(tag => {
    const item = getReviewTag(tag.tag_id);
    const level = REVIEW_LEVELS.find(level => level.id === tag.level);
    if (!item || tagReadiness(tag).length || !level || !['knowledge','skill'].includes(item.group)) return [];
    return [item.label + ' — ' + level.label];
  });
}

export async function suggestLocalReview(tags: ReviewTagInput[], model?: LocalModel) {
  const facts = reviewFacts(tags);
  if (!facts.length) return null;
  const fallback = { ai: false, text: facts.join('. ') + '.' };
  if (!model) return fallback;
  let session: LocalSession | undefined;
  try {
    // Do not initiate downloads. The model must already be available on device.
    if (await model.availability() !== 'available') return fallback;
    const signal = AbortSignal.timeout(15000);
    session = await model.create({ signal });
    const response = await session.prompt([
      'Viết một đoạn nhận xét ngắn bằng tiếng Việt cho phụ huynh, gọi học sinh là con.',
      'Chỉ diễn đạt lại các mức đã được gia sư xác nhận. Giữ nguyên mức hỗ trợ.',
      'Không nêu tên, điểm số, thông tin cá nhân hay suy diễn thêm. Chỉ trả về đoạn văn.',
      ...facts,
    ].join('\n'), { signal });
    const text = response.trim();
    if (!text || text.length > 1000 || /https?:|@|\d{5,}/i.test(text)) return fallback;
    return { ai: true, text };
  } catch {
    return fallback;
  } finally {
    session?.destroy();
  }
}

export function browserModel() {
  return (window as Window & { LanguageModel?: LocalModel }).LanguageModel;
}
