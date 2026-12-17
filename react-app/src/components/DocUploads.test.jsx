// @vitest-environment jsdom
// Documents: uploading on a record's form saves the file into that person's folder in the family's Google Drive
// folder, and the plan remembers where it is. Replace, remove, another type from the list, one the family names, "doesn't
// have one", a file too big, a folder deleted from Drive, and someone who is not the folder's owner.
// Google Drive is a pretend one here (services/drive is replaced): nothing leaves this machine.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'

const D = vi.hoisted(() => ({ data: null, toasts: [], me: 'ravi@x.in', drive: null }))
vi.mock('../context/DataContext', () => ({ useData: () => D.data }))
vi.mock('../context/MaskContext', () => ({ useMask: () => ({ mv: (v) => v, masked: false }) }))
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast: (m, t) => D.toasts.push([m, t || 'ok']), showBlockUI() {}, hideBlockUI() {} }) }))
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { email: D.me, sheetId: 'SHEET' } }) }))
vi.mock('../context/ConfirmContext', () => ({ useConfirm: () => async () => true }))
// the pretend Google Drive: folders and files by id, each with its folder
vi.mock('../services/drive', () => {
  const dr = () => D.drive
  let n = 0
  return {
    MAX_BYTES: 20 * 1024 * 1024, OLD_FOLDER_NAME: 'Capital Friends · Family documents',
    familyFolderName: (s) => (s ? `${s} Family – Important Documents` : 'Family – Important Documents'),
    createFolder: async (name, parent = null) => { const id = `folder-${++n}`; dr().items[id] = { name, parent, folder: true }; return { id } },
    folderState: async (id) => { const f = dr().items[id]; return !f || f.gone ? null : { id, name: f.name, trashed: !!f.trashed } },
    renameFile: async (id, name) => { dr().items[id].name = name; return { id, name } },
    restoreFolder: async (id) => { dr().items[id].trashed = false; return { id } },
    uploadFile: async (file, name, folderId) => { const id = `file-${++n}`; dr().items[id] = { name, parent: folderId, size: file.size }; return { id, name } },
    trashFile: async (id) => { if (dr().items[id]) dr().items[id].trashed = true; return { id } },
    moveFile: async (id, to) => { dr().items[id].parent = to; return { id } },
    parentsOf: async (id) => (dr().items[id] ? [dr().items[id].parent] : null),
    fileLink: (id) => `https://drive.google.com/file/d/${id}/view`,
  }
})

const { default: DocUploads } = await import('./DocUploads')
const { readSafety, safetyValue } = await import('../utils/safetyPlan')

const ravi = { memberId: 'M1', memberName: 'Ravi Verma', relationship: 'Self' }
const aarav = { memberId: 'M3', memberName: 'Aarav Verma', relationship: 'Son' }
const members = [ravi, { memberId: 'M2', memberName: 'Ananya Verma', relationship: 'Spouse' }, aarav]
const homeLoan = { liabilityId: 'L1', liabilityType: 'Home Loan', lenderName: 'SBI', familyMemberId: 'M1', outstandingBalance: 3150000, emiAmount: 38500, interestRate: 8.4, status: 'Active' }
let settings, updateSettings
function setup(plan = {}) {
  D.drive = { items: { TOP: { name: 'Capital Friends · Family documents', folder: true } } }
  settings = { SafetyPlan: safetyValue({ contacts: [{ id: 'c1', name: 'Kiran' }], folder: { id: 'TOP', owner: 'ravi@x.in', shared: ['M2'] }, docs: {}, ...plan }) }
  updateSettings = vi.fn(async (o) => { Object.assign(settings, o) })
  D.data = { settings, updateSettings, members, liabilityList: [homeLoan], otherInvList: [] }
}
beforeEach(() => { D.toasts = []; D.me = 'ravi@x.in'; window.history.replaceState(null, '', '/') ; setup() })
afterEach(cleanup)

const saved = () => readSafety(settings)
const row = (label) => screen.getAllByText(label).map((x) => x.closest('.du-r')).find(Boolean)
const pdf = (name = 'scan.pdf', size = 2000) => { const f = new File(['x'], name, { type: 'application/pdf' }); Object.defineProperty(f, 'size', { value: size }); return f }
async function choose(file) {
  fireEvent.change(document.querySelector('input[type=file]'), { target: { files: [file] } })
  await waitFor(() => expect(updateSettings).toHaveBeenCalled())
}

