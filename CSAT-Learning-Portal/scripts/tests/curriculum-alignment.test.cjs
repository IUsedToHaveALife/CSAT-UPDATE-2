const { test } = require('node:test');
const assert = require('node:assert/strict');
const curricula = require('../../lib/learning-curriculum-20260922.json');
const roadmap = require('../../public/self-study/roadmap.d09f0efd29b0.json');
const { composedCurriculumPreview, effectiveStages } = require('../../lib/curriculum.ts');
const { classProgramOptions, classProgramTags, classCodeFromTags, classCodesMatchingTags, canSelectClassTag } = require('../../lib/class-programs.ts');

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

test('class tags combine A/B/C, keep E/K exclusive and match any selected source tag', () => {
  for (const code of ['A', 'B', 'AB', 'C', 'AC', 'BC', 'ABC', 'E', 'K']) assert.equal(classCodeFromTags(classProgramTags(code).reverse()), code);
  for (const tags of [[], ['A', 'E'], ['E', 'K'], ['K', 'B'], ['A', 'A']]) assert.equal(classCodeFromTags(tags), '');
  assert.equal(canSelectClassTag(['A'], 'E'), false);
  assert.equal(canSelectClassTag(['A'], 'K'), false);
  assert.equal(canSelectClassTag(['E'], 'A'), false);
  assert.equal(canSelectClassTag(['E'], 'E'), true);
  assert.equal(canSelectClassTag(['A'], 'B'), true);
  assert.deepEqual(classCodesMatchingTags(['A', 'B']), ['A', 'B', 'AB', 'AC', 'BC', 'ABC']);
  assert.deepEqual(classCodesMatchingTags(['C']), ['C', 'AC', 'BC', 'ABC']);
  assert.deepEqual(classCodesMatchingTags(['E']), ['E']);
  assert.deepEqual(classCodesMatchingTags(['K']), ['K']);
  assert.deepEqual(classProgramTags('PREVOI'), []);
  assert.deepEqual(classProgramTags('constructor'), []);
});

test('every selectable combined class previews whole V2 sources in order, without changing templates', () => {
  assert.deepEqual(classProgramOptions.map(o => o.value), ['A', 'B', 'AB', 'C', 'AC', 'BC', 'ABC', 'E', 'K']);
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
