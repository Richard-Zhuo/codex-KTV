import { slot } from './time.js';
import { businessDateFor } from './business-day.js';
import { BusinessRejection } from './business-error.js';

export const SESSION_RULE_VERSION = 'opening-hours-v1';
export const DAY_PRICE_PLAN = 'day-v1';
export const EXISTING_PRICE_PLAN = 'night-existing-v1';
const partsAt = (instant, timeZone) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
  timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
  minute: '2-digit', second: '2-digit', hourCycle: 'h23'
}).formatToParts(instant).map(p => [p.type, p.value]));
const dateOf = p => p.year + '-' + p.month + '-' + p.day;
function shiftDate(date, days) {
  const value = new Date(date + 'T00:00:00Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
// Resolve an IANA-zone wall time with a round-trip check. Ambiguous/nonexistent
// closing instants fail closed instead of adopting the machine's local zone.
function closingInstant(date, hour, timeZone) {
  const wall = Date.parse(date + 'T' + String(hour).padStart(2, '0') + ':00:00Z');
  const offsets = new Set();
  for (const hours of [-36, -12, 0, 12, 36]) {
    const sample = wall + hours * 3600000, p = partsAt(sample, timeZone);
    offsets.add(Date.parse(dateOf(p) + 'T' + p.hour + ':' + p.minute + ':' + p.second + 'Z') - sample);
  }
  const candidates = [...offsets].map(offset => wall - offset).filter(value => {
    const p = partsAt(value, timeZone);
    return dateOf(p) === date && Number(p.hour) === hour && p.minute === '00' && p.second === '00';
  });
  if (candidates.length !== 1) throw TypeError('Store session closing time is ambiguous or nonexistent');
  return new Date(candidates[0]).toISOString();
}

// Automatic session selection remains unchanged; closed hours return null.
// Explicit off-hours opening and retail pricing use the separate helpers below.
export function businessSessionFor(serverNow, { timeZone } = {}) {
  businessDateFor(serverNow, { timeZone }); // validates explicit offset and zone
  const period = slot(serverNow, timeZone);
  if (period === 'closed') return null;
  const p = partsAt(Date.parse(serverNow), timeZone);
  const sessionDate = period === 'night' && Number(p.hour) < 2 ? shiftDate(dateOf(p), -1) : dateOf(p);
  const sessionType = period === 'day' ? 'DAY' : 'NIGHT';
  return Object.freeze({ sessionType, sessionDate, timeZone, ruleVersion: SESSION_RULE_VERSION,
    pricePlanId: sessionType === 'DAY' ? DAY_PRICE_PLAN : EXISTING_PRICE_PLAN,
    targetEndAt: closingInstant(sessionType === 'DAY' ? sessionDate : shiftDate(sessionDate, 1),
      sessionType === 'DAY' ? 18 : 2, timeZone) });
}

// Off-hours selection is a business input, never an authoritative price or deadline.
export function openingPeriodFor(serverNow, timeZone, selection) {
  const period = slot(serverNow, timeZone);
  if (period !== 'closed') {
    if (selection !== undefined) throw new BusinessRejection('营业时段已变化，请重新开房');
    return period;
  }
  if (selection === undefined) throw new BusinessRejection('现在仅接受预订，请选择营业时段到店');
  if (!['afternoon', 'night'].includes(selection)) throw new BusinessRejection('请选择下午场或晚场');
  return selection === 'afternoon' ? 'day' : 'night';
}

export function roomOpeningSessionFor(serverNow, { timeZone, selection } = {}) {
  const period = openingPeriodFor(serverNow, timeZone, selection);
  const normal = businessSessionFor(serverNow, { timeZone });
  if (normal) return normal;
  const sessionDate = dateOf(partsAt(Date.parse(serverNow), timeZone));
  const sessionType = period === 'day' ? 'DAY' : 'NIGHT';
  return Object.freeze({ sessionType, sessionDate, timeZone, ruleVersion: SESSION_RULE_VERSION,
    pricePlanId: sessionType === 'DAY' ? DAY_PRICE_PLAN : EXISTING_PRICE_PLAN,
    targetEndAt: closingInstant(sessionType === 'DAY' ? sessionDate : shiftDate(sessionDate, 1),
      sessionType === 'DAY' ? 18 : 2, timeZone), offhoursOpenedAt: serverNow });
}

export function retailBusinessSessionFor(serverNow, { timeZone } = {}) {
  return businessSessionFor(serverNow, { timeZone }) ?? Object.freeze({
    sessionType: 'RETAIL', sessionDate: businessDateFor(serverNow, { timeZone }), timeZone,
    ruleVersion: SESSION_RULE_VERSION, pricePlanId: EXISTING_PRICE_PLAN });
}

export function countdownFor(session, serverNow) {
  if (!session || !['DAY', 'NIGHT'].includes(session.sessionType)) throw TypeError('A formal session is required');
  businessDateFor(serverNow, { timeZone: session.timeZone });
  const expected = session.offhoursOpenedAt === undefined ? businessSessionFor(serverNow, { timeZone: session.timeZone }) :
    roomOpeningSessionFor(session.offhoursOpenedAt, { timeZone: session.timeZone, selection: session.sessionType === 'DAY' ? 'afternoon' : 'night' });
  if (!expected || expected.sessionType !== session.sessionType ||
      expected.sessionDate !== session.sessionDate || expected.targetEndAt !== session.targetEndAt ||
      expected.ruleVersion !== session.ruleVersion || expected.offhoursOpenedAt !== session.offhoursOpenedAt ||
      session.offhoursOpenedAt !== undefined && expected.pricePlanId !== session.pricePlanId ||
      Date.parse(serverNow) >= Date.parse(expected.targetEndAt) ||
      session.offhoursOpenedAt !== undefined && Date.parse(serverNow) < Date.parse(session.offhoursOpenedAt)) throw TypeError('Session has ended or does not match the server clock');
  return Object.freeze({ targetEndAt: expected.targetEndAt,
    durationMinutes: Math.ceil((Date.parse(expected.targetEndAt) - Date.parse(serverNow)) / 60000) });
}
