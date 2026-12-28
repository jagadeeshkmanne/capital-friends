// @vitest-environment jsdom
// Safety plan › Documents: one person at a time; a missing paper opens its record's form; what is too private to upload
// is saved only as "the family knows"; papers added right here go into the person's (or the Family) folder; Family view
// shows only what is there. Google Drive is a pretend one here (services/drive is replaced).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const D = vi.hoisted(() => ({ data: null, toasts: [], drive: null, perms: [] }))
vi.mock('../../../context/DataContext', () => ({ useData: () => D.data }))
vi.mock('../../../context/MaskContext', () => ({ useMask: () => ({ mv: (v) => v, masked: false }) }))
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ showToast: (m, t) => D.toasts.push([m, t || 'ok']), showBlockUI() {}, hideBlockUI() {} }) }))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { email: 'ravi@x.in', sheetId: 'SHEET' } }) }))
vi.mock('../../../context/ConfirmContext', () => ({ useConfirm: () => async () => true }))
vi.mock('../../../services/drive', () => {
  let n = 0
  const it = () => D.drive.items
  return {
    MAX_BYTES: 20 * 1024 * 1024, OLD_FOLDER_NAME: 'Capital Friends · Family documents',
    familyFolderName: (s) => (s ? `${s} Family – Important Documents` : 'Family – Important Documents'),
    createFolder: async (name, parent = null) => { const id = `folder-${++n}`; it()[id] = { name, parent, folder: true }; return { id } },
    folderState: async (id) => (it()[id] ? { id, name: it()[id].name, trashed: !!it()[id].trashed } : null),
    renameFile: async (id, name) => { it()[id].name = name; return { id, name } },
    restoreFolder: async (id) => { it()[id].trashed = false; return { id } },
    uploadFile: async (file, name, folderId) => { const id = `file-${++n}`; it()[id] = { name, parent: folderId }; return { id, name } },
    trashFile: async (id) => { if (it()[id]) it()[id].trashed = true; return { id } },
    moveFile: async (id, to) => { it()[id].parent = to; return { id } },
    parentsOf: async (id) => (it()[id] ? [it()[id].parent] : null),
    sharedWith: async () => D.perms,
    shareWith: async (id, email) => { D.perms.push({ id: `p-${++n}`, emailAddress: email, role: 'reader' }); return { id: 'p' } },
    unshare: async (id, pid) => { D.perms = D.perms.filter((x) => x.id !== pid) },
    fileLink: (id) => `https://drive.google.com/file/d/${id}/view`,
    folderLink: (id) => `https://drive.google.com/drive/folders/${id}`,
  }
})

window.matchMedia ||= (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })
const { default: Documents } = await import('./Documents')
const { readSafety, safetyValue, documentList, documentCounts } = await import('../../../utils/safetyPlan')

const members = [{ memberId: 'M1', memberName: 'Ravi Verma', relationship: 'Self', email: 'ravi@x.in' },
  { memberId: 'M2', memberName: 'Ananya Verma', relationship: 'Spouse', email: 'ananya@x.in' },
  { memberId: 'M3', memberName: 'Aarav Verma', relationship: 'Son' }]
const policies = [{ policyId: 'P1', policyType: 'Term Life', company: 'HDFC Life', memberId: 'M1', sumAssured: 20000000, status: 'Active' }]
const loans = [{ liabilityId: 'L1', liabilityType: 'Home Loan', lenderName: 'SBI', familyMemberId: 'M1', outstandingBalance: 3150000, emiAmount: 38500, interestRate: 8.4, status: 'Active' }]
let settings, updateSettings, answer

