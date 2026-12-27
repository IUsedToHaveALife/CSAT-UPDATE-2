const { test } = require('node:test');
const assert = require('node:assert/strict');
const { stats, plus, text } = require('../../features/classes/components/teachingModel.ts');
const { weekLabel } = require('../../lib/class-week.ts');

test('Lịch tuần độc lập với buổi đã hủy, đã dạy và các mốc sắp kết thúc', () => {
  const day = '2026-12-27';
  const fixedWeek = [{ dayOfWeek: 2, start_time: '19:00', end_time: '20:30' }];
  const room = { id: 'a', status: 'active', fixedWeek };
  for (const n of [0, 1, 2, 3]) {
    for (const days of [13, 14, 15]) {
      const data = { day, list: [], enrollments: [], sessions: [
        ...Array.from({ length: n }, () => ({ room: 'a', status: 'scheduled', over: false })),
        { room: 'a', status: 'cancelled', missing: true },
        { room: 'a', status: 'completed' },
        { room: 'b', status: 'scheduled', missing: true },
      ] };
      const row = stats(data, { ...room, finish: plus(day, days) });
      assert.equal(row.soon, n <= 2 || days <= 14);
      assert.equal(row.flags.includes('Chưa có lịch tiếp theo'), n === 0);
      assert.equal(row.flags.includes('Thiếu điểm danh'), false);
      assert.equal(row.live.length, n + 1);
      assert.equal(row.done.length, 1);
      assert.equal(weekLabel(row.c.fixedWeek), 'Thứ 3 · 19:00–20:30');
      assert.equal(stats(data, { ...room, status: 'archived' }).soon, false);
    }
  }
  assert.equal(weekLabel(null), 'Chưa thiết lập');
  assert.equal(weekLabel([]), 'Lớp không có lịch cố định');
  assert.equal(text('Đức Anh'), 'duc anh');
});
