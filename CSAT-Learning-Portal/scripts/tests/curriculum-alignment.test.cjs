const { test } = require('node:test');
const assert = require('node:assert/strict');
const curricula = require('../../lib/learning-curriculum-20260922.json');
const roadmap = require('../../public/self-study/roadmap.d09f0efd29b0.json');
const { composedCurriculumPreview, effectiveStages } = require('../../lib/curriculum.ts');
const { classProgramOptions, classKind, classProgramLabel, CLASS_TYPES } = require('../../lib/class-programs.ts');

test('A/B/C curricula cover the approved roadmap identities; C includes every D topic', () => {
  for (const [part, count, stages] of [['A', 9, 3], ['B', 15, 4], ['C', 19, 6]]) {
    const expected = roadmap.nodes.filter(n => n.rank === part).map(n => n.id).sort();
    const selected = curricula.flatMap(t => t.stages).filter(s => s.part === (part === 'C' ? 'CD' : part));
    const codes = selected.flatMap(s => s.lessons.map(l => l.code));
    assert.equal(selected.length, stages);
    assert.equal(codes.length, count);
    assert.deepEqual([...codes].sort(), expected);
    assert.equal(new Set(codes).size, count);
  }
});

test('class type remains independent and old program labels stay readable',()=>{
 assert.deepEqual(CLASS_TYPES,['Thông thường','Chủ lực','Kèm riêng']);
 assert.equal(classKind('Kèm riêng','BC'),'Kèm riêng');
 assert.equal(classKind('Lớp E','E'),'Chủ lực');
 for(const code of ['A','AB','ABC','PREVOI','E','K'])assert.ok(classProgramLabel(code));
 assert.equal(classProgramLabel('constructor'),'');
});

test('every selectable combined class previews whole V2 sources in order, without changing templates', () => {
  assert.deepEqual(classProgramOptions.map(o => o.value), ['A1','A2','B','C','A1B','A2B','BC']);
  const templates = curricula.map((t, i) => ({ ...t, version: 2, template_id: String(i) }));
  const before = structuredClone(templates);
  for (const [code, count] of [['AB', 24], ['AC', 28], ['BC', 34], ['ABC', 43]]) {
    const parts = [...code];
    const snapshot = composedCurriculumPreview(templates, parts.reverse());
    const stages = effectiveStages(snapshot, { curriculum: { parts: ['A', 'B'], excluded_stage_ids: [], excluded_topic_codes: [] } });
    const codes = stages.flatMap(s => s.lessons.map(l => l.code));
    assert.equal(codes.length, count);
    assert.deepEqual(codes, before.flatMap(t => t.stages).filter(s => code.includes(s.part === 'CD' ? 'C' : s.part)).flatMap(s => s.lessons.map(l => l.code)));
    assert.equal(new Set(codes).size, count);
  }
  assert.deepEqual(templates, before);
});