function setup(plan = {}) {
  D.drive = { items: { TOP: { name: 'Verma Family – Important Documents', folder: true }, RAVI: { name: 'Ravi', parent: 'TOP', folder: true },
    f1: { name: 'Ravi - PAN card.pdf', parent: 'RAVI' }, SHEET: { name: 'Capital Friends - Ravi Verma', parent: 'TOP' } } }
  D.perms = [{ id: 'p-owner', emailAddress: 'ravi@x.in', role: 'owner' }, { id: 'p-ana', emailAddress: 'ananya@x.in', role: 'reader' }]
  settings = { SafetyPlan: safetyValue({ folder: { id: 'TOP', owner: 'ravi@x.in', shared: ['M2'], sub: { M1: 'RAVI' }, sheet: 'SHEET' },
    docs: { M1: { pan: { id: 'f1', name: 'Ravi - PAN card.pdf', at: '2026-11-01', in: 'RAVI' } } }, ...plan }) }
  updateSettings = vi.fn(async (o) => { Object.assign(settings, o) })
  answer = vi.fn()
  D.data = { settings, updateSettings, members, liabilityList: loans, otherInvList: [] }
}
/** the plan's model, as useSafetyModel works it out for the Documents tab */
function model() {
  const s = readSafety(settings)
  const list = documentList({ members, policies, loans, otherInvList: [], accounts: [], need: s.need, extra: s.extra, have: s.docs, skip: s.skip })
  return { s, docs: { list, counts: documentCounts(list, s.docs, s.knows), canUpload: true, sharedNames: ['Ananya Verma'], folderOwner: 'ravi@x.in' }, spouse: members[1], me: 'ravi@x.in' }
}
function show(family = false) {
  render(<MemoryRouter initialEntries={['/accounts/safety?tab=docs']}><Routes>
    <Route path="/accounts/safety" element={<Documents m={model()} family={family} mt={(t) => t} answer={answer} />} />
    <Route path="/accounts/family" element={<p>MEMBERS PAGE</p>} /><Route path="/accounts/loans" element={<p>LOANS PAGE</p>} />
  </Routes></MemoryRouter>)
}
beforeEach(() => { D.toasts = []; setup() })
afterEach(cleanup)
const saved = () => readSafety(settings)
const tab = (name) => screen.getAllByRole('tab').find((t) => t.textContent.includes(name))
const row = (label) => screen.getAllByText(label).map((x) => x.closest('.sp-dr')).find(Boolean)

describe('Documents: one person at a time', () => {
  it('a tab per person with how many needed papers are in; the first with one missing is open', () => {
    show()
    // a person's own papers on their tab; the family's (the policy, the loan, the property) on Family
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['RRavi1/2', 'AAnanya0/2', 'AAarav0/3', 'Family0/3'])
    expect(tab('Ravi').getAttribute('aria-selected')).toBe('true')
    expect(within(row('PAN card')).getByText('Uploaded')).toBeTruthy()
    fireEvent.click(tab('Aarav'))
    expect(['Birth certificate', 'Aadhaar card', 'PAN card'].every((l) => within(row(l)).getByText('Needed'))).toBe(true)
  })

  it('a missing paper’s Upload opens its record’s form, with the paper named', async () => {
    show()
    fireEvent.click(tab('Family'))
    fireEvent.click(within(row('SBI sanction letter (Ravi)')).getByRole('button', { name: /Upload/ }))
    await waitFor(() => expect(screen.getByText('LOANS PAGE')).toBeTruthy())
  })
  it('the Family tab: the family’s papers kind by kind, whoever is covered or pays', () => {
    show()
    fireEvent.click(tab('Family'))
    const heads = [...document.querySelectorAll('.sp-dt .sp-dgh b')].map((b) => b.textContent)
    expect(heads).toEqual(['Insurance', 'Loans', 'Property'])
    expect(['HDFC Life term policy (Ravi)', 'SBI sanction letter (Ravi)', 'Property papers (soft copy)'].every((l) => row(l))).toBe(true)
    expect(screen.queryByText('SBI statement (Ravi)')).toBeNull()   // optional: on the loan's form, listed here once uploaded
    expect(screen.getByText(/“Verma Family – Important Documents” in your Google Drive: a folder for each person, and Family for insurance, loans, property and more/)).toBeTruthy()
  })
})

