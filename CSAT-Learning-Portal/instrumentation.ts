export async function register(){
  if(process.env.NEXT_RUNTIME==='nodejs' && process.env.CSAT_OJ_SYNC_ENABLED==='true' &&
    process.env.CSAT_OJ_ENABLED==='true' && process.env.NEXT_PHASE!=='phase-production-build'){
    const {startContestSync}=await import('./lib/oj-sync');
    startContestSync();
  }
}
