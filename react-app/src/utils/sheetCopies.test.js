import { beforeEach, describe, expect, it, vi } from 'vitest'
const D = { files: {}, n: 0, log: [] }
vi.mock('../services/drive', () => ({
  marked: async (key, value) => { const f = Object.values(D.files).find((x) => x.p[key] === value && !x.trashed); return f ? { id: f.id } : null },
  markedFolder: async (name, key, value, parent) => { const id = `f${++D.n}`; D.files[id] = { id, name, p: { [key]: value }, folder: true, parent: parent || 'root' }; return { id } },
  parentsOf: async (id) => (D.files[id] ? [D.files[id].parent].filter(Boolean) : null), moveFile: async (id, to, from) => { if (D.files[id].parent !== from) throw new Error('not its parent'); D.files[id].parent = to },
  copySheet: async (id, name, p, parent) => { if (!D.files[id]) throw new Error('not found'); const c = { id: `c${++D.n}`, name, p, parent, createdTime: D.now.toISOString(), from: id }; D.files[c.id] = c; D.log.push(['copy', id, c.id]); return { id: c.id, name, createdTime: c.createdTime } },
  sheetCopies: async () => Object.values(D.files).filter((f) => !f.trashed && ['1', '2'].includes(f.p.cfCopy)).map((f) => ({ id: f.id, name: f.name, createdTime: f.createdTime, appProperties: f.p })),
  markFile: async (id, name, p) => { if (!D.files[id]) throw new Error('not found'); Object.assign(D.files[id], { name, p: { ...D.files[id].p, ...p } }) }, trashFile: async (id) => { D.files[id].trashed = true },
}))
const { copies, makeCopy, due, goOnWith, stamp, listCopies, inside, titleOf } = await import('./sheetCopies.js').then((m) => ({ ...m, copies: m.listCopies }))
const T = 'Capital Friends - Ravi Verma', at = (...a) => { D.now = new Date(...a); return D.now }
beforeEach(() => { D.files = { live: { id: 'live', name: T, p: {}, parent: 'papers', createdTime: new Date(2024, 0, 1).toISOString() } }; D.n = 0; D.log = [] })
describe('copies of the sheet', () => {
  it('are named by their time, in a folder next to the sheet, newest first', async () => {
    await makeCopy('live', T, { now: at(2027, 0, 1, 20, 45) }); await makeCopy('live', T, { now: at(2027, 0, 2, 0, 5) }); const l = await copies(); expect(l.map((x) => [x.name, x.kind])).toEqual([[`${T} (backup, 2 Jan 2027, 12:05 am)`, 'hand'], [`${T} (backup, 1 Jan 2027, 8:45 pm)`, 'hand']])
    const folders = Object.values(D.files).filter((f) => f.folder); expect(folders.map((f) => [f.name, f.parent])).toEqual([['Capital Friends - Backups', 'papers']]); expect(l.every((x) => D.files[x.id].parent === folders[0].id)).toBe(true);
    // the sheet was moved into another folder: its backups go with it
    D.files.live.parent = 'family'; await makeCopy('live', T, { now: at(2027, 0, 3) }); expect(D.files[folders[0].id].parent).toBe('family'); expect(Object.values(D.files).filter((f) => f.folder).length).toBe(1); expect(stamp(new Date(2027, 5, 9, 12, 0))).toBe('9 Jun 2027, 12:00 pm'); expect(titleOf(' ')).toBe('Capital Friends - My family')
  })
  it('one a month by itself: the newest three stay, the ones made by hand are never thrown away', async () => {
    await makeCopy('live', T, { now: at(2026, 0, 5) }); for (let m = 1; m <= 5; m++) { const now = at(2026, 0, 5 + 31 * m); expect(due(await copies(), now)).toBe(true); await makeCopy('live', T, { auto: true, now }); expect(due(await copies(), at(2026, 0, 18 + 31 * m))).toBe(false) }
    const l = await copies(); expect(l.filter((x) => x.kind === 'month').map((x) => new Date(x.at).getMonth())).toEqual([5, 4, 3]); expect(l.filter((x) => x.kind === 'hand').length).toBe(1); expect(due([], new Date())).toBe(true)
  })
  it('going on with one: a new sheet is made from it, the copy stays, and the old sheet becomes a copy', async () => {
    const c = await makeCopy('live', T, { now: at(2027, 0, 1) }), told = [], r = await goOnWith(c.id, { title: T, sheetId: 'live', tell: async (id) => { told.push(id); return { people: 4 } }, now: at(2027, 0, 9, 9, 30) }); expect(told).toEqual([r.id]); expect(r.people).toBe(4)
    expect(D.files[r.id]).toMatchObject({ name: T, from: c.id, parent: 'papers', p: { cfCopy: '0', cfAuto: '0' } }); const l = await listCopies(); expect(l.map((x) => [x.id, x.kind])).toEqual([['live', 'before'], [c.id, 'hand']]); expect(l[0].name).toBe(`${T} (used until 9 Jan 2027, 9:30 am)`); expect(new Date(l[0].at).getDate()).toBe(9)
    // and back again
    const b = await goOnWith('live', { title: T, sheetId: r.id, tell: async () => ({}), now: at(2027, 0, 10) }); expect(D.files[b.id].from).toBe('live'); expect((await listCopies()).map((x) => x.kind)).toEqual(['before', 'before', 'hand'])
  })
  it('when the server refuses, nothing has changed', async () => { const c = await makeCopy('live', T, { now: at(2027, 0, 1) }); await expect(goOnWith(c.id, { title: T, sheetId: 'live', tell: async () => { throw new Error('This is not a Capital Friends sheet.') } })).rejects.toThrow('not a Capital Friends sheet'); expect(D.files.live.name).toBe(T); expect((await listCopies()).length).toBe(1); expect(Object.values(D.files).filter((f) => f.trashed).length).toBe(1) })
  it('a lost sheet: there is nothing to rename', async () => { const c = await makeCopy('live', T, { now: at(2027, 0, 1) }); delete D.files.live; const r = await goOnWith(c.id, { title: T, tell: async () => ({}) }); expect(D.files[r.id]).toMatchObject({ name: T, parent: 'papers' }); expect((await listCopies()).map((x) => x.kind)).toEqual(['hand'])
    // one made by hand, and no folder of backups: My Drive
    D.files = { own: { id: 'own', name: 'Copy of it', p: {} } }; expect(D.files[(await goOnWith('own', { title: T, tell: async () => ({}) })).id].parent).toBe('root') })
  it('says what is inside', () => { expect(inside({ people: 1, funds: 2, policies: 1, loans: 0, others: 3 })).toBe('1 person, 2 fund portfolios, 3 other investments, 1 insurance policy'); expect(inside(null)).toBe('') })
})
