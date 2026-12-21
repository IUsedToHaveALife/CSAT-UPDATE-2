const fs = require('node:fs');
const path = require('node:path');

// Only the fresh-install chain belongs here. Migration 28 is the retired OJ adapter.
const latest = 67;
function buildTestingSchema() {
  const dir = path.join(__dirname, 'migrations');
  const migrations = new Map();
  for (const name of fs.readdirSync(dir).filter(name => name.endsWith('.sql'))) {
    const match = /^\d{8}_(\d+)_.*\.sql$/.exec(name);
    if (!match) throw new Error(`Unexpected migration filename: ${name}`);
    const number = Number(match[1]);
    if (number > latest || migrations.has(number)) throw new Error(`Review testing chain for ${name}`);
    migrations.set(number, name);
  }
  const files = ['CSAT_master_schema.sql'];
  for (let number = 11; number <= latest; number++) {
    if (number === 28 || number === 44) continue;
    const name = migrations.get(number);
    if (!name) throw new Error(`Missing migration ${number}`);
    files.push(`migrations/${name}`);
  }
  const sections = files.map(file => {
    const sql = fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r\n/g, '\n');
    return `-- Source: ${file}\n${sql}`;
  });
  const preflight = `\\set ON_ERROR_STOP on
-- psql only. Supply a fresh local Supabase database with no application data or Auth users.
SET search_path = public, extensions;
DO $fresh$
BEGIN
  IF to_regnamespace('csat_internal') IS NOT NULL
     OR EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public')
     OR EXISTS (SELECT FROM auth.users) THEN
    RAISE EXCEPTION 'Testing bootstrap requires an empty database and empty Supabase Auth';
  END IF;
END
$fresh$;
`;
  return [preflight, ...sections, 'SELECT version FROM csat_internal.schema_migrations ORDER BY version;\n'].join('\n');
}

if (require.main === module) {
  const output = path.join(__dirname, '../scratch/testing-schema.sql');
  const sql = buildTestingSchema();
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, sql, 'utf8');
  console.log('Created scratch/testing-schema.sql for local psql.');
}

module.exports = { buildTestingSchema };
