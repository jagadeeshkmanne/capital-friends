// The insurance rules for the Apps Script web app: scripts/build-gas.mjs makes gas-webapp/InsuranceRules.js from this, so the
// emails say the same as the Insurance page (utils/insurance.js).
import { dueOf, endOf, healthKind, deductibleOf, HEALTH_KINDS } from '../utils/insurance.js'
import { isHealth, isLife } from '../data/insuranceEmergency.js'

export { dueOf, endOf, deductibleOf, isLife }
/** 'Top-up' or 'Super top-up'; '' for a base policy and every other kind */
export const kindWord = (p) => (isHealth(p?.policyType) && healthKind(p) !== 'base' ? HEALTH_KINDS[healthKind(p)][0] : '')
