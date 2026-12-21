export async function register(){
  if(process.env.NEXT_RUNTIME==='nodejs' &&
    process.env.CSAT_OJ_ENABLED==='true' && process.env.NEXT_PHASE!=='phase-production-build'){
    if(process.env.CSAT_OJ_SYNC_ENABLED==='true'){
      const {startContestSync}=await import('./lib/oj-sync');
      startContestSync();
    }
    if(process.env.CSAT_PEER_ENABLED==='true'&&process.env.CSAT_OJ_MASTERY_ENABLED==='true'){
      const {startPeerSnapshots}=await import('./lib/peer-snapshots');
      startPeerSnapshots();
    }
    if(process.env.CSAT_WEEKLY_TARGETS_ENABLED==='true'){
      const {startWeeklyTargets}=await import('./lib/weekly-targets-server');
      startWeeklyTargets();
    }
  }
}
