// @vitest-environment jsdom
// The family documents folder opens for every grown-up in Members with an email, by itself: who gets it, who does not,
// a child at 18, someone taken off by hand, a new email, someone no longer in Members. Google Drive is a pretend one.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, waitFor } from '@testing-library/react'

const D = vi.hoisted(() => ({ data: null, me: 'ravi@x.in', perms: [], calls: [] }))
vi.mock('../../../context/DataContext', () => ({ useData: () => D.data }))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { email: D.me } }) }))
vi.mock('../../../services/drive', () => ({
  sharedWith: async () => D.perms,
  shareWith: async (id, email) => { D.calls.push(['share', email]); D.perms.push({ id: `p-${D.perms.length}`, emailAddress: email, role: 'reader' }); return { id: 'p' } },
  unshare: async (id, pid) => { D.calls.push(['unshare', D.perms.find((p) => p.id === pid)?.emailAddress]); D.perms = D.perms.filter((p) => p.id !== pid) },
}))
const { default: FolderShare, folderShareChanges } = await import('./useFolderShare')
const { readSafety, safetyValue } = await import('../../../utils/safetyPlan')

const now = new Date(2026, 11, 17)
const ravi = { memberId: 'M1', memberName: 'Ravi Verma', relationship: 'Self', email: 'ravi@x.in' }
const ananya = { memberId: 'M2', memberName: 'Ananya Verma', relationship: 'Spouse', email: 'ananya@x.in' }
const father = { memberId: 'M5', memberName: 'Suresh Verma', relationship: 'Father', email: 'suresh@x.in' }
const aarav = { memberId: 'M3', memberName: 'Aarav Verma', relationship: 'Son', email: 'aarav@x.in', dynamicFields: { dob: '2012-03-01' } }   // 14
const arjun = { memberId: 'M6', memberName: 'Arjun Verma', relationship: 'Son', email: 'arjun@x.in', dynamicFields: { dob: '2008-12-01' } }  // 18 this month
const plan = (folder) => ({ folder: { id: 'F', owner: 'ravi@x.in', shared: [], ...folder } })

describe('Who the folder opens for, by itself', () => {
  it('grown-ups with an email: the spouse and a parent; not the owner, not a child, not someone without an email', () => {
    const { add, off } = folderShareChanges(plan(), [ravi, ananya, father, aarav, { memberId: 'M4', memberName: 'Diya', relationship: 'Daughter' }], 'ravi@x.in', now)
    expect(add.map((x) => x.memberId)).toEqual(['M2', 'M5'])
    expect(off).toEqual([])
  })
  it('a child gets it the day they turn 18, by the date of birth in Members', () => {
    expect(folderShareChanges(plan(), [ravi, arjun], 'ravi@x.in', new Date(2026, 10, 30)).add).toEqual([])
    expect(folderShareChanges(plan(), [ravi, arjun], 'ravi@x.in', now).add.map((x) => x.memberId)).toEqual(['M6'])
  })
  it('someone taken off by hand stays off; a child ticked by hand stays on', () => {
    expect(folderShareChanges(plan({ noShare: ['SURESH@x.in'] }), [ravi, father], 'ravi@x.in', now).add).toEqual([])
    expect(folderShareChanges(plan({ shared: ['M3'], sharedAs: { M3: 'aarav@x.in' } }), [ravi, aarav], 'ravi@x.in', now)).toEqual({ add: [], off: [] })
  })
  it('a new email gets it again; someone no longer in Members (or marked inactive) is taken off', () => {
    const p = plan({ shared: ['M2', 'M5', 'M7'], sharedAs: { M2: 'old@x.in', M5: 'suresh@x.in', M7: 'gone@x.in' } })
    const { add, off } = folderShareChanges(p, [ravi, ananya, { ...father, status: 'Inactive' }], 'ravi@x.in', now)
    expect(add.map((x) => x.memberId)).toEqual(['M2'])
    expect(off).toEqual(['M5', 'M7'])
  })
})

describe('Shared by the app itself, from its owner', () => {
  let settings, updateSettings
  const setup = (folder, members) => {
    settings = { SafetyPlan: safetyValue({ contacts: [{ id: 'c1', name: 'Kiran' }], ...plan(folder) }) }
    updateSettings = vi.fn(async (o) => { Object.assign(settings, o) })
    D.data = { settings, updateSettings, members }
  }
  beforeEach(() => { D.me = 'ravi@x.in'; D.calls = []; D.perms = [{ id: 'p-owner', emailAddress: 'ravi@x.in', role: 'owner' }] })
  afterEach(cleanup)
  const saved = () => readSafety(settings)

  it('a grown-up added in Members gets the folder (Google emails them), and the plan remembers it', async () => {
    setup({}, [ravi, ananya, aarav])
    render(<FolderShare />)
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(D.calls).toEqual([['share', 'ananya@x.in']])
    expect(saved().folder).toMatchObject({ shared: ['M2'], sharedAs: { M2: 'ananya@x.in' } })
    expect(saved().contacts.map((c) => c.name)).toEqual(['Kiran'])   // the rest of the plan kept
  })
  it('someone no longer in Members loses access; nothing else changes', async () => {
    D.perms.push({ id: 'p-a', emailAddress: 'ananya@x.in', role: 'reader' }, { id: 'p-s', emailAddress: 'suresh@x.in', role: 'reader' })
    setup({ shared: ['M2', 'M5'], sharedAs: { M2: 'ananya@x.in', M5: 'suresh@x.in' } }, [ravi, ananya])
    render(<FolderShare />)
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(D.calls).toEqual([['unshare', 'suresh@x.in']])
    expect(saved().folder.shared).toEqual(['M2'])
  })
  it('does nothing for a family member who is not the folder’s owner, or while the family is loading', async () => {
    D.me = 'ananya@x.in'
    setup({}, [ravi, ananya, father])
    render(<FolderShare />)
    cleanup(); D.me = 'ravi@x.in'
    setup({ shared: ['M2'], sharedAs: { M2: 'ananya@x.in' } }, null)
    render(<FolderShare />)
    await new Promise((r) => setTimeout(r, 30))
    expect(D.calls).toEqual([])
    expect(updateSettings).not.toHaveBeenCalled()
  })
})
