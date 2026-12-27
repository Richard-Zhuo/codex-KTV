export const OFFSITE_HISTORY_LIMIT=256;
export function projectProductionOffsite(previous,attempt){
 const state=previous??{latestVerified:null,lastAttempt:null,verifiedCount:0,failedCount:0,history:[]};
 const verified=attempt.code==='OFFSITE_VERIFIED';
 const latest=verified&&(!state.latestVerified||Date.parse(attempt.snapshotCreatedAt)>=Date.parse(state.latestVerified.snapshotCreatedAt))?attempt:state.latestVerified;
 return {latestVerified:latest,lastAttempt:attempt,verifiedCount:state.verifiedCount+Number(verified),
  failedCount:state.failedCount+Number(!verified),history:[...state.history,attempt].slice(-OFFSITE_HISTORY_LIMIT)};
}
export function productionOffsiteView(state,now=Date.now(),maxAgeMs=3600000){
 const snapshot=state?.latestVerified?.snapshotCreatedAt;
 const ageMs=snapshot?Math.max(0,now-Date.parse(snapshot)):null;
 const history=state?.history??[];
 let consecutiveFailures=null;
 if(history.length){
  const index=history.findLastIndex(item=>item.code==='OFFSITE_VERIFIED');
  if(index>=0)consecutiveFailures=history.length-1-index;
  else if(state.verifiedCount===0&&state.failedCount===history.length)consecutiveFailures=history.length;
 }
 return {consecutiveFailures,latestVerified:state?.latestVerified??null,lastAttempt:state?.lastAttempt??null,
  verifiedCount:state?.verifiedCount??0,failedCount:state?.failedCount??0,ageMs,overdue:ageMs===null||ageMs>maxAgeMs};
}
