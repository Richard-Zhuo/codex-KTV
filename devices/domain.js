export const DEVICE_STATES = Object.freeze(['DEVICE_PENDING','DEVICE_OFFLINE_WAIT','DEVICE_CLOSING',
  'DEVICE_OPENING','DEVICE_VERIFYING','ACTIVE','DEVICE_UNKNOWN','DEVICE_FAILED']);
export const STEPS = Object.freeze(['STATUS','CLOSE','OPEN','VERIFY']);
export const statusForStep = step => ({STATUS:'DEVICE_PENDING',CLOSE:'DEVICE_CLOSING',OPEN:'DEVICE_OPENING',
  VERIFY:'DEVICE_VERIFYING'})[step];
export function readinessFor(status) {
  if (!DEVICE_STATES.includes(status)) throw TypeError('Invalid device status');
  return status === 'ACTIVE' ? 'ACTIVE' : status === 'DEVICE_OFFLINE_WAIT' ? 'WAITING_DEVICE' :
    status === 'DEVICE_FAILED' ? 'FAILED' : 'OPENING';
}
export function changeWorkflow(record, fields, now, outcome) {
  const next={...record,...fields,version:record.version+1,updatedAt:now};
  if (!Number.isSafeInteger(next.version) || !DEVICE_STATES.includes(next.status)) throw TypeError('Invalid device workflow transition');
  next.roomReadiness=readinessFor(next.status);
  const event={at:now,step:next.step,status:next.status,outcome};
  const history=record.events;
  const observation=['offline','unknown','mutation-awaiting-valid-state','close-acknowledged-awaiting-state','open-acknowledged-awaiting-state','read-or-predispatch-retry','prior-device-mutation-unresolved'];
  const same=(a,b)=>a&&b&&a.step===b.step&&a.status===b.status&&a.outcome===b.outcome;
  const repeat=(old,current)=>({...old,lastAt:current.at,repeatCount:(old.repeatCount??1)+1});
  // Repeated polls do not describe a new business mutation. Preserve the original
  // observation time, latest observation time and exact repetition count.
  if(observation.includes(outcome)&&same(history.at(-1),event))next.events=[...history.slice(0,-1),repeat(history.at(-1),event)];
  else if(observation.includes(outcome)&&same(history.at(-2),event)&&same(history.at(-3),history.at(-1))&&['query-claimed','step-claimed'].includes(history.at(-1)?.outcome))
    next.events=[...history.slice(0,-3),repeat(history.at(-3),history.at(-1)),repeat(history.at(-2),event)];
  else next.events=[...history,event];
  if(outcome==='step-claimed'||outcome==='query-claimed')next.offlineSince=record.offlineSince??null;
  else next.offlineSince=next.status==='DEVICE_OFFLINE_WAIT'?(record.offlineSince??now):null;
  return next;
}
export function scopeMatches(input, evidence) {
  return evidence && evidence.provider===input.provider && evidence.externalDeviceId===input.externalDeviceId &&
    evidence.workflowId===input.workflowId && evidence.stepId===input.stepId;
}
export function desiredState(step, room, targetEndAt) {
  return room?.online===true && (step==='CLOSE' ? room.open===false :
    ['OPEN','VERIFY'].includes(step) ? room.open===true && room.countdownTargetEndAt===targetEndAt : step==='STATUS');
}