describe('A member’s papers on their form', () => {
  it('lists PAN and Aadhaar as needed for a grown-up; birth certificate, Aadhaar and a minor’s PAN for a child', () => {
    const { unmount } = render(<DocUploads member={ravi} />)
    expect(screen.getAllByText('Needed').length).toBe(2)
    expect(row('PAN card')).toBeTruthy(); expect(row('Aadhaar card')).toBeTruthy()
    const types = within(screen.getByLabelText('Add another document')).getAllByRole('option').map((o) => o.textContent)
    expect(types).toEqual(expect.arrayContaining(['Voter ID', 'Passport', 'Driving licence', 'Class 10 certificate', 'Class 12 certificate', 'Degree certificate', 'Post-graduation certificate', 'Another document (name it)']))
    // the family's papers (marriage certificate, ration card, a Will's copy) are kept for everyone, not on a person
    expect(types.some((t) => /Marriage|Ration|Will/.test(t))).toBe(false)
    unmount()
    render(<DocUploads member={aarav} />)
    expect(['Birth certificate', 'Aadhaar card', 'PAN card'].every((l) => within(row(l)).getByText('Needed'))).toBe(true)
  })

  it('Upload: the file goes into the person’s own folder, named for them, and the plan remembers it', async () => {
    render(<DocUploads member={ravi} />)
    fireEvent.click(within(row('PAN card')).getByRole('button', { name: /Upload/ }))
    await choose(pdf())
    const f = saved().docs.M1.pan, sub = saved().folder.sub.M1
    expect(D.drive.items[sub]).toMatchObject({ name: 'Ravi', parent: 'TOP', folder: true })
    expect(D.drive.items[f.id]).toMatchObject({ name: 'Ravi - PAN card.pdf', parent: sub })
    expect([f.name, f.in, /^\d{4}-\d{2}-\d{2}$/.test(f.at)]).toEqual(['Ravi - PAN card.pdf', sub, true])
    expect(saved().contacts.map((c) => c.name)).toEqual(['Kiran'])   // the rest of the plan is kept
    expect(D.toasts.at(-1)).toEqual(['PAN card is in Ravi’s folder', 'ok'])
  })

  it('a second upload reuses the person’s folder', async () => {
    render(<DocUploads member={ravi} />)
    fireEvent.click(within(row('PAN card')).getByRole('button', { name: /Upload/ }))
    await choose(pdf())
    cleanup(); updateSettings.mockClear(); render(<DocUploads member={ravi} />)
    fireEvent.click(within(row('Aadhaar card')).getByRole('button', { name: /Upload/ }))
    await choose(pdf('aadhaar.jpg'))
    const s = saved()
    expect(s.docs.M1.aadhaar.in).toBe(s.docs.M1.pan.in)
    expect(Object.values(D.drive.items).filter((x) => x.folder && x.name === 'Ravi').length).toBe(1)
    expect(D.drive.items[s.docs.M1.aadhaar.id].name).toBe('Ravi - Aadhaar card.jpg')
  })

  it('Replace: the new file is kept, the old one goes to Drive’s trash', async () => {
    D.drive.items.old = { name: 'Ravi - PAN card.pdf', parent: 'TOP' }
    setup({ docs: { M1: { pan: { id: 'old', name: 'Ravi - PAN card.pdf', at: '2026-11-01' } } } })
    D.drive.items.old = { name: 'Ravi - PAN card.pdf', parent: 'TOP' }
    render(<DocUploads member={ravi} />)
    expect(within(row('PAN card')).getByText('Uploaded')).toBeTruthy()
    fireEvent.click(within(row('PAN card')).getByRole('button', { name: 'Replace' }))
    await choose(pdf('new.pdf'))
    await waitFor(() => expect(D.drive.items.old.trashed).toBe(true))
    expect(saved().docs.M1.pan.id).not.toBe('old')
  })

  it('Remove: takes it off, and puts the file in Drive’s trash', async () => {
    setup({ docs: { M1: { pan: { id: 'old', name: 'Ravi - PAN card.pdf', at: '2026-11-01' } } } })
    D.drive.items.old = { name: 'Ravi - PAN card.pdf', parent: 'TOP' }
    render(<DocUploads member={ravi} />)
    fireEvent.click(within(row('PAN card')).getByRole('button', { name: 'Remove PAN card' }))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(saved().docs.M1.pan).toBeUndefined()
    expect(D.drive.items.old.trashed).toBe(true)
  })

  it('another type from the list (a Voter ID)', async () => {
    render(<DocUploads member={ravi} />)
    fireEvent.change(screen.getByLabelText('Add another document'), { target: { value: 'voter' } })
    await choose(pdf('voter.png'))
    expect(D.drive.items[saved().docs.M1.voter.id].name).toBe('Ravi - Voter ID.png')
  })

  it('a document the family names: added to their list and uploaded in one go; taking it off removes both', async () => {
    render(<DocUploads member={ravi} />)
    fireEvent.change(screen.getByLabelText('Add another document'), { target: { value: 'other' } })
    fireEvent.change(screen.getByLabelText('Name of the document'), { target: { value: 'Car RC' } })
    fireEvent.click(screen.getByRole('button', { name: /Choose file/ }))
    await choose(pdf('rc.pdf'))
    const ex = saved().extra.M1.find((d) => d.label === 'Car RC')
    expect(ex && D.drive.items[saved().docs.M1[ex.key].id].name).toBe('Ravi - Car RC.pdf')
    const fileId = saved().docs.M1[ex.key].id
    cleanup(); updateSettings.mockClear(); render(<DocUploads member={ravi} />)
    fireEvent.click(within(row('Car RC')).getByRole('button', { name: 'Remove Car RC' }))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect((saved().extra.M1 || []).some((d) => d.label === 'Car RC')).toBe(false)
    expect(saved().docs.M1[ex.key]).toBeUndefined()
    expect(D.drive.items[fileId].trashed).toBe(true)
  })

  it('“Doesn’t have one”: a child with no PAN yet is not asked for it', async () => {
    render(<DocUploads member={aarav} />)
    fireEvent.click(within(row('PAN card')).getByRole('button', { name: 'Doesn’t have one' }))
    await waitFor(() => expect(updateSettings).toHaveBeenCalled())
    expect(saved().skip).toEqual({ M3: ['pan'] })
    cleanup(); render(<DocUploads member={aarav} />)
    expect(screen.getAllByText('PAN card').every((x) => !x.closest('.du-r'))).toBe(true)   // off the list
    expect(within(screen.getByLabelText('Add another document')).getByText('PAN card')).toBeTruthy()   // can still be added
  })

  it('a file over 20 MB is refused, nothing saved', async () => {
    render(<DocUploads member={ravi} />)
    fireEvent.click(within(row('PAN card')).getByRole('button', { name: /Upload/ }))
    fireEvent.change(document.querySelector('input[type=file]'), { target: { files: [pdf('big.pdf', 25 * 1024 * 1024)] } })
    await waitFor(() => expect(D.toasts.at(-1)?.[1]).toBe('error'))
    expect(updateSettings).not.toHaveBeenCalled()
  })

  it('the family folder was deleted from Drive: files show as not there, and the next upload starts a new folder', async () => {
    // a folder of its own: what Drive said about a folder is remembered for the session
    setup({ folder: { id: 'GONE', owner: 'ravi@x.in', shared: ['M2'] }, docs: { M1: { pan: { id: 'old', name: 'Ravi - PAN card.pdf', at: '2026-11-01' } } } })
    D.drive.items.GONE = { gone: true }
    render(<DocUploads member={ravi} />)
    await waitFor(() => expect(within(row('PAN card')).getByText('Needed')).toBeTruthy())
    fireEvent.click(within(row('PAN card')).getByRole('button', { name: /Upload/ }))
    await choose(pdf())
    const s = saved()
    expect(s.folder.id).toMatch(/^folder-/)
    expect(D.drive.items[s.folder.sub.M1].parent).toBe(s.folder.id)
    expect(s.folder.shared).toEqual([])
    expect(Object.keys(s.docs)).toEqual(['M1'])
  })

  it('someone else’s Drive holds the folder: View only, no upload', () => {
    setup({ docs: { M1: { pan: { id: 'old', name: 'Ravi - PAN card.pdf', at: '2026-11-01' } } } })
    D.me = 'ananya@x.in'
    render(<DocUploads member={ravi} />)
    expect(screen.queryByRole('button', { name: /Upload|Replace/ })).toBeNull()
    expect(screen.queryByLabelText('Add another document')).toBeNull()
    expect(within(row('PAN card')).getByRole('link', { name: /View/ }).getAttribute('href')).toBe('https://drive.google.com/file/d/old/view')
    expect(screen.getByText(/only they can add files/)).toBeTruthy()
  })
})

