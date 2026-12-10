import { describe, it, expect } from 'vitest'
import { withGoalMembers } from './goalExtras'

const members = [
  { memberId: 'm1', memberName: 'Ravi Kumar', relationship: 'Self' },
  { memberId: 'm2', memberName: 'Asha', relationship: 'Spouse' },
]

describe('goals get their member\'s id from the name (the sheet keeps only the name)', () => {
  it('a member\'s goal gets that member\'s id; "Self" is the Self member; a family goal keeps none', () => {
    const goals = [
      { goalId: 'a', familyMemberId: '', familyMemberName: 'Asha' },
      { goalId: 'b', familyMemberId: '', familyMemberName: ' ravi kumar ' },
      { goalId: 'c', familyMemberId: '', familyMemberName: 'Self' },
      { goalId: 'd', familyMemberId: '', familyMemberName: 'Family' },
      { goalId: 'e', familyMemberId: 'm2', familyMemberName: 'Old name' },
    ]
    expect(withGoalMembers(goals, members).map((g) => g.familyMemberId)).toEqual(['m2', 'm1', 'm1', '', 'm2'])
  })
  it('no goals or no members: no crash', () => {
    expect(withGoalMembers(null, members)).toBe(null)
    expect(withGoalMembers([{ goalId: 'x', familyMemberName: 'Asha' }], null)[0].familyMemberId).toBeUndefined()
  })
})
