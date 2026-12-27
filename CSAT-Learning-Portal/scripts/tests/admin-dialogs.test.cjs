const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

test('Admin prompts and alerts use Portal dialogs', () => {
  const roots = ['app/admin', 'components/admin', 'components/oj', 'components/learning', 'features'];
  const failures = [];
  for (const root of roots) {
    for (const file of fs.readdirSync(root, { recursive: true })) {
      if (!file.endsWith('.tsx') || path.basename(file) === 'TutorStudentOJ.tsx') continue; // Tutor route only
      const name = path.join(root, file);
      const source = ts.createSourceFile(name, fs.readFileSync(name, 'utf8'), ts.ScriptTarget.Latest, true);
      function visit(node) {
        if (ts.isCallExpression(node)) {
          const target = node.expression.getText(source);
          if (/^(window|globalThis)\.(alert|confirm|prompt)$/.test(target) ||
              (/^(alert|confirm|prompt)$/.test(target) &&
               !/\b(alert|confirm)\b[^}]*\}\s*=\s*use(Alert|Confirm)\(|\[\w+,\s*confirm\]\s*=\s*useState/.test(source.text))) {
            failures.push(name + ' · ' + target);
          }
        }
        ts.forEachChild(node, visit);
      }
      visit(source);
    }
  }
  assert.deepEqual(failures, []);
});