describe('Other records’ papers on their forms', () => {
  it('a loan: the sanction letter (needed), the statement, and the property papers when the property is not in the app', async () => {
    render(<DocUploads loan={homeLoan} />)
    expect(screen.getByText(/In Family › Loans in your Google Drive/)).toBeTruthy()
    expect(['SBI sanction letter (Ravi)', 'SBI statement (Ravi)', 'Property papers (soft copy)'].every((l) => row(l))).toBe(true)
    fireEvent.click(within(row('Property papers (soft copy)')).getByRole('button', { name: /Upload/ }))
    await choose(pdf('deed.pdf'))
    // Family › Property, named for what it is
    const sub = saved().folder.sub
    expect(D.drive.items[saved().docs.family.property.id]).toMatchObject({ name: 'Property papers.pdf', parent: sub.property })
    expect(D.drive.items[sub.property]).toMatchObject({ name: 'Property', parent: sub.family })
    expect(D.drive.items[sub.family]).toMatchObject({ name: 'Family', parent: 'TOP' })
    expect(D.toasts.at(-1)[0]).toBe('Property papers (soft copy) is in Family › Property')
  })
  it('a policy: its document and, for health, the e-card, into Family › Insurance named with whose cover it is', async () => {
    const { unmount } = render(<DocUploads policy={{ policyId: 'P2', policyType: 'Health', company: 'Niva Bupa', memberId: 'M1', sumAssured: 1500000 }} />)
    expect(row('Niva Bupa health policy (Ravi)') && row('Niva Bupa e-card (Ravi)')).toBeTruthy()
    fireEvent.click(within(row('Niva Bupa e-card (Ravi)')).getByRole('button', { name: /Upload/ }))
    await choose(pdf('card.jpg'))
    const sub = saved().folder.sub
    expect(D.drive.items[saved().docs.family['card:P2'].id]).toMatchObject({ name: 'Niva Bupa e-card (Ravi).jpg', parent: sub.insurance })
    expect(D.drive.items[sub.insurance]).toMatchObject({ name: 'Insurance', parent: sub.family })
    unmount()
    render(<DocUploads policy={{}} />)
    expect(screen.getByText(/Save the policy first/)).toBeTruthy()
  })
  it('a new family folder: named for the family, with the family sheet moved into it', async () => {
    setup({ folder: {} })
    D.drive.items.SHEET = { name: 'Capital Friends - Ravi Verma', parent: 'ROOT' }
    render(<DocUploads member={ravi} />)
    fireEvent.click(within(row('PAN card')).getByRole('button', { name: /Upload/ }))
    await choose(pdf())
    const top = saved().folder.id
    expect(D.drive.items[top]).toMatchObject({ name: 'Verma Family – Important Documents', parent: null, folder: true })
    expect(D.drive.items.SHEET.parent).toBe(top)            // the sheet sits in the main folder
    expect(saved().folder.sheet).toBe('SHEET')
    expect(D.drive.items[saved().folder.sub.M1]).toMatchObject({ name: 'Ravi', parent: top })
  })
  it('opened from the Safety plan for one paper: that one is marked, with a note on what to upload', () => {
    window.history.replaceState(null, '', '/accounts/family?edit=M1&ask=doc~M1~aadhaar')
    render(<DocUploads member={ravi} />)
    expect(row('Aadhaar card').className).toMatch(/\bhl\b/)
    expect(screen.getByText(/Upload the Aadhaar card here/)).toBeTruthy()
  })
})
