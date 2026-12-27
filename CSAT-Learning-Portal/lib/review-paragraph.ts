// Legacy reviews may contain the same sentence in both the summary and the prose.
export function reviewParagraph(...values: (string | null | undefined)[]) {
  let paragraph = '';
  for (const value of values) {
    const text = value?.trim();
    if (!text) continue;
    const normalized = text.replace(/[.!?…]+$/, '');
    if (
      paragraph.split(/(?<=[.!?…])\s+/).some((sentence) => sentence.replace(/[.!?…]+$/, '') === normalized) ||
      paragraph === text
    )
      continue;
    paragraph += (paragraph ? (/[.!?…]$/.test(paragraph) ? ' ' : '. ') : '') + text;
  }
  return paragraph;
}
