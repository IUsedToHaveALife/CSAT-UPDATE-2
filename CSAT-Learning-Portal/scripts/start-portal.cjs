const fs = require('node:fs');
const path = require('node:path');

// Next resolves build files against the physical directory, even through a Windows junction.
process.chdir(fs.realpathSync(path.resolve(__dirname, '..')));
const args = process.argv.slice(2);
const preview = /^(?:-p |--port[ =])3100$/.test(args.join(' '));
if (preview && !process.env.VERCEL && !process.env.CI &&
    !fs.readdirSync('.').some(name => /^\.env(?:\.|$)/.test(name) && name !== '.env.example') &&
    !Object.keys(process.env).some(name => name.includes('SUPABASE'))) {
  console.log('Xem trước trên máy này với cấu hình thử. Không kết nối dữ liệu thật.');
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54329',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'placeholder-anon-key-for-ci-build-only',
    CONSULTATIONS_ENABLED: 'false',
    CONSULTATIONS_EMAIL_ENABLED: 'false',
    CONSULTATIONS_RECEIPT_ENABLED: 'false',
  });
  args.push('--hostname', '127.0.0.1');
}
process.argv = [process.execPath, require.resolve('next/dist/bin/next'), 'start', ...args];
require('next/dist/bin/next');
