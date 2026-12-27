import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessError, businessSession } from '@/lib/business-api';

const schema = z.object({
  room: z.uuid(), requestId: z.uuid(),
  revision: z.number().int().nonnegative().optional(),
  slots: z.array(z.object({
    dayOfWeek: z.number().int().min(0).max(6),
    start_time: z.string().length(5), end_time: z.string().length(5),
  }).strict()).max(21).optional(),
}).strict();

export async function POST(request: Request) {
  const session = await businessSession('staff', request);
  if (session.response) return session.response;
  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success || (body.data.revision === undefined) !== (body.data.slots === undefined))
    return NextResponse.json({error: 'Lịch không hợp lệ.'}, {status: 422});
  const {room, revision, slots} = body.data;
  const {data,error} = await session.supabase.rpc('class_week', {
    p_room: room, p_revision: revision ?? null, p_slots: slots ?? null,
  });
  return error ? businessError(error) : NextResponse.json(data);
}
