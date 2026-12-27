import { templates, selected } from './tutor-week.ts';
import { z } from 'zod';

export const AVATAR_BUCKET = 'tutor-avatars';
export const MAX_AVATAR_BYTES = 3 * 1024 * 1024;
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const options = (allowed: string[]) =>
  z.string().refine((value) => {
    const list = value ? value.split(', ') : [];
    return new Set(list).size === list.length && list.every((x) => allowed.includes(x));
  });
export const workSchema = z
  .object({
    skills: options(['C++', 'Python', 'Scratch']),
    programs: options(['Tỉnh', 'Dự tuyển', 'Quốc gia']),
    accepting: z.boolean().nullable(),
    slots: z
      .array(z.object({ weekday: z.number().int().min(0).max(6), start: clock, finish: clock }).strict())
      .max(templates.length),
  })
  .strict()
  .refine(({ slots }) =>
    slots.every((s, i) => selected(templates, s) && !selected(slots.slice(0, i), s)),
  );
export type TutorWork = z.infer<typeof workSchema>;
const version = z.number().int().nonnegative();
const work = { work: workSchema, work_revision: version };
const publication = {
  revision: version,
  school: z.string().trim().max(300),
  cohort: z.string().regex(/^$|^[12]\d{3}-[12]\d{3}$/),
  major: z.string().trim().max(200),
  university: z.string().trim().max(200),
  achievements: z.string().trim().max(4001),
  avatar_action: z.enum(['keep', 'replace', 'remove']),
};
export const profileSchema = z
  .union([
    z.object(publication).strict(),
    z.object({ ...publication, ...work }).strict(),
    z.object({ revision: version, ...work }).strict(),
  ])
  .refine((d) => !('cohort' in d) || !d.cohort || (!!d.school && d.cohort.slice(0, 4) < d.cohort.slice(5)));
export interface TutorProfile {
  tutor_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  school: string;
  cohort: string;
  major: string;
  university: string;
  achievements: string;
  busy: TutorWork['slots'];
  work: Partial<TutorWork>;
  work_revision: number;
  revision: number;
  avatar_path: string | null;
  avatar_url?: string | null;
}
export function avatarUrl(path: string | null | undefined): string | null {
  const origin = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!origin || !path || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/.test(path)) return null;
  return `${origin.replace(/\/$/, '')}/storage/v1/object/public/${AVATAR_BUCKET}/${path}`;
}
