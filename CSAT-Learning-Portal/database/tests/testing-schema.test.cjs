const { test } = require('node:test');
const { readdirSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const { uuid_ossp } = require('@electric-sql/pglite/contrib/uuid_ossp');
const { bootstrap } = require('./accounting.test.cjs');
const { buildTestingSchema } = require('../build-testing-schema.cjs');

test('testing bundle initializes an empty Portal and refuses an existing one', async () => {
  const db = new PGlite({ extensions: { uuid_ossp } });
  try {
    await bootstrap(db);
    await db.exec(`DROP FUNCTION public.uuid_generate_v4();
      CREATE SCHEMA extensions;
      CREATE EXTENSION "uuid-ossp" WITH SCHEMA extensions;
      ALTER TABLE auth.users ADD COLUMN phone text, ADD COLUMN banned_until timestamptz;
      CREATE TABLE auth.sessions(id uuid PRIMARY KEY, user_id uuid REFERENCES auth.users);`);
    const [stopOnError, ...lines] = buildTestingSchema().split('\n');
    assert.equal(stopOnError, '\\set ON_ERROR_STOP on');
    const sql = lines.join('\n');
    await db.exec("INSERT INTO auth.users(id) VALUES (gen_random_uuid())");
    await assert.rejects(db.exec(sql), /requires an empty database/);
    await db.exec('DELETE FROM auth.users');
    await db.exec(sql);
    const { rows } = await db.query(`SELECT array_agg(version ORDER BY version) AS versions,
      to_regprocedure('public.student_detail(uuid)') IS NOT NULL AS detail,
      (SELECT count(*)::int FROM public.students) AS students FROM csat_internal.schema_migrations`);
    // The master schema starts at 05. The fresh chain skips 28 and 44.
    // Four historical scripts do not write version rows. Migration 89 uses its full name.
    const versions = readdirSync(path.join(__dirname, '../migrations'))
      .filter(name => name.endsWith('.sql')).sort()
      .filter(name => {
        const number = Number(name.split('_')[1]);
        return number >= 5 && ![28, 44, 54, 55, 56, 62].includes(number);
      })
      .map(name => name.startsWith('20270115_89_') ? name.slice(0, -4) : name.split('_').slice(0, 2).join('_'));
    assert.deepEqual(rows[0], { versions, detail: true, students: 0 });
    await assert.rejects(db.exec(sql), /requires an empty database/);
  } finally {
    await db.close();
  }
});
