const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  loadTutor,
  tutorWeek,
  tutorTab,
  tutorEvents,
  pupilInClasses,
} = require('../../features/classes/components/teachingModel.ts');

test('Mục gia sư giữ liên kết cũ và có trang mặc định', () => {
  for (const key of ['account', 'expertise', 'profile']) assert.equal(tutorTab(key), 'profile');
  for (const key of ['classes', 'students', 'schedule', 'quality', 'pay', 'history'])
    assert.equal(tutorTab(key), key);
  for (const key of ['invalid', 'toString', '__proto__', '']) assert.equal(tutorTab(key), 'overview');
});

test('Bàn giao lớp, đổi tên và trùng tên không làm lẫn nhật ký', () => {
  const transfer = {
    room: 'a',
    tutor: 'new',
    kind: 'Đổi gia sư phụ trách',
    detail: { old: 'An', date: '2026-12-23' },
  };
  const event = { ...transfer, detail: { ...transfer.detail, oldTutorId: 'first' } };
  const d = {
    events: [event, transfer],
    terms: [
      { room: 'a', tutor: 'new', day: '2026-12-23' },
      { room: 'a', tutor: 'first', day: '2026-11-01' },
    ],
  };
  assert.deepEqual(tutorEvents(d, 'first'), [event, transfer]);
  assert.deepEqual(tutorEvents(d, 'new'), [event, transfer]);
  assert.deepEqual(tutorEvents(d, 'other'), []);
  d.terms.unshift({ ...d.terms[0] });
  assert.deepEqual(tutorEvents(d, 'first'), [event]);
});

test('Giờ tuần, học sinh nhiều lớp, việc còn thiếu sau bàn giao và phạm vi nhận xét', () => {
  const t = { id: 'one' };
  const p = { id: 'p' };
  const s = {
    room: 'former',
    tutor: t.id,
    status: 'completed',
    day: '2026-12-21',
    start: '18:00',
    finish: '19:30',
    over: true,
    missing: true,
    groups: [],
  };
  const d = {
    day: '2026-12-24',
    list: [p],
    classes: ['a', 'b', 'former'].map((id) => ({
      id,
      lead: id === 'former' ? 'two' : 'one',
      status: 'active',
    })),
    enrollments: ['a', 'b', 'former'].map((room) => ({ room, student: p.id })),
    attendance: ['a', 'former'].map((room) => ({ room, student: p.id, day: s.day, status: 'absent' })),
    reviews: [
      { room: 'former', student: p.id, day: s.day, status: 'published' },
      { room: 'a', student: p.id, day: s.day, status: 'draft' },
    ],
    sessions: [s, { ...s, status: 'cancelled' }, { ...s, day: '2026-12-28', over: false, finish: '19:00' }],
  };
  const r = loadTutor(d, t, d.day);
  assert.equal(r.hours, 1.5);
  assert.equal(tutorWeek(r.all, '2026-12-31').hours, 1);
  assert.deepEqual(r.pupils, [p]);
  assert.deepEqual(r.missing, [s]);
  assert.deepEqual(r.tasks, [s]);
  assert.equal(r.pending, 3);
  const row = pupilInClasses(d, r.rooms, p);
  assert.equal(row.absences, 1);
  assert.equal(row.review, undefined);
  d.reviews.push({ room: 'b', student: p.id, day: s.day, status: 'published' });
  assert.equal(loadTutor(d, t, d.day).pending, 2);
  assert.equal(pupilInClasses(d, r.rooms, p).review.room, 'b');
});
