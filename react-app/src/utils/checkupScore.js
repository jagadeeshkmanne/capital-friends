// The Financial Checkup's seven questions and its score, shared by its page and Home's tile, so both say the same.
// Insurance questions are answered from the policies; the others from the family's saved answers, or from the data
// when nothing was saved (an emergency fund goal or an FD / PPF, two goals or more).

export const CHECKUP_QUESTIONS = [
  { id: 'healthIns', question: 'Does your family have Health Insurance?', tip: '₹50L to ₹1Cr family floater recommended (considering inflation & future expenses)', category: 'Insurance', autoFromPolicies: true },
  { id: 'termLife', question: 'Do you have adequate Term Life Insurance?', tip: 'Recommended: 10-15x annual income', category: 'Insurance', autoFromPolicies: true },
  { id: 'emergencyFund', question: 'Do you have an Emergency Fund?', tip: '6-12 months of monthly expenses in liquid assets', category: 'Savings' },
  { id: 'familyAware', question: 'Is your family aware of all investments?', tip: 'Ensure nominees and family know about all assets', category: 'Planning' },
  { id: 'hasWill', question: 'Do you have a Will?', tip: 'Legal document for asset distribution', category: 'Planning' },
  { id: 'nominees', question: 'Have you updated Nominees on all accounts?', tip: 'Bank, demat, insurance, MF — all should have nominees', category: 'Planning' },
  { id: 'goals', question: 'Do you have clearly defined Financial Goals?', tip: 'Retirement, education, home — with target amounts and dates', category: 'Goals' },
]

/** What the family's own data already answers: { healthIns, termLife, emergencyFund, goals } as true / false */
export function checkupAuto({ insurancePolicies, goalList, otherInvList }) {
  const active = (type) => (insurancePolicies || []).some((p) => p.policyType === type && p.status === 'Active')
  return {
    healthIns: active('Health'),
    termLife: active('Term Life'),
    emergencyFund: (goalList || []).some((g) => g.goalType === 'Emergency Fund' && g.isActive) || (otherInvList || []).some((i) => i.investmentType === 'FD' || i.investmentType === 'PPF'),
    goals: (goalList || []).filter((g) => g.isActive).length >= 2,
  }
}

/** Each question's answer, 'yes' / 'no' / '' (not answered): insurance from the policies, the rest from the saved
 *  answers ('Yes' / 'No'), else 'yes' when the data shows it */
export function checkupAnswers(auto, saved) {
  const out = {}
  for (const q of CHECKUP_QUESTIONS) {
    if (q.autoFromPolicies) { out[q.id] = auto[q.id] ? 'yes' : 'no'; continue }
    const s = String(saved?.[q.id] || '').toLowerCase()
    out[q.id] = s === 'yes' ? 'yes' : s === 'no' ? 'no' : auto[q.id] ? 'yes' : ''
  }
  return out
}

/** { answered, yes, total, score }: the score is the share of the seven that are a yes */
export function checkupScore(answers) {
  const vals = Object.values(answers || {})
  const answered = vals.filter(Boolean).length, yes = vals.filter((v) => v === 'yes').length, total = CHECKUP_QUESTIONS.length
  return { answered, yes, total, score: answered > 0 ? Math.round((yes / total) * 100) : 0 }
}
