import { describe, it, expect } from 'vitest'
import { KINDS, kindOf, kindsHeld, kindByKey } from './otherKinds'
const k = (investmentType, investmentCategory) => kindOf({ investmentType, investmentCategory })

describe('each investment has one kind, and each kind a page', () => {
  it('every type in the form goes to the kind that lists it', () => { for (const x of KINDS) for (const t of x.types) expect([t, k(t)]).toEqual([t, x.key]) })
  it('names families type themselves', () => {
    expect(['VPF', 'GPF', 'Employee Provident Fund'].map((t) => k(t))).toEqual(['epf', 'epf', 'epf']); expect(k('Public Provident Fund')).toBe('ppf')
    expect(['NSC', 'Sukanya Samriddhi', 'SCSS', 'Post Office MIS', 'FD'].map((t) => k(t))).toEqual(Array(5).fill('deposits')); expect(['NCD', 'Govt bond', 'Tax free bonds'].map((t) => k(t))).toEqual(['bonds', 'bonds', 'bonds'])
    expect(k('Sovereign Gold Bond')).toBe('gold'); expect(k('Atal Pension Yojana')).toBe('nps'); expect(k('Plot in Hyderabad')).toBe('property')
  })
  it('a type nobody knows goes by its category, else to Others', () => { expect(k('Farm', 'Property')).toBe('property'); expect(k('Art', 'Other')).toBe('more'); expect(k('', '')).toBe('more'); expect(kindOf(null)).toBe('more') })
  it('the kinds held, in the page order, each once', () => {
    const list = [{ investmentType: 'Physical Gold' }, { investmentType: 'EPF' }, { investmentType: 'Digital Gold' }, { investmentType: 'Crypto', status: 'Sold' }]
    expect(kindsHeld(list, (i) => i.status !== 'Sold').map((x) => x.key)).toEqual(['epf', 'gold']); expect(kindsHeld(null)).toEqual([]); expect(kindByKey('nothing')).toBe(null)
  })
})
