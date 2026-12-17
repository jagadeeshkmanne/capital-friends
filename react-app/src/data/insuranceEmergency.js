// What a family does with a policy in an emergency. The steps hold for any insurer in India (no one company's own
// process). The contacts, where the papers are and a note for the family come from the policy form and are kept in the
// policy's Dynamic Fields, so the Insurance sheet needs no new columns.

export const EMERGENCY_KEYS = ['agentName', 'agentPhone', 'helpline', 'papersAt', 'familyNote']

/** the policy's emergency details, each a trimmed string ('' when not added) */
export function emergencyOf(policy) {
  const d = (policy && policy.dynamicFields) || {}
  return Object.fromEntries(EMERGENCY_KEYS.map((k) => [k, String(d[k] ?? '').trim()]))
}

/** a cover from the office (the employer's group policy, ticked on the policy): it ends when the job ends */
export const fromOffice = (policy) => String(((policy && policy.dynamicFields) || {}).employer || '') === 'yes'
/** the policy types an employer's group cover comes as */
export const OFFICE_TYPES = ['Health', 'Term Life', 'Life Insurance', 'Personal Accident']

export const isHealth = (type) => ['health', 'health insurance'].includes(String(type || '').toLowerCase())
export const isLife = (type) => ['term life', 'life insurance', 'term'].includes(String(type || '').toLowerCase())

/** a phone number as a tel: link (digits and a leading +) */
export const telOf = (num) => `tel:${String(num || '').replace(/(?!^\+)[^\d]/g, '')}`

/** a link to the papers, when "where the papers are" is a web address */
export const linkOf = (text) => (/^https?:\/\/\S+$/i.test(String(text || '').trim()) ? String(text).trim() : null)

const HEALTH = {
  title: 'If someone is in hospital',
  steps: [
    'Get treatment first. At a hospital on the insurer\'s list (a network hospital), the covered bill can be settled directly with the insurer (cashless).',
    'At the hospital\'s insurance (TPA) desk, show the health card or e-card and a photo ID, and ask for cashless.',
    'Call the claim helpline and tell them about the admission as early as you can. Write down the claim number they give.',
    'If cashless is not possible, pay the hospital and keep every original: bills, receipts, test reports and the discharge summary. Then file a reimbursement claim within the time the policy allows.',
    'At discharge, the hospital sends the final bill to the insurer. You pay only what the policy does not cover.',
  ],
}
const LIFE = {
  title: 'If the insured person passes away',
  steps: [
    'Tell the insurer as soon as you can: on the claim helpline, at a branch or on their website. Anyone in the family can do this, and the agent can help.',
    'Get the death certificate from the local municipal office or panchayat. Keep the policy document, or at least its number, ready.',
    'The nominee needs a photo ID, address proof, and a cancelled cheque or bank details for the payout.',
    'After an illness, add the hospital records and the discharge or death summary. After an accident, add the FIR and the post-mortem report.',
    'Fill in the insurer\'s claim form, submit it with copies of these, and keep the claim number. If it is delayed, write to the insurer\'s grievance team; after that, the Insurance Ombudsman can help.',
  ],
}
const OTHER = {
  title: 'If you need to make a claim',
  steps: [
    'Tell the insurer as soon as you can, on the claim helpline or their website, and write down the claim number.',
    'Keep every original: bills, reports, photos, and an FIR if the police were called.',
    'Fill in the claim form and send it with the documents within the time the policy allows.',
  ],
}

/** the plain steps for a policy type: { title, steps } */
export function stepsFor(policyType) {
  if (isHealth(policyType)) return HEALTH
  if (isLife(policyType)) return LIFE
  return OTHER
}

/** what to do when no number is saved, for this insurer */
export const noNumberText = (company, policyType) =>
  `Use the number on the ${isHealth(policyType) ? 'health card or the policy' : 'policy'}, or the one on ${company || 'the insurer'}'s own website. Be careful with numbers from search results: fake helplines are common.`
