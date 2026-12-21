const { test } = require('node:test');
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
    const { rows } = await db.query(`SELECT count(*)::int AS versions, max(version) AS latest,
      bool_or(version = '20261023_28') AS legacy,
      to_regprocedure('public.student_detail(uuid)') IS NOT NULL AS detail,
      (SELECT count(*)::int FROM public.students) AS students FROM csat_internal.schema_migrations`);
    assert.deepEqual(rows[0], { versions: 57, latest: '20261224_67', legacy: false, detail: true, students: 0 });
    await assert.rejects(db.exec(sql), /requires an empty database/);
  } finally {
    await db.close();
  }
});
