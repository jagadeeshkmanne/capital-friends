// Insurance: the order of health covers, floaters, and the dates of premiums and renewals (insurance.js)
import { describe, it, expect } from 'vitest'
import { coversOf, coversPerson, coverWords, healthOrder, healthGroups, dueOf, endOf, renewed, validFor, premiumMonths, noticeOf, payTerm, paidUp, premiumsLeft } from './insurance'

const NOW = new Date(2027, 0, 10, 9), L = 100000
const pol = (id, sum, dyn = {}, x = {}) => ({ policyId: id, policyType: 'Health', status: 'Active', memberId: 'A', sumAssured: sum, premiumFrequency: 'Annual', dynamicFields: dyn, ...x })
const say = (o) => o.steps.map((s) => `${s.p.policyId} ${s.from / L}-${s.to / L}`)
const day = (r) => r && [`${r.date.getFullYear()}-${String(r.date.getMonth() + 1).padStart(2, '0')}-${String(r.date.getDate()).padStart(2, '0')}`, r.days, !!r.late]

describe('insurance', () => {
  it('a floater covers everyone ticked on it; an older policy the one it was added for', () => {
    expect(coversOf(pol('B', L, { covers: ['A', 'C'] }))).toEqual(['A', 'C']); expect(coversOf(pol('B', L))).toEqual(['A']); expect(coversOf({ dynamicFields: '{"covers":["C"]}' })).toEqual(['C']); expect(coversPerson(pol('B', L, { covers: ['A', 'C'] }), 'C')).toBe(true); expect(coversOf(null)).toEqual([])
  })
  it('the office cover first, then the own base policy, then the super top-up above its deductible', () => {
    const o = healthOrder([pol('SUPER', 90 * L, { healthKind: 'super', deductible: 10 * L }), pol('OWN', 10 * L), pol('OFFICE', 5 * L, { employer: 'yes' })], 'A')
    expect(say(o)).toEqual(['OFFICE 0-5', 'OWN 5-15', 'SUPER 15-105']); expect(o.gaps).toEqual([]); expect(o.total).toBe(105 * L)
  })
  it('a top-up that begins above what the policies before it cover leaves a gap', () => {
    const o = healthOrder([pol('OWN', 5 * L), pol('TOP', 20 * L, { healthKind: 'topup', deductible: 10 * L })], 'A'); expect(say(o)).toEqual(['OWN 0-5', 'TOP 10-30']); expect(o.gaps).toEqual([{ from: 5 * L, to: 10 * L }])
    expect(healthOrder([pol('TOP', 20 * L, { healthKind: 'super', deductible: 10 * L })], 'A').gaps).toEqual([{ from: 0, to: 10 * L }])   // no base policy at all
  })
  it('two top-ups: the lower deductible first', () => {
    expect(say(healthOrder([pol('T2', 50 * L, { healthKind: 'super', deductible: 50 * L }), pol('T1', 45 * L, { healthKind: 'topup', deductible: 5 * L }), pol('OWN', 5 * L)], 'A'))).toEqual(['OWN 0-5', 'T1 5-50', 'T2 50-100'])
  })
  it('lapsed ones and other kinds are left out', () => { expect(healthOrder([pol('X', L, {}, { status: 'Lapsed' }), pol('Y', L, {}, { policyType: 'Motor' })], 'A').steps).toEqual([]) })
  it('people with the same covers are together, and those with none are named', () => {
    const g = healthGroups([pol('FLOAT', 10 * L, { covers: ['A', 'B', 'C'] }), pol('SUPER', 90 * L, { covers: ['A', 'B'], healthKind: 'super', deductible: 10 * L }), pol('DAD', 5 * L, {}, { memberId: 'D' })], ['A', 'B', 'C', 'D', 'E'])
    expect(g.groups.map((x) => [x.people.join(''), x.steps.length])).toEqual([['AB', 2], ['C', 1], ['D', 1]]); expect(g.bare).toEqual(['E'])
  })
  it('the order in words, for the family plan', () => {
    const fam = [['A', 'Ravi Verma'], ['B', 'Ananya Verma'], ['C', 'Diya Verma']].map(([memberId, memberName]) => ({ memberId, memberName })), inr = (n) => `₹${n / L} L`, of = (l) => coverWords(l, fam, inr).map((x) => `${x.who}: ${x.text}`)
    const own = pol('OWN', 10 * L, { covers: ['A', 'B'] }, { company: 'Niva Bupa', policyName: 'ReAssure' }), office = pol('OFF', 5 * L, { covers: ['A', 'B'], employer: 'yes' }, { company: 'ICICI Lombard', policyName: 'ICICI Group' }), top = pol('TOP', 90 * L, { covers: ['A', 'B'], healthKind: 'super', deductible: 10 * L }, { company: 'Star Health', policyName: 'Super Surplus' })
    expect(of([own, office, top])).toEqual(['Ravi and Ananya: ICICI Group from the office (₹5 L), then Niva Bupa ReAssure (₹10 L), then Star Health Super Surplus above ₹15 L', 'Diya: no health cover in the app'])
    expect(of([{ ...own, dynamicFields: { covers: ['A', 'B', 'C'] } }])).toEqual([]); expect(of([{ ...own, dynamicFields: {} }, office])).toEqual([]); expect(of([])).toEqual([])   // one for all; an older one that does not say; none
  })
  it('a yearly renewal is late once its day has passed, until it is said to be renewed', () => {
    const p = pol('H', L, { startDate: '2026-01-06', renewalDate: '2027-01-05' }); expect(day(dueOf(p, NOW))).toEqual(['2027-01-05', -5, true]); const q = { ...p, dynamicFields: renewed(p, NOW) }; expect(q.dynamicFields).toMatchObject({ startDate: '2027-01-06', renewalDate: '2028-01-05' }); expect(dueOf(q, NOW).late).toBe(false)
    expect(day(dueOf(pol('H', L, { renewalDate: '2027-01-10' }), NOW))).toEqual(['2027-01-10', 0, false]); expect(dueOf(pol('H', L), NOW)).toBe(null)
  })
  it('life: a monthly premium goes on by itself; the others wait for Paid, until the next one is near; one paid once has none', () => {
    const of = (f, d, more = {}) => day(dueOf(pol('T', L, { renewalDate: d, ...more }, { policyType: 'Term Life', premiumFrequency: f }), NOW))
    expect(of('Monthly', '2026-08-31')).toEqual(['2027-01-31', 21, false]); expect(of('Quarterly', '2026-02-05')).toEqual(['2026-11-05', -66, true]); expect(of('Quarterly', '2026-10-24')).toEqual(['2027-01-24', 14, false]); expect(of('Half-Yearly', '2026-09-12')).toEqual(['2026-09-12', -120, true]); expect(of('Annual', '2026-12-30')).toEqual(['2026-12-30', -11, true]); expect(of('One time', '2026-12-30')).toBe(null)
    expect(of('Monthly', '2026-08-31', { maturityDate: '2027-01-20' })).toBe(null); expect(renewed(pol('T', L, { renewalDate: '2026-12-30' }, { policyType: 'Term Life' }), NOW).renewalDate).toBe('2027-12-30'); expect(premiumMonths({})).toBe(12)
  })
  it('one never marked as paid: late, then the next year’s is said in time', () => {
    const at = (d) => day(dueOf(pol('T', L, { renewalDate: '2025-01-05' }, { policyType: 'Term Life' }), d)); expect(at(new Date(2025, 10, 1))).toEqual(['2025-01-05', -300, true]); expect(at(new Date(2025, 11, 6))).toEqual(['2026-01-05', 30, false]); expect(at(new Date(2026, 0, 6))).toEqual(['2026-01-05', -1, true])
    expect(renewed(pol('T', L, { renewalDate: '2025-01-05' }, { policyType: 'Term Life' }), new Date(2026, 0, 6)).renewalDate).toBe('2027-01-05')   // Paid is for the one that was asked for
    expect(noticeOf(pol('H', L))).toBe(45); expect(noticeOf(pol('T', L, {}, { policyType: 'Term Life', premiumFrequency: 'Monthly' }))).toBe(3)
  })
  it('seven years of premium, cover till 85: the premiums stop, the cover goes on', () => {
    const t = (renewalDate, more = {}, x = {}) => pol('T', L, { startDate: '2022-03-12', payYears: 7, maturityDate: '2069-06-01', renewalDate, ...more }, { policyType: 'Term Life', premium: 60000, ...x })
    expect(day(dueOf(t('2027-03-12'), NOW))).toEqual(['2027-03-12', 61, false]); expect(premiumsLeft(t('2027-03-12'), NOW)).toBe(2); expect(premiumsLeft(t('2028-03-12'), NOW)).toBe(1); expect(paidUp(t('2028-03-12'), NOW)).toBe(false)
    const last = renewed(t('2028-03-12'), new Date(2028, 2, 12)); expect(last.renewalDate).toBe('2029-03-12'); const done = t('2029-03-12'); expect(dueOf(done, new Date(2029, 2, 1))).toBe(null); expect([paidUp(done, NOW), premiumsLeft(done, NOW)]).toEqual([true, 0]); expect(endOf(done, NOW).date.getFullYear()).toBe(2069)
    expect(dueOf(t('2029-03-08'), NOW)).toBe(null)   // a few days off its first day
    expect(paidUp(t(''), NOW)).toBe(false); expect(paidUp(t('', { startDate: '2015-03-12' }), NOW)).toBe(true); expect(premiumsLeft(t('2028-12-12', {}, { premiumFrequency: 'Monthly' }), NOW)).toBe(3); expect(payTerm(pol('T', L, { renewalDate: '2027-03-12' }, { policyType: 'Term Life' }))).toBe(null)
    expect(dueOf(t('2028-03-12'), new Date(2028, 10, 1)).late).toBe(true); expect(dueOf(t('2028-03-12'), new Date(2029, 2, 1))).toBe(null)   // the last one never marked as paid: it ends by itself a year later
  })
  it('a health policy paid monthly is still valid for its year', () => { expect(day(dueOf(pol('H', L, { renewalDate: '2027-06-30' }, { premiumFrequency: 'Monthly' }), NOW))).toEqual(['2027-06-30', 171, false]) })
  it('a trip’s cover ends, it is not late', () => { expect(dueOf(pol('T', L, { renewalDate: '2026-12-20' }, { policyType: 'Travel' }), NOW)).toMatchObject({ days: -21, late: false, once: true }) })
  it('the day a life policy ends, and how long a policy is valid', () => {
    expect(day(endOf(pol('T', L, { maturityDate: '2045-03-01' }, { policyType: 'Life Insurance' }), NOW))[0]).toBe('2045-03-01'); expect(endOf(pol('H', L, { maturityDate: '2045-03-01' }), NOW)).toBe(null)
    expect(validFor('2027-01-12', 1)).toBe('2028-01-11'); expect(validFor('2024-02-29', 1)).toBe('2025-02-28'); expect(validFor('2027-03-01', 3)).toBe('2030-02-28'); expect(validFor('', 1)).toBe('')
  })
})
