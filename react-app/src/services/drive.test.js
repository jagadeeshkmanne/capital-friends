// The Google Drive calls the family documents use: what each sends, and a new token after Google says the old one ended
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./api', () => ({ freshToken: vi.fn(async () => 'tok1'), renewToken: vi.fn(async () => 'tok2') }))
const drive = await import('./drive')
const ok = (body, status = 200) => ({ ok: true, status, json: async () => body })

describe('Google Drive', () => {
  beforeEach(() => { globalThis.fetch = vi.fn() })

  it('makes the folder (named for the family), puts a file in it and shares it with one person', async () => {
    fetch.mockResolvedValueOnce(ok({ id: 'F1' }))
    expect(await drive.createFolder(drive.familyFolderName('Verma'))).toEqual({ id: 'F1' })
    let [url, opts] = fetch.mock.calls[0]
    expect(url).toBe('https://www.googleapis.com/drive/v3/files?fields=id')
    expect(JSON.parse(opts.body)).toEqual({ name: 'Verma Family – Important Documents', mimeType: 'application/vnd.google-apps.folder' })
    expect(drive.familyFolderName('')).toBe('Family – Important Documents')
    expect(opts.headers.Authorization).toBe('Bearer tok1')

    fetch.mockResolvedValueOnce(ok({ id: 'D1', name: 'Ravi - PAN.pdf' }))
    await drive.uploadFile(new Blob(['x'], { type: 'application/pdf' }), 'Ravi - PAN.pdf', 'F1');
    [url, opts] = fetch.mock.calls[1]
    expect(url).toBe('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name')
    const meta = JSON.parse(await opts.body.get('metadata').text())
    expect(meta).toEqual({ name: 'Ravi - PAN.pdf', parents: ['F1'] })
    expect(opts.body.get('file')).toBeTruthy()

    fetch.mockResolvedValueOnce(ok({ id: 'perm1' }))
    await drive.shareWith('F1', 'ananya@example.com');
    [url, opts] = fetch.mock.calls[2]
    expect(url).toBe('https://www.googleapis.com/drive/v3/files/F1/permissions?sendNotificationEmail=true&fields=id')
    expect(JSON.parse(opts.body)).toEqual({ role: 'reader', type: 'user', emailAddress: 'ananya@example.com' })
  })

  it('tries once more with a new token, and says when the folder is gone', async () => {
    fetch.mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({}) }).mockResolvedValueOnce(ok({ id: 'F1', trashed: true }))
    expect(await drive.folderState('F1')).toEqual({ id: 'F1', trashed: true })
    expect(fetch).toHaveBeenCalledTimes(2)
    fetch.mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({ error: { message: 'File not found' } }) })
    expect(await drive.folderState('F9')).toBeNull()
    fetch.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: { message: 'The user does not have sufficient permissions' } }) })
    await expect(drive.trashFile('D1')).rejects.toThrow('sufficient permissions')
  })

  it('renames a file or folder, and moves a file from one folder to another (its link stays the same)', async () => {
    fetch.mockResolvedValueOnce(ok({ id: 'F1', name: 'Verma Family – Important Documents' }))
    await drive.renameFile('F1', 'Verma Family – Important Documents')
    let [url, opts] = fetch.mock.calls[0]
    expect([url, opts.method, JSON.parse(opts.body)]).toEqual(['https://www.googleapis.com/drive/v3/files/F1?fields=id,name', 'PATCH', { name: 'Verma Family – Important Documents' }])
    fetch.mockResolvedValueOnce(ok({ id: 'S1', parents: ['F1'] }))
    await drive.moveFile('S1', 'F1', 'ROOT');
    [url, opts] = fetch.mock.calls[1]
    expect([url, opts.method]).toEqual(['https://www.googleapis.com/drive/v3/files/S1?addParents=F1&removeParents=ROOT&fields=id,parents', 'PATCH'])
  })
})