describe('Documents: on opening, everything in its place', () => {
  it('the old folder takes the family’s name, the sheet goes in, and each file goes to its folder with its name', async () => {
    D.drive = { items: { TOP2: { name: 'Capital Friends · Family documents', folder: true }, OLDR: { name: 'Ravi', parent: 'TOP2', folder: true },
      a: { name: 'Ravi - PAN card.pdf', parent: 'TOP2' }, b: { name: 'Ravi - HDFC Life term policy.pdf', parent: 'OLDR' }, SHEET: { name: 'Capital Friends - Ravi Verma', parent: 'ROOT' } } }
    settings.SafetyPlan = safetyValue({ folder: { id: 'TOP2', owner: 'ravi@x.in', shared: [], sub: { M1: 'OLDR' } },
      docs: { M1: { pan: { id: 'a', name: 'Ravi - PAN card.pdf', in: 'TOP2' }, 'pol:P1': { id: 'b', name: 'Ravi - HDFC Life term policy.pdf', in: 'OLDR' } } } })
    show()
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    const it = D.drive.items, sub = saved().folder.sub
    expect(it.TOP2.name).toBe('Verma Family – Important Documents')
    expect(it.SHEET.parent).toBe('TOP2')
    expect(it.a).toMatchObject({ parent: 'OLDR', name: 'Ravi - PAN card.pdf' })
    expect(it.b).toMatchObject({ parent: sub.insurance, name: 'HDFC Life term policy (Ravi).pdf' })
    expect(it[sub.insurance]).toMatchObject({ name: 'Insurance', parent: sub.family })
    expect(saved().docs.family['pol:P1']).toMatchObject({ id: 'b', in: sub.insurance })
    expect(saved().docs.M1['pol:P1']).toBeUndefined()
  })
})

