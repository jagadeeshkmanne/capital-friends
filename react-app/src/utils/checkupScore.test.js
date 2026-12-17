import { describe, it, expect } from 'vitest'
import { CHECKUP_QUESTIONS, checkupAuto, checkupAnswers, checkupScore } from './checkupScore'

describe('Financial Checkup score (its page and Home share it)', () => {
  const data = {
    insurancePolicies: [{ policyType: 'Health', status: 'Active' }, { policyType: 'Term Life', status: 'Active' }],
    goalList: [{ goalType: 'Emergency Fund', isActive: true }, { goalType: 'Retirement', isActive: true }],
    otherInvList: [],
  }
  it('answers what the data shows: insurance from the policies, an emergency fund, two goals', () => {
    expect(checkupAuto(data)).toEqual({ healthIns: true, termLife: true, emergencyFund: true, goals: true })
    expect(checkupAuto({})).toEqual({ healthIns: false, termLife: false, emergencyFund: false, goals: false })
    // a lapsed policy is no cover
    expect(checkupAuto({ insurancePolicies: [{ policyType: 'Health', status: 'Lapsed' }] }).healthIns).toBe(false)
  })
  it('nothing saved yet: 4 of 7 from the data is 57%, as the page shows', () => {
    const s = checkupScore(checkupAnswers(checkupAuto(data), null))
    expect(s).toEqual({ answered: 4, yes: 4, total: 7, score: 57 })
  })
  it('saved answers count (Yes / No), but insurance always follows the policies', () => {
    const a = checkupAnswers(checkupAuto(data), { hasWill: 'Yes', nominees: 'No', familyAware: 'yes', healthIns: 'No' })
    expect(a.healthIns).toBe('yes')
    expect(a.hasWill).toBe('yes')
    expect(a.nominees).toBe('no')
    expect(checkupScore(a)).toEqual({ answered: 7, yes: 6, total: 7, score: 86 })
    expect(CHECKUP_QUESTIONS).toHaveLength(7)
  })
})
