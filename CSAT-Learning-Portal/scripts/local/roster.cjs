function predicted(d, room, day, roster) {
  const set = new Set(
    roster ?? d.enrollments
      .filter(
        (e) =>
          e.room === room &&
          (!e.start || e.start <= day) &&
          (!e.finish || e.finish >= day) &&
          (!e.day || e.day > day),
      )
      .map((e) => e.student),
  );
  for (const j of d.jobs.filter((j) => !j.error && j.day <= day)) {
    if (
      j.payload.source === 'all' ||
      d.enrollments.some((e) => e.room === room && e.id === j.payload.source)
    )
      set.delete(j.student);
    if (j.payload.target === room) set.add(j.student);
  }
  return [...set];
}

function lessonRoster(d, lesson, day = lesson.day) {
  const rule = require('./legacy-lessons.cjs').ruleFor(lesson);
  if (rule?.fixed) return [...lesson.roster];
  const regular = predicted(d, lesson.room, day, day === lesson.day ? lesson.roster : undefined);
  return rule ? [...new Set([...regular, ...rule.students])] : regular;
}
module.exports = { predicted, lessonRoster };