describe('Documents: what is too private to upload', () => {
  it('the property papers: a soft copy is uploaded like any paper; where the originals are, the family knows', () => {
    show()
    fireEvent.click(tab('Family'))
    const copy = row('Property papers (soft copy)')
    expect(within(copy).queryByRole('button', { name: 'They know' })).toBeNull()
    expect(within(copy).getByRole('button', { name: /Upload/ })).toBeTruthy()
    fireEvent.click(within(row('Original property papers')).getByRole('button', { name: /They know/ }))
    expect(answer).toHaveBeenCalledWith('knows', 'property', 'yes')
  })
  it('knowing where the originals are does not count as the soft copy', () => {
    setup({ knows: { property: 'yes' } })
    show()
    expect(tab('Family').textContent).toBe('Family0/3')
    fireEvent.click(tab('Family'))
    expect(within(row('Original property papers')).getByText('Family knows')).toBeTruthy()
    expect(within(row('Property papers (soft copy)')).getByText('Needed')).toBeTruthy()
  })
  it('the property papers’ tick and note in the sheet', async () => {
    show()
    fireEvent.click(within(row('Will')).getByRole('button', { name: /They know/ }))
    setup({ knows: { will: 'yes' } }); cleanup(); show()
    fireEvent.click(within(row('Will')).getByRole('button', { name: /Edit/ }))
    fireEvent.click(screen.getByLabelText('My family knows where the original property papers are'))
    fireEvent.change(screen.getByPlaceholderText(/a copy is with our lawyer/), { target: { value: 'Ananya knows' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' }).at(-1))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect([saved().knows.property, saved().places.property, saved().knows.will]).toEqual(['yes', 'Ananya knows', 'yes'])
  })
  it('the Will and the phone: a tick each, and an optional note (never a password)', async () => {
    show()
    fireEvent.click(within(row('Will')).getByRole('button', { name: /They know/ }))
    expect(answer).toHaveBeenCalledWith('knows', 'will', 'yes')
    // the sheet: both ticks and a note, saved together, the rest of the plan kept
    setup({ knows: { will: 'yes' } }); cleanup(); show()
    fireEvent.click(within(row('Will')).getByRole('button', { name: /Edit/ }))
    fireEvent.click(screen.getByLabelText('My family knows how to open my phone and email'))
    fireEvent.change(screen.getByPlaceholderText(/Ask our lawyer/), { target: { value: 'Ask our lawyer, Mrs Rao' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' }).at(-1))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect([saved().knows.will, saved().knows.devices, saved().places.will]).toEqual(['yes', 'yes', 'Ask our lawyer, Mrs Rao'])
    expect(saved().docs.M1.pan.id).toBe('f1')
  })
})

describe('Documents: adding papers here', () => {
  it('“Doesn’t have one”: the paper is no longer counted for that person', async () => {
    show()
    fireEvent.click(tab('Aarav'))
    fireEvent.click(within(row('PAN card')).getByRole('button', { name: 'Doesn’t have one' }))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(saved().skip).toEqual({ M3: ['pan'] })
  })
  it('“Add another document” for the person shown: into their own folder', async () => {
    show()
    fireEvent.click(tab('Ananya'))
    fireEvent.change(screen.getByLabelText('Add another document'), { target: { value: 'passport' } })
    const input = screen.getByLabelText('Add another document').closest('.sp-dopt').querySelector('input[type=file]')
    fireEvent.change(input, { target: { files: [new File(['x'], 'pp.pdf', { type: 'application/pdf' })] } })
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    const f = saved().docs.M2.passport
    expect(D.drive.items[f.id]).toMatchObject({ name: 'Ananya - Passport.pdf', parent: saved().folder.sub.M2 })
    expect(D.drive.items[saved().folder.sub.M2]).toMatchObject({ name: 'Ananya', parent: 'TOP' })
  })
  it('a phone photo is taken as it is; one whose name has no ending gets it from its kind', async () => {
    show()
    expect(screen.getByText('A phone photo or a PDF of each paper is enough.')).toBeTruthy()
    fireEvent.click(tab('Ananya'))
    fireEvent.change(screen.getByLabelText('Add another document'), { target: { value: 'passport' } })
    const input = screen.getByLabelText('Add another document').closest('.sp-dopt').querySelector('input[type=file]')
    expect(input.getAttribute('accept')).toBe('application/pdf,image/*')
    fireEvent.change(input, { target: { files: [new File(['x'], 'image', { type: 'image/jpeg' })] } })
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(D.drive.items[saved().docs.M2.passport.id]).toMatchObject({ name: 'Ananya - Passport.jpg', parent: saved().folder.sub.M2 })
  })
  it('a paper for everyone: one from the list (a marriage certificate), or one they name (a car’s RC), into Family › Other papers', async () => {
    show()
    fireEvent.click(tab('Family'))
    const types = within(screen.getByLabelText('Add another document')).getAllByRole('option').map((o) => o.textContent)
    expect(types).toEqual(['Add another document', 'Marriage certificate', 'Ration card', 'Will (copy)', 'Another document (name it)'])
    fireEvent.change(screen.getByLabelText('Add another document'), { target: { value: 'other' } })
    fireEvent.change(screen.getByLabelText('Name of the document'), { target: { value: 'Car RC' } })
    fireEvent.click(screen.getByRole('button', { name: /Choose file/ }))
    const input = screen.getByLabelText('Name of the document').closest('.sp-dopt').querySelector('input[type=file]')
    fireEvent.change(input, { target: { files: [new File(['x'], 'rc.jpg', { type: 'image/jpeg' })] } })
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    const ex = saved().extra.family.find((d) => d.label === 'Car RC'), sub = saved().folder.sub
    expect(D.drive.items[saved().docs.family[ex.key].id]).toMatchObject({ name: 'Car RC.jpg', parent: sub.papers })
    expect(D.drive.items[sub.papers]).toMatchObject({ name: 'Other papers', parent: sub.family })
  })
  it('Share: unticking Ananya takes her off in Drive and in the plan', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Share' }))
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' }).at(-1))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(D.perms.some((p) => p.emailAddress === 'ananya@x.in')).toBe(false)
    expect(saved().folder.shared).toEqual([])
    expect(saved().folder.noShare).toEqual(['ananya@x.in'])   // a grown-up taken off stays off: the app does not share it again
  })
})

describe('Documents: Family view', () => {
  it('only what is there, each with View; nothing to add, change or tick', () => {
    show(true)
    expect(screen.queryByRole('button', { name: /Upload|They know|^Share$|Edit|Doesn’t have one/ })).toBeNull()
    expect(screen.getByRole('link', { name: /Open folder/ }).getAttribute('href')).toBe('https://drive.google.com/drive/folders/TOP')
    expect(screen.queryByLabelText('Add another document')).toBeNull()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['RRavi'])   // only who has something there
    expect(within(row('PAN card')).getByRole('link', { name: 'View' }).getAttribute('href')).toBe('https://drive.google.com/file/d/f1/view')
    expect(screen.queryByText('SBI sanction letter (Ravi)')).toBeNull()
  })
})
