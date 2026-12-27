// Uses real Next routes and SQL in the disposable local Portal. The browser test verifies the server mode.
const {execFileSync}=require('node:child_process');
const path=require('node:path');
execFileSync('python',['-X','utf8','deploy/csat_v2/qa/profile_browser.py'],{
 cwd:path.resolve(__dirname,'../../CSATOJ'),stdio:'inherit',env:{...process.env,CSAT_PROFILE_TEST:'disposable'}
});
